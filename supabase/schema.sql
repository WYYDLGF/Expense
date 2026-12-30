-- Shared household accounts and revocable read-only links.
-- Run in Supabase SQL Editor after creating a project.

create extension if not exists pgcrypto with schema extensions;

create table if not exists public.households (
  id uuid primary key default gen_random_uuid(),
  name text not null default '家庭账本',
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.household_members (
  household_id uuid not null references public.households(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('owner','editor','viewer')),
  created_at timestamptz not null default now(),
  primary key (household_id, user_id)
);

-- One versioned JSON document keeps the existing Zustand data model intact for the first sync phase.
create table if not exists public.household_data (
  household_id uuid primary key references public.households(id) on delete cascade,
  payload jsonb not null default '{}'::jsonb,
  revision bigint not null default 1,
  updated_by uuid references auth.users(id),
  updated_at timestamptz not null default now()
);

create table if not exists public.readonly_shares (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  token_hash text not null unique,
  expires_at timestamptz,
  revoked_at timestamptz,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now()
);

create table if not exists public.household_invites (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  invited_email text not null,
  role text not null check (role in ('editor','viewer')),
  token_hash text not null unique,
  expires_at timestamptz not null,
  accepted_at timestamptz,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now()
);
create or replace function public.is_household_owner(target uuid)
returns boolean language sql stable security definer set search_path = public
as $$ select exists (select 1 from household_members where household_id = target and user_id = auth.uid() and role = 'owner') $$;
alter table public.household_invites enable row level security;
drop policy if exists owner_manage_invites on public.household_invites;
create policy owner_manage_invites on public.household_invites for all to authenticated using (public.is_household_owner(household_id)) with check (public.is_household_owner(household_id));

create or replace function public.accept_household_invite(raw_token text)
returns uuid language plpgsql security definer set search_path = public, extensions
as $$
declare inv household_invites%rowtype; user_email text;
begin
  if auth.uid() is null then raise exception 'Please sign in first'; end if;
  user_email := lower(coalesce(auth.jwt()->>'email',''));
  select * into inv from household_invites
    where token_hash=encode(extensions.digest(raw_token,'sha256'),'hex')
      and lower(invited_email)=user_email and accepted_at is null and expires_at>now()
    limit 1 for update;
  if not found then raise exception 'Invitation is invalid, expired, or belongs to a different email'; end if;
  insert into household_members(household_id,user_id,role) values(inv.household_id,auth.uid(),inv.role)
    on conflict(household_id,user_id) do update set role=excluded.role;
  update household_invites set accepted_at=now() where id=inv.id;
  return inv.household_id;
end $$;
revoke all on function public.accept_household_invite(text) from public;
grant execute on function public.accept_household_invite(text) to authenticated;
drop policy if exists owner_manage_invites on public.household_invites;
create policy owner_manage_invites on public.household_invites for all to authenticated using (public.is_household_owner(household_id)) with check (public.is_household_owner(household_id));

do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='household_data') then
    alter publication supabase_realtime add table public.household_data;
  end if;
end $$;

create or replace function public.is_household_member(target uuid)
returns boolean language sql stable security definer set search_path = public
as $$ select exists (select 1 from household_members where household_id = target and user_id = auth.uid()) $$;

create or replace function public.can_edit_household(target uuid)
returns boolean language sql stable security definer set search_path = public
as $$ select exists (select 1 from household_members where household_id = target and user_id = auth.uid() and role in ('owner','editor')) $$;

create or replace function public.is_household_owner(target uuid)
returns boolean language sql stable security definer set search_path = public
as $$ select exists (select 1 from household_members where household_id = target and user_id = auth.uid() and role = 'owner') $$;

create or replace function public.create_household(household_name text default '家庭账本')
returns uuid language plpgsql security definer set search_path = public
as $$
declare new_household_id uuid;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  insert into households(name, created_by) values (coalesce(nullif(trim(household_name),''),'家庭账本'), auth.uid()) returning id into new_household_id;
  insert into household_members(household_id,user_id,role) values(new_household_id,auth.uid(),'owner');
  insert into household_data(household_id,payload) values(new_household_id,'{}'::jsonb);
  return new_household_id;
end $$;

alter table public.households enable row level security;
alter table public.household_members enable row level security;
alter table public.household_data enable row level security;
alter table public.readonly_shares enable row level security;

drop policy if exists household_member_read on public.households;
create policy household_member_read on public.households for select to authenticated using (public.is_household_member(id));
drop policy if exists household_owner_update on public.households;
create policy household_owner_update on public.households for update to authenticated using (public.is_household_owner(id)) with check (public.is_household_owner(id));

drop policy if exists member_read_members on public.household_members;
create policy member_read_members on public.household_members for select to authenticated using (public.is_household_member(household_id));
drop policy if exists owner_manage_members on public.household_members;
create policy owner_manage_members on public.household_members for all to authenticated using (public.is_household_owner(household_id)) with check (public.is_household_owner(household_id));

drop policy if exists member_read_data on public.household_data;
create policy member_read_data on public.household_data for select to authenticated using (public.is_household_member(household_id));
drop policy if exists editor_write_data on public.household_data;
create policy editor_write_data on public.household_data for all to authenticated using (public.can_edit_household(household_id)) with check (public.can_edit_household(household_id));

drop policy if exists owner_manage_shares on public.readonly_shares;
create policy owner_manage_shares on public.readonly_shares for all to authenticated using (public.is_household_owner(household_id)) with check (public.is_household_owner(household_id));

-- Public links only return the household snapshot; clients never receive a table grant.
create or replace function public.read_shared_household(raw_token text)
returns jsonb language sql stable security definer set search_path = public, extensions
as $$
  select d.payload
  from readonly_shares s
  join household_data d on d.household_id = s.household_id
  where s.token_hash = encode(extensions.digest(raw_token, 'sha256'), 'hex')
    and s.revoked_at is null
    and (s.expires_at is null or s.expires_at > now())
  limit 1
$$;

revoke all on function public.read_shared_household(text) from public;
grant execute on function public.read_shared_household(text) to anon, authenticated;
revoke all on public.households, public.household_members, public.household_data, public.readonly_shares, public.household_invites from anon;
grant select, update on public.households to authenticated;
grant select, insert, update, delete on public.household_members to authenticated;
grant select, insert, update, delete on public.household_data to authenticated;
grant select, insert, update, delete on public.readonly_shares to authenticated;
grant select, insert, update, delete on public.household_invites to authenticated;
revoke all on function public.create_household(text) from public;
grant execute on function public.create_household(text) to authenticated;

