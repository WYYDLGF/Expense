import clsx from 'clsx'
import { Pencil, Trash2, ArrowLeftRight } from 'lucide-react'
import * as Icons from 'lucide-react'
import { formatMoney } from '@/lib/format'
import { MONTH_LABEL, MONTH_SHORT } from '@/lib/date'
import useAssetStore from '@/store/useAssetStore'

export const TransactionItem = ({ tx, category, onEdit, onDelete, showMonth = false }) => {
  const assets = useAssetStore((s) => s.assets)
  const Icon = Icons[category?.icon || 'CircleDot'] || Icons.CircleDot
  const isExpense = tx.type === 'expense'
  const isTransfer = tx.type === 'transfer'
  const month = tx.month || ''
  const nameById = (id) => assets.find((a) => a.id === id)?.name || '已删除账户'
  const dateText = tx.date || (showMonth && month ? MONTH_SHORT(month) : '')
  const accountText = tx.accountId ? nameById(tx.accountId) : ''

  if (isTransfer) {
    return (
      <div className="flex items-center gap-2.5 px-1 py-2">
        <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 bg-slate-100 dark:bg-slate-700 text-slate-500">
          <ArrowLeftRight className="w-4 h-4" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2 min-h-8">
            <span className="font-medium truncate">转账{tx.note && <span className="ml-1.5 text-xs font-normal text-slate-400">{tx.note}</span>}</span>
            <div className="flex items-center gap-1 shrink-0">
            <span className="font-semibold tabular-nums text-slate-600 dark:text-slate-300">
              {formatMoney(tx.amount)}
            </span>
            <ActionButtons tx={tx} onEdit={onEdit} onDelete={onDelete} />
            </div>
          </div>
          <div className="flex items-center justify-between mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            <span className="truncate">
              {nameById(tx.fromAccountId)} → {nameById(tx.toAccountId)}
            </span>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="flex items-center gap-2.5 px-1 py-2">
      <div
        className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
        style={{
          backgroundColor: `${category?.color || '#64748B'}20`,
          color: category?.color || '#64748B',
        }}
      >
        <Icon className="w-4 h-4" />
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between gap-2 min-h-8">
          <span className="font-medium truncate">
            {category?.name || '已删除分类'}
            {tx.note && <span className="ml-1.5 text-xs font-normal text-slate-400 dark:text-slate-500">{tx.note}</span>}
          </span>
          <div className="flex items-center gap-1 shrink-0">
          <span
            className={clsx(
              'font-semibold tabular-nums shrink-0',
              isExpense ? 'text-expense' : 'text-income'
            )}
          >
              {tx.amount < 0 ? '+' : isExpense ? '-' : '+'}{formatMoney(Math.abs(tx.amount))}{tx.currency && tx.currency !== 'CNY' ? ` ${tx.currency}` : ''}
          </span>
          <ActionButtons tx={tx} onEdit={onEdit} onDelete={onDelete} />
          </div>
        </div>
        <div className="flex items-center justify-between mt-0.5 text-xs text-slate-500 dark:text-slate-400">
          <span className="truncate">
            {dateText}
            {accountText && (
              <span className="ml-1.5 text-slate-400">· {accountText}</span>
            )}
          </span>
        </div>
      </div>
    </div>
  )
}

const ActionButtons = ({ tx, onEdit, onDelete }) => (
  <>
    <button onClick={() => onEdit?.(tx)} className="p-1 rounded-md hover:bg-slate-100 dark:hover:bg-slate-700" aria-label="编辑">
      <Pencil className="w-3.5 h-3.5" />
    </button>
    <button onClick={() => onDelete?.(tx)} className="p-1 rounded-md hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-500 hover:text-expense" aria-label="删除">
      <Trash2 className="w-3.5 h-3.5" />
    </button>
  </>
)

export default TransactionItem
