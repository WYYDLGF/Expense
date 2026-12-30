import { useEffect, useState } from 'react'
import { supabase, isSupabaseConfigured } from '@/lib/supabase'
import Button from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import CloudBootstrap from '@/components/auth/CloudBootstrap'
import { maybeAutoBackup, syncUnsavedBackups } from '@/lib/autoBackup'

export default function AuthGate({ children }) {
  const [session, setSession] = useState(null)
  const [checking, setChecking] = useState(Boolean(supabase))
  const [localMode, setLocalMode] = useState(() => sessionStorage.getItem('expense-app:local-mode') === 'true')
  const [isSignUp, setIsSignUp] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!supabase) return
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setChecking(false) })
    const { data } = supabase.auth.onAuthStateChange((_event, next) => { setSession(next); setChecking(false) })
    return () => data.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if ((!isSupabaseConfigured || localMode) && !session && !window.location.pathname.startsWith('/share/')) {
      maybeAutoBackup()
      syncUnsavedBackups()
    }
  }, [localMode, session])

  if (!isSupabaseConfigured || window.location.pathname.startsWith('/share/')) return children
  if (session) return <CloudBootstrap session={session}>{children}</CloudBootstrap>
  if (localMode) return <><div className="sticky top-0 z-40 bg-amber-50 dark:bg-slate-800 px-4 py-1 text-right text-[11px]"><button className="text-brand-600" onClick={()=>{sessionStorage.removeItem('expense-app:local-mode');setLocalMode(false)}}>登录并启用云端同步</button></div>{children}</>
  if (checking) return <div className="min-h-screen grid place-items-center text-sm text-slate-500">正在连接账户…</div>

  const submit = async (event) => {
    event.preventDefault(); setBusy(true); setMessage('')
    try {
      const result = isSignUp
        ? await supabase.auth.signUp({ email: email.trim(), password, options: { emailRedirectTo: window.location.href } })
        : await supabase.auth.signInWithPassword({ email: email.trim(), password })
      if (result.error) throw result.error
      if (isSignUp && !result.data.session) setMessage('注册成功。请先按邮件提示完成验证，再回来登录。')
    } catch (error) { setMessage(error.message || '登录失败，请检查邮箱和密码。') }
    finally { setBusy(false) }
  }

  return <main className="min-h-screen bg-slate-50 dark:bg-slate-900 p-4 grid place-items-center"><Card className="w-full max-w-sm !p-5"><h1 className="text-lg font-semibold">{isSignUp ? '创建共享账户' : '登录共享账本'}</h1><p className="text-xs text-slate-500 mt-1 mb-4">登录后用于家庭成员共享；本机模式继续使用此浏览器中的本地数据。</p><form className="space-y-3" onSubmit={submit}><label className="block text-xs text-slate-500">邮箱<input className="input-base mt-1" type="email" required autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} /></label><label className="block text-xs text-slate-500">密码<input className="input-base mt-1" type="password" required minLength={8} autoComplete={isSignUp?'new-password':'current-password'} value={password} onChange={e=>setPassword(e.target.value)} /></label>{message&&<p className="text-xs text-slate-600 dark:text-slate-300">{message}</p>}<Button block disabled={busy}>{busy?'请稍候…':isSignUp?'注册':'登录'}</Button></form><button className="w-full text-xs text-brand-600 mt-3" onClick={()=>{setIsSignUp(v=>!v);setMessage('')}}>{isSignUp?'已有账户？登录':'没有账户？注册'}</button><div className="border-t mt-4 pt-3"><Button variant="secondary" block onClick={()=>{sessionStorage.setItem('expense-app:local-mode','true');setLocalMode(true)}}>仅在本机继续</Button></div></Card></main>
}
