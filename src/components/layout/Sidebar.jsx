import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import {
  Home,
  ListChecks,
  PieChart,
  BadgeDollarSign,
  Wallet,
  Activity,
  Settings as SettingsIcon,
  Plus,
  Eye,
  EyeOff,
  Landmark,
} from 'lucide-react'
import clsx from 'clsx'
import usePrivacyStore from '@/store/usePrivacyStore'

const NAV_GROUPS = [
  {
    title: '概览',
    items: [
      { to: '/', label: '财务总览', icon: Home, exact: true },
      { to: '/stats', label: '统计分析', icon: PieChart },
    ],
  },
  {
    title: '日常记账',
    items: [
      { to: '/records', label: '收支记录', icon: ListChecks },
      { to: '/budget', label: '年度预算', icon: BadgeDollarSign },
    ],
  },
  {
    title: '资产管理',
    items: [
      { to: '/assets', label: '资产与用途', icon: Wallet },
      { to: '/asset-changes', label: '资产变动', icon: Activity },
    ],
  },
  {
    title: '系统',
    items: [
      { to: '/settings', label: '系统设置', icon: SettingsIcon },
    ],
  },
]

export const Sidebar = () => {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const { hidden, toggle } = usePrivacyStore()

  return (
    <aside className="hidden lg:flex lg:flex-col lg:w-60 xl:w-64 lg:shrink-0 border-r border-stone-200/80 dark:border-slate-800/90 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md sticky top-[25px] h-[calc(100vh-25px)]">
      <div className="px-5 pt-6 pb-4">
        <button
          onClick={() => navigate('/')}
          className="flex items-center gap-3 text-left group"
        >
          <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-brand-500 to-brand-700 text-white grid place-items-center shadow-sm">
            <Landmark className="w-5 h-5" />
          </span>
          <div>
            <div className="text-base font-bold tracking-tight text-slate-900 dark:text-white">
              家庭理财
            </div>
            <div className="text-[11px] text-slate-400 tracking-wide">
              Personal Wealth
            </div>
          </div>
        </button>

        <button
          onClick={() => navigate('/add')}
          className="mt-5 w-full h-10 rounded-xl bg-brand-600 hover:bg-brand-700 active:scale-[0.98] text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5 shadow-sm transition"
        >
          <Plus className="w-4 h-4" />
          记一笔
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-2 space-y-5">
        {NAV_GROUPS.map((group) => (
          <div key={group.title}>
            <div className="px-3 mb-1.5 text-[11px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">
              {group.title}
            </div>
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const active = item.exact
                  ? pathname === item.to
                  : pathname.startsWith(item.to)
                const Icon = item.icon
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    className={clsx(
                      'flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all',
                      active
                        ? 'bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-100 shadow-[inset_0_0_0_1px_rgba(15,118,110,0.14)]'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-stone-100/80 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-slate-100'
                    )}
                  >
                    <Icon className={clsx('w-[18px] h-[18px] shrink-0', active && 'text-brand-600 dark:text-brand-100')} />
                    <span>{item.label}</span>
                  </NavLink>
                )
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="p-3 border-t border-stone-200/70 dark:border-slate-800">
        <button
          onClick={toggle}
          className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium text-slate-600 dark:text-slate-400 hover:bg-stone-100 dark:hover:bg-slate-800 transition"
        >
          <span className="inline-flex items-center gap-2">
            {hidden ? <EyeOff className="w-4 h-4 text-amber-600" /> : <Eye className="w-4 h-4" />}
            隐私模式
          </span>
          <span
            className={clsx(
              'px-2 py-0.5 rounded-full text-[10px]',
              hidden
                ? 'bg-amber-50 text-amber-700 dark:bg-amber-500/20 dark:text-amber-200'
                : 'bg-stone-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
            )}
          >
            {hidden ? '已隐藏' : '显示中'}
          </span>
        </button>
      </div>
    </aside>
  )
}

export default Sidebar
