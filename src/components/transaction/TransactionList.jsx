import { MONTH_LABEL, MONTH_SHORT } from '@/lib/date'
import { TransactionItem } from './TransactionItem'

/**
 * 交易记录列表
 * @param grouped 'month' 按月分组 | 'none' 不分组
 */
export const TransactionList = ({
  transactions,
  categories,
  onEdit,
  onDelete,
  grouped = 'month',
  showMonth = true,
}) => {
  const catMap = new Map(categories.map((c) => [c.id, c]))

  if (grouped === 'month') {
    const groups = new Map()
    transactions.forEach((t) => {
      const key = t.month || '未知'
      if (!groups.has(key)) groups.set(key, [])
      groups.get(key).push(t)
    })
    const sortedKeys = Array.from(groups.keys()).sort((a, b) => b.localeCompare(a))

    return (
      <div className="space-y-4">
        {sortedKeys.map((month) => (
          <div key={month}>
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400 px-1 mb-1">
              {month === '未知' ? '未指定月份' : MONTH_LABEL(month)}
            </div>
            <div className="card divide-y divide-slate-100 dark:divide-slate-700/60 px-3">
              {groups.get(month).map((tx) => (
                <TransactionItem
                  key={tx.id}
                  tx={tx}
                  category={catMap.get(tx.categoryId)}
                  onEdit={onEdit}
                  onDelete={onDelete}
                  showMonth={false}
                />
              ))}
            </div>
          </div>
        ))}
      </div>
    )
  }

  return (
    <div className="card divide-y divide-slate-100 dark:divide-slate-700/60 px-3">
      {transactions.map((tx) => (
        <TransactionItem
          key={tx.id}
          tx={tx}
          category={catMap.get(tx.categoryId)}
          onEdit={onEdit}
          onDelete={onDelete}
          showMonth={showMonth}
        />
      ))}
    </div>
  )
}

export default TransactionList
