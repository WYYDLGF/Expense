import { useMemo, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import clsx from 'clsx'
import useAssetAccountTypeStore from '@/store/useAssetAccountTypeStore'
import useSnapshotStore from '@/store/useSnapshotStore'
import useAssetChangeStore from '@/store/useAssetChangeStore'
import { getAccountCurrentBalance } from '@/lib/assets'
import { USER_LABEL } from '@/lib/users'
import { OWNER_TINTS } from './icons'

const OWNER_ORDER = { rll: 0, wyy: 1, unassigned: 2 }

/** 与「按账户」页面保持一致的排序：账户类型字典 → 所属人 → 余额降序 → 币种，已归档靠后 */
export function useSortedAccounts(accounts = []) {
  const types = useAssetAccountTypeStore((s) => s.types)
  const snapshots = useSnapshotStore((s) => s.snapshots)
  const assetChanges = useAssetChangeStore((s) => s.records)

  return useMemo(() => {
    const typeOrderById = new Map((types || []).map((t, i) => [t.id, t.sortOrder ?? i]))
    const balanceById = new Map(
      (accounts || []).map((a) => [a.id, getAccountCurrentBalance(a, snapshots, assetChanges)])
    )
    return [...(accounts || [])].sort((x, y) => {
      if (!!x.archived !== !!y.archived) return x.archived ? 1 : -1
      const tx = typeOrderById.get(x.type || 'other') ?? 999
      const ty = typeOrderById.get(y.type || 'other') ?? 999
      if (tx !== ty) return tx - ty
      const ox = OWNER_ORDER[x.ownerId || 'unassigned'] ?? 2
      const oy = OWNER_ORDER[y.ownerId || 'unassigned'] ?? 2
      if (ox !== oy) return ox - oy
      const bd = (balanceById.get(y.id) || 0) - (balanceById.get(x.id) || 0)
      if (bd !== 0) return bd
      return String(x.currency || 'CNY').toUpperCase().localeCompare(String(y.currency || 'CNY').toUpperCase())
    })
  }, [accounts, types, snapshots, assetChanges])
}

/** 分列对齐的账户选择框：账户名 | 货币单位 | 所有人 */
export default function AccountPicker({ accounts = [], value, onChange, placeholder = '请选择账户' }) {
  const [open, setOpen] = useState(false)
  const sorted = useSortedAccounts(accounts)
  const sel = sorted.find((a) => a.id === value)

  const renderRow = (a) => (
    <span className="flex-1 min-w-0 grid grid-cols-[minmax(0,1fr)_44px_40px] items-center gap-2">
      <span className="truncate text-slate-900 dark:text-slate-100">{a.name}</span>
      <span className="text-xs font-medium text-slate-500 dark:text-slate-400 text-center tabular-nums">
        {(a.currency || 'CNY').toUpperCase()}
      </span>
      <span className="flex justify-center">
        {a.ownerId && a.ownerId !== 'unassigned' ? (
          <span className={`text-[10px] font-semibold px-1.5 py-px rounded-md leading-4 whitespace-nowrap ${OWNER_TINTS[a.ownerId] || 'bg-slate-100 text-slate-500'}`}>
            {USER_LABEL(a.ownerId)}
          </span>
        ) : null}
      </span>
    </span>
  )

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={clsx('input-base flex items-center justify-between gap-2 text-left', !sel && 'text-slate-400 dark:text-slate-500')}
      >
        {sel ? renderRow(sel) : <span className="flex-1">{placeholder}</span>}
        <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
          <div className="absolute z-20 mt-1 w-full max-h-60 overflow-auto card !p-1">
            {sorted.length === 0 ? (
              <div className="px-3 py-2 text-sm text-slate-400">无可选择账户</div>
            ) : (
              <>
                <div className="grid grid-cols-[minmax(0,1fr)_44px_40px] gap-2 px-3 py-1 text-[10px] font-medium text-slate-400 border-b border-stone-100 dark:border-slate-700/70 mb-0.5">
                  <span>账户名称</span>
                  <span className="text-center">币种</span>
                  <span className="text-center">归属</span>
                </div>
                {sorted.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => {
                      onChange?.(a.id)
                      setOpen(false)
                    }}
                    className={clsx(
                      'w-full text-left px-3 py-2 rounded-lg text-sm transition flex items-center',
                      'hover:bg-slate-100 dark:hover:bg-slate-700',
                      value === a.id && 'bg-brand-50 dark:bg-brand-500/10'
                    )}
                  >
                    {renderRow(a)}
                  </button>
                ))}
              </>
            )}
          </div>
        </>
      )}
    </div>
  )
}
