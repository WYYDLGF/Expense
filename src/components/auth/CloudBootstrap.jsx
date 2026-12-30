import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { applyLedger, hasLocalLedger, isSameLedger, readLocalLedger, rehydrateStores, replaceCloudLedger } from '@/lib/cloudSync'
import useTransactionStore from '@/store/useTransactionStore'
import useCategoryStore from '@/store/useCategoryStore'
import useBudgetStore from '@/store/useBudgetStore'
import useSettingsStore from '@/store/useSettingsStore'
import useAssetStore from '@/store/useAssetStore'
import useSnapshotStore from '@/store/useSnapshotStore'
import usePoolStore from '@/store/usePoolStore'
import useAllocationStore from '@/store/useAllocationStore'
import useCurrencyStore from '@/store/useCurrencyStore'
import useAssetAccountTypeStore from '@/store/useAssetAccountTypeStore'
import useAssetChangeStore from '@/store/useAssetChangeStore'
import Button from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { maybeAutoBackup, syncUnsavedBackups } from '@/lib/autoBackup'

const STORES = [
  useTransactionStore,
  useCategoryStore,
  useBudgetStore,
  useSettingsStore,
  useAssetStore,
  useSnapshotStore,
  usePoolStore,
  useAllocationStore,
  useCurrencyStore,
  useAssetAccountTypeStore,
  useAssetChangeStore,
]

const applyAndRehydrate = async (payload) => {
  applyLedger(payload)
  await rehydrateStores(STORES, payload)
}

