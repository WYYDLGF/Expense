import { useEffect, useState } from 'react'
import { Users, Link2, Copy, Check } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import Button from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'

const INVITE_LINKS_KEY = 'expense-app:household-invite-links-v1'
const SHARE_LINKS_KEY = 'expense-app:readonly-share-links-v1'

const sha256 = async (value) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value)))].map((b) => b.toString(16).padStart(2, '0')).join('')
const readLinkMap = (key) => {
  try { return JSON.parse(localStorage.getItem(key) || '{}') || {} } catch { return {} }
}
const saveLink = (key, id, url) => {
  const links = readLinkMap(key)
  links[id] = url
  localStorage.setItem(key, JSON.stringify(links))
  return links
}
const deleteLink = (key, id) => {
  const links = readLinkMap(key)
  delete links[id]
  localStorage.setItem(key, JSON.stringify(links))
}

export default function HouseholdSharing() {
  const [household, setHousehold] = useState(null)
  const [members, setMembers] = useState([])
  const [invites, setInvites] = useState([])
  const [email, setEmail] = useState('')
  const [role, setRole] = useState('viewer')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [inviteLinks, setInviteLinks] = useState(() => readLinkMap(INVITE_LINKS_KEY))
  const [shares, setShares] = useState([])
  const [shareDays, setShareDays] = useState('7')
  const [shareLinks, setShareLinks] = useState(() => readLinkMap(SHARE_LINKS_KEY))
  const [copiedId, setCopiedId] = useState('')

  const reload = async () => {
    const { data: user } = await supabase.auth.getUser()
    const { data, error } = await supabase.from('household_members').select('household_id,role').eq('user_id', user.user.id).order('created_at', { ascending: true }).limit(1).single()
    if (error) throw error
    setHousehold(data)
    const [memberResult, inviteResult, shareResult] = await Promise.all([
      supabase.from('household_members').select('user_id,role,created_at').eq('household_id', data.household_id).order('created_at'),
      data.role === 'owner' ? supabase.from('household_invites').select('id,invited_email,role,expires_at,accepted_at').eq('household_id', data.household_id).order('created_at', { ascending: false }) : Promise.resolve({ data: [], error: null }),
      data.role === 'owner' ? supabase.from('readonly_shares').select('id,expires_at,revoked_at,created_at').eq('household_id', data.household_id).order('created_at', { ascending: false }) : Promise.resolve({ data: [], error: null }),
    ])
    if (memberResult.error) throw memberResult.error
    if (inviteResult.error) throw inviteResult.error
    if (shareResult.error) throw shareResult.error
    setMembers(memberResult.data || [])
    setInvites(inviteResult.data || [])
    setShares(shareResult.data || [])
    setInviteLinks(readLinkMap(INVITE_LINKS_KEY))
    setShareLinks(readLinkMap(SHARE_LINKS_KEY))
  }

  useEffect(() => { reload().catch((error) => setMessage(error.message)) }, [])

  const copyLink = async (id, url, label) => {
    try {
      await navigator.clipboard.writeText(url)
      setCopiedId(id)
      setMessage(`${label}已复制`)
      setTimeout(() => setCopiedId(''), 1800)
    } catch {
      setMessage('复制失败，请长按链接手动复制')
    }
  }

  const createInvite = async (event) => {
    event.preventDefault()
    setBusy(true)
    setMessage('')
    try {
      const { data: user } = await supabase.auth.getUser()
      const token = crypto.randomUUID() + crypto.randomUUID().replaceAll('-', '')
      const expiresAt = new Date(Date.now() + 7 * 86400000).toISOString()
      const { data, error } = await supabase.from('household_invites').insert({ household_id: household.household_id, invited_email: email.trim().toLowerCase(), role, token_hash: await sha256(token), expires_at: expiresAt, created_by: user.user.id }).select('id').single()
      if (error) throw error
      const url = new URL('/', location.origin)
      url.searchParams.set('invite', token)
      const links = saveLink(INVITE_LINKS_KEY, data.id, url.href)
      setInviteLinks(links)
      try { await navigator.clipboard?.writeText(url.href) } catch { /* 页面中仍可手动复制 */ }
      setMessage('邀请链接已创建并复制；链接 7 天有效，只能由指定邮箱接受。')
      setEmail('')
      await reload()
    } catch (error) {
      setMessage(error.message || '创建邀请失败')
    } finally {
      setBusy(false)
    }
  }

  const revokeInvite = async (id) => {
    const { error } = await supabase.from('household_invites').delete().eq('id', id)
    if (error) setMessage(error.message)
    else {
      deleteLink(INVITE_LINKS_KEY, id)
      setInviteLinks(readLinkMap(INVITE_LINKS_KEY))
      reload().catch((e) => setMessage(e.message))
    }
  }

  const updateRole = async (userId, nextRole) => {
    const { error } = await supabase.from('household_members').update({ role: nextRole }).eq('household_id', household.household_id).eq('user_id', userId)
    if (error) setMessage(error.message)
    else reload().catch((e) => setMessage(e.message))
  }

  const createShare = async () => {
    setBusy(true)
    setMessage('')
    try {
      const { data: user } = await supabase.auth.getUser()
      const token = crypto.randomUUID() + crypto.randomUUID().replaceAll('-', '')
      const expiresAt = shareDays === 'never' ? null : new Date(Date.now() + Number(shareDays) * 86400000).toISOString()
      const { data, error } = await supabase.from('readonly_shares').insert({ household_id: household.household_id, token_hash: await sha256(token), expires_at: expiresAt, created_by: user.user.id }).select('id').single()
      if (error) throw error
      const url = new URL(`/share/${token}`, location.origin).href
      const links = saveLink(SHARE_LINKS_KEY, data.id, url)
      setShareLinks(links)
      try { await navigator.clipboard?.writeText(url) } catch { /* 页面中仍可手动复制 */ }
      setMessage('只读链接已创建并复制；持有链接的人可以查看账本。')
      await reload()
    } catch (error) {
      setMessage(error.message || '创建只读链接失败')
    } finally {
      setBusy(false)
    }
  }

  const revokeShare = async (id) => {
    const { error } = await supabase.from('readonly_shares').update({ revoked_at: new Date().toISOString() }).eq('id', id)
    if (error) setMessage(error.message)
    else {
      deleteLink(SHARE_LINKS_KEY, id)
      setShareLinks(readLinkMap(SHARE_LINKS_KEY))
      reload().catch((e) => setMessage(e.message))
    }
  }

  if (!household) return <Card><p className="text-sm text-slate-500">正在读取家庭成员…</p></Card>

  const activeInvites = invites.filter((invite) => !invite.accepted_at)
  const activeShares = shares.filter((share) => !share.revoked_at)
  const copyButton = (id, url, label) => (
    <Button size="sm" variant="secondary" onClick={() => copyLink(id, url, label)}>
      <span className="inline-flex items-center gap-1"><>{copiedId === id ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}</>{copiedId === id ? '已复制' : '复制'}</span>
    </Button>
  )

  return (
    <Card className="space-y-4">
      <h3 className="font-semibold flex items-center gap-2"><Users className="w-4 h-4" />家庭成员共享</h3>
      {household.role === 'owner' ? (
        <form className="space-y-2" onSubmit={createInvite}>
          <label className="block text-xs text-slate-500">邀请邮箱<input required type="email" className="input-base mt-1" value={email} onChange={(event) => setEmail(event.target.value)} /></label>
          <div className="grid grid-cols-2 gap-2">
            <select className="input-base h-10 w-full px-3 text-sm font-medium" value={role} onChange={(event) => setRole(event.target.value)}><option value="viewer">只读</option><option value="editor">可编辑</option></select>
            <Button className="w-full whitespace-nowrap" disabled={busy}>{busy ? '创建中…' : '创建邀请链接'}</Button>
          </div>
        </form>
      ) : <p className="text-xs text-slate-500">你在此家庭账本中是 {household.role === 'editor' ? '编辑者' : '只读成员'}。</p>}

      {message && <p className="text-xs text-slate-600 dark:text-slate-300 break-all">{message}</p>}

      <div>
        <p className="text-xs font-medium mb-1">成员（{members.length}）</p>
        {members.map((member) => <div key={member.user_id} className="flex justify-between items-center border-t py-2 text-xs"><span>{member.user_id.slice(0, 8)}…</span>{household.role === 'owner' && member.user_id !== members.find((item) => item.role === 'owner')?.user_id ? <select className="input-base w-auto" value={member.role} onChange={(event) => updateRole(member.user_id, event.target.value)}><option value="viewer">只读</option><option value="editor">可编辑</option></select> : <span className="text-slate-500">{member.role === 'owner' ? '所有者' : member.role === 'editor' ? '可编辑' : '只读'}</span>}</div>)}
      </div>

      {household.role === 'owner' && activeInvites.length > 0 && <div className="space-y-2"><p className="text-xs font-medium">待接受邀请</p>{activeInvites.map((invite) => {
        const url = inviteLinks[invite.id]
        const expired = new Date(invite.expires_at).getTime() <= Date.now()
        return <div key={invite.id} className="border-t pt-2 space-y-2 text-xs">
          <div className="flex items-center justify-between gap-2"><span className="min-w-0 truncate">{invite.invited_email} · {invite.role === 'viewer' ? '只读' : '可编辑'} · {expired ? '已过期' : `到期 ${new Date(invite.expires_at).toLocaleDateString()}`}</span><button type="button" className="shrink-0 text-expense" onClick={() => revokeInvite(invite.id)}>撤销</button></div>
          {url ? <div className="flex items-center gap-2"><div className="min-w-0 flex-1 break-all rounded bg-slate-50 dark:bg-slate-700 p-2">{url}</div>{copyButton(`invite-${invite.id}`, url, '邀请链接')}</div> : <p className="text-slate-400">此邀请由其他设备创建，链接无法从安全存储中恢复；如需复制，请撤销后重新生成。</p>}
        </div>
      })}</div>}
      <p className="text-[11px] text-slate-400">受邀者需要使用该邮箱注册或登录；邀请链接有效期为 7 天。撤销后邀请记录会删除。</p>

      <div className="border-t pt-4 space-y-3">
        <h4 className="text-sm font-medium flex gap-2 items-center"><Link2 className="w-4 h-4" />免登录只读链接</h4>
        <p className="text-xs text-slate-500">任何持有链接的人都能查看当前家庭账本；链接不允许编辑，可随时撤销。</p>
        {household.role === 'owner' && <div className="grid grid-cols-2 gap-2"><select className="input-base h-10 w-full px-3 text-sm font-medium" value={shareDays} onChange={(event) => setShareDays(event.target.value)}><option value="7">7 天有效</option><option value="30">30 天有效</option><option value="never">长期有效</option></select><Button className="w-full whitespace-nowrap" disabled={busy} variant="secondary" onClick={createShare}>生成只读链接</Button></div>}
        {household.role === 'owner' && activeShares.length > 0 && <div className="space-y-2"><p className="text-xs font-medium">已生成的只读链接</p>{activeShares.map((share) => {
          const url = shareLinks[share.id]
          return <div key={share.id} className="border-t pt-2 space-y-2 text-xs">
            <div className="flex items-center justify-between gap-2"><span>{share.expires_at ? `有效至 ${new Date(share.expires_at).toLocaleDateString()}` : '长期有效'}</span><button type="button" className="shrink-0 text-expense" onClick={() => revokeShare(share.id)}>撤销链接</button></div>
            {url ? <div className="flex items-center gap-2"><div className="min-w-0 flex-1 break-all rounded bg-slate-50 dark:bg-slate-700 p-2">{url}</div>{copyButton(`share-${share.id}`, url, '只读链接')}</div> : <p className="text-slate-400">此链接由其他设备创建，链接地址无法恢复；如需使用，请撤销后重新生成。</p>}
          </div>
        })}</div>}
      </div>
    </Card>
  )
}
