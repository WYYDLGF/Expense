import { NavLink, useLocation } from 'react-router-dom'
import { Home, ListChecks, PieChart, Settings as SettingsIcon, Wallet, Activity, BadgeDollarSign } from 'lucide-react'
import clsx from 'clsx'

const ITEMS = [
  { to: '/', label: '总览', icon: Home, exact: true },
  { to: '/records', label: '收支', icon: ListChecks },
  { to: '/stats', label: '统计', icon: PieChart },
  { to: '/budget', label: '预算', icon: BadgeDollarSign },
  { to: '/assets', label: '资产', icon: Wallet },
  { to: '/asset-changes', label: '变动', icon: Activity },
  { to: '/settings', label: '设置', icon: SettingsIcon },
]

export const TabBar = () => {
  const { pathname } = useLocation()
  return (
    <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-stone-200/80 dark:border-slate-800 pb-[env(safe-area-inset-bottom)]">
      <div className="max-w-xl mx-auto grid grid-cols-7 px-1">
        {ITEMS.map((it) => {
          const active = it.exact ? pathname === it.to : pathname.startsWith(it.to)
          const Icon = it.icon
          return (
            <NavLink
              key={it.to}
              to={it.to}
              className={clsx(
                'flex flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-medium transition active:scale-95',
                active
                  ? 'text-brand-600 dark:text-brand-100'
                  : 'text-slate-500 dark:text-slate-400'
              )}
            >
              <span
                className={clsx(
                  'px-2 py-1 rounded-full transition-colors',
                  active ? 'bg-brand-100/80 dark:bg-brand-500/20' : 'bg-transparent'
                )}
              >
                <Icon className={clsx('w-4 h-4', active && 'stroke-[2.25]')} />
              </span>
              <span className="whitespace-nowrap">{it.label}</span>
            </NavLink>
          )
        })}
      </div>
    </nav>
  )
}

export default TabBar