export default function CloudBootstrap({ session, children }) {
  const [state, setState] = useState({ status: 'loading', message: '正在查找家庭账本…' })
  const [choice, setChoice] = useState(null)
  const [busy, setBusy] = useState(false)
  const [syncStatus, setSyncStatus] = useState('已连接')

  useEffect(() => {
    let cancelled = false
    const init = async () => {
      try {
        const inviteToken = new URLSearchParams(window.location.search).get('invite')
        if (inviteToken) {
          const accepted = await supabase.rpc('accept_household_invite', { raw_token: inviteToken })
          if (accepted.error) throw accepted.error
          const cleanUrl = new URL(window.location.href)
          cleanUrl.searchParams.delete('invite')
          window.history.replaceState({}, '', cleanUrl)
        }
        let { data: members, error } = await supabase
          .from('household_members')
          .select('household_id,role')
          .order('created_at', { ascending: true })
          .limit(1)
        if (error) throw error
        if (!members?.length) {
          const created = await supabase.rpc('create_household', { household_name: '家庭账本' })
          if (created.error) throw created.error
          members = [{ household_id: created.data, role: 'owner' }]
        }
        const member = members[0]
        const { data, error: dataError } = await supabase
          .from('household_data')
          .select('payload,revision,updated_by')
          .eq('household_id', member.household_id)
          .maybeSingle()
        if (dataError) throw dataError
        const cloudPayload = data?.payload || {}
        const cloudHasData = Object.keys(cloudPayload).length > 0
        const localPayload = readLocalLedger()
        const localHasData = hasLocalLedger(localPayload)
        const linkedHousehold = localStorage.getItem('expense-app:cloud-household-id')
        if (cancelled) return
        if (linkedHousehold === member.household_id) {
          await applyAndRehydrate(cloudPayload)
          if (cancelled) return
          setState({ status: 'ready', member, revision: data?.revision || 1 })
        } else if (cloudHasData || localHasData) {
          setChoice({ member, data, cloudPayload, localPayload, localHasData })
          setState({ status: 'choose', message: '' })
        } else {
          localStorage.setItem('expense-app:cloud-household-id', member.household_id)
          setChoice({ member, data, cloudPayload, localPayload, localHasData })
          await applyAndRehydrate(cloudPayload)
          if (cancelled) return
          setState({ status: 'ready', member, revision: data?.revision || 1 })
        }
      } catch (error) {
        if (!cancelled) setState({ status: 'error', message: error.message || '云端账本连接失败' })
      }
    }
    init()
    return () => { cancelled = true }
  }, [session.user.id])

  useEffect(() => {
    if (state.status !== 'ready') return
    maybeAutoBackup()
    syncUnsavedBackups()
  }, [state.status, state.member?.household_id])

  const migrate = async (direction) => {
    if (!choice) return
    setBusy(true)
    try {
      const { member, data, cloudPayload, localPayload } = choice
      if (direction === 'upload') {
        const payload = readLocalLedger()
        const nextRevision = data?.revision || 1
        const result = await supabase
          .from('household_data')
          .upsert(
            {
              household_id: member.household_id,
              payload,
              revision: nextRevision + 1,
              updated_by: session.user.id,
              updated_at: new Date().toISOString(),
            },
            { onConflict: 'household_id' }
          )
        if (result.error) throw result.error
        localStorage.setItem('expense-app:precloud-backup', JSON.stringify(localPayload))
        localStorage.setItem('expense-app:cloud-household-id', member.household_id)
        setState({ status: 'ready', member, revision: nextRevision + 1 })
      } else {
        localStorage.setItem('expense-app:precloud-backup', JSON.stringify(localPayload))
        localStorage.setItem('expense-app:cloud-household-id', member.household_id)
        await applyAndRehydrate(cloudPayload)
        setState({ status: 'ready', member, revision: data?.revision || 1 })
      }
    } catch (error) {
      setState({ status: 'error', message: error.message || '迁移失败' })
    } finally {
      setBusy(false)
    }
  }

  useEffect(() => {
    if (state.status !== 'ready' || !state.member) return
    let timer = null
    let disposed = false
    let revision = state.revision || 1
    let syncing = false
    let pendingSync = false
    let applyingRemote = false

    const applyRemote = async (payload, nextRevision) => {
      if (disposed) return
      applyingRemote = true
      try {
        revision = nextRevision
        if (!isSameLedger(readLocalLedger(), payload)) {
          await applyAndRehydrate(payload)
        }
        pendingSync = false
        clearTimeout(timer)
        if (!disposed) setSyncStatus('已同步')
      } finally {
        applyingRemote = false
      }
    }

    const pullLatest = async () => {
      if (disposed || syncing || applyingRemote) return
      if (pendingSync) {
        clearTimeout(timer)
        await sync()
        return
      }
      try {
        const { data, error } = await supabase
          .from('household_data')
          .select('payload,revision')
          .eq('household_id', state.member.household_id)
          .single()
        if (error || !data || disposed) return
        if (data.revision > revision) {
          await applyRemote(data.payload, data.revision)
        }
      } catch (error) {
        console.error('[cloud-sync] pull failed:', error.message)
      }
    }

    const sync = async () => {
      if (disposed || state.member.role === 'viewer') return
      if (syncing) {
        pendingSync = true
        return
      }
      pendingSync = false
      syncing = true
      setSyncStatus('同步中…')
      try {
        const next = await replaceCloudLedger(
          supabase,
          state.member.household_id,
          session.user.id,
          readLocalLedger(),
          revision
        )
        if (next == null) {
          const { data, error } = await supabase
            .from('household_data')
            .select('payload,revision')
            .eq('household_id', state.member.household_id)
            .single()
          if (error) throw error
          await applyRemote(data.payload, data.revision)
          return
        }
        revision = next
        setSyncStatus('已同步')
      } catch (error) {
        setSyncStatus('同步失败')
        console.error('[cloud-sync]', error.message)
      } finally {
        syncing = false
        if (pendingSync && !disposed) {
          clearTimeout(timer)
          timer = setTimeout(sync, 300)
        }
      }
    }

    const unsubs = STORES.map((store) =>
      store.subscribe(() => {
        if (applyingRemote || disposed) return
        pendingSync = true
        clearTimeout(timer)
        timer = setTimeout(sync, 900)
      })
    )

    const channel = supabase
      .channel(`household-${state.member.household_id}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'household_data',
          filter: `household_id=eq.${state.member.household_id}`,
        },
        async (payload) => {
          if (disposed || !payload.new) return
          if (payload.new.revision <= revision) return
          if (isSameLedger(readLocalLedger(), payload.new.payload)) {
            revision = payload.new.revision
            setSyncStatus('已同步')
            return
          }
          await applyRemote(payload.new.payload, payload.new.revision)
        }
      )
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          pullLatest()
        }
      })

    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        if (pendingSync) {
          clearTimeout(timer)
          sync()
        }
        return
      }
      if (document.visibilityState === 'visible') {
        pullLatest()
      }
    }
    const onWake = () => { pullLatest() }
    const onPageHide = () => {
      if (pendingSync) {
        clearTimeout(timer)
        sync()
      }
    }

    document.addEventListener('visibilitychange', onVisibilityChange)
    window.addEventListener('focus', onWake)
    window.addEventListener('online', onWake)
    window.addEventListener('pagehide', onPageHide)

    return () => {
      disposed = true
      clearTimeout(timer)
      unsubs.forEach((fn) => fn())
      supabase.removeChannel(channel)
      document.removeEventListener('visibilitychange', onVisibilityChange)
      window.removeEventListener('focus', onWake)
      window.removeEventListener('online', onWake)
      window.removeEventListener('pagehide', onPageHide)
    }
  }, [state.status, state.member?.household_id, state.member?.role, session.user.id])

  if(state.status==='loading')return <div className="min-h-screen grid place-items-center text-sm text-slate-500">{state.message}</div>
  if(state.status==='error')return <main className="min-h-screen grid place-items-center p-4"><Card className="max-w-md"><h1 className="font-semibold">无法打开云端账本</h1><p className="text-sm text-expense my-3 break-words">{state.message}</p><Button onClick={()=>supabase.auth.signOut()}>退出并重试</Button></Card></main>
  if(state.status==='choose'&&choice)return <main className="min-h-screen grid place-items-center bg-slate-50 dark:bg-slate-900 p-4"><Card className="max-w-md space-y-3"><h1 className="font-semibold">选择账本数据来源</h1>{choice.localHasData&&<p className="text-sm text-slate-500">检测到此浏览器有本地数据。选择上传到家庭云账本，或使用云端数据。本地数据会先保存一份备份。</p>}{!choice.localHasData&&<p className="text-sm text-slate-500">家庭云账本已有数据；本机没有记账数据。</p>}<Button block disabled={busy||!choice.localHasData} onClick={()=>migrate('upload')}>{busy?'处理中…':'用本机数据覆盖云端'}</Button><Button block variant="secondary" disabled={busy} onClick={()=>migrate('download')}>使用云端数据</Button></Card></main>

  const preventViewerEdit=(event)=>{if(state.member?.role!=='viewer')return;if(event.target.closest('button,input,textarea,select,[contenteditable="true"]')){event.preventDefault();event.stopPropagation()}}
  const dotColor = syncStatus === '同步失败' ? 'bg-expense' : syncStatus === '同步中…' ? 'bg-amber-500 animate-pulse' : 'bg-income'
  return <><div className="sticky top-0 z-40 bg-white/80 dark:bg-[#0b1211]/90 backdrop-blur border-b border-stone-200/70 dark:border-slate-800/80 px-4 py-1 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400"><span className="inline-flex items-center gap-1.5"><span className={`w-1.5 h-1.5 rounded-full ${dotColor}`} />家庭账本 · {syncStatus}{state.member?.role==='viewer'?' · 只读':''}</span><button className="hover:text-slate-800 dark:hover:text-slate-200 transition" onClick={()=>supabase.auth.signOut()}>退出登录</button></div><div onClickCapture={preventViewerEdit} onChangeCapture={preventViewerEdit} onKeyDownCapture={preventViewerEdit}>{children}</div></>
}
