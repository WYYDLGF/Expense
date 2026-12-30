import { AlertTriangle, Wallet } from 'lucide-react'
import { Card } from '@/components/ui/Card'
import { ProgressBar } from '@/components/ui/ProgressBar'
import { formatMoney } from '@/lib/format'
import { formatDate } from '@/lib/date'

export const BudgetCard = ({ data, onClick }) => {
  const { spent, amount, ratio, overBudget, daysLeft, dailyAvg, label, color, subLabel } = data
  const hasBudget = amount > 0

  return (
    <button
      onClick={onClick}
      className="card w-full p-4 text-left hover:shadow-md transition"
    >
      <div className="flex items-center gap-2 mb-2">
        <div
          className="w-8 h-8 rounded-lg flex items-center justify-center"
          style={{ backgroundColor: `${color || '#3B82F6'}20`, color: color || '#3B82F6' }}
        >
          <Wallet className="w-4 h-4" />
        </div>
        <div className="flex-1">
          <div className="text-sm font-medium">{label}</div>
          {subLabel && <div className="text-xs text-slate-500">{subLabel}</div>}
        </div>
        {overBudget && (
          <span className="inline-flex items-center gap-1 text-xs text-expense font-medium">
            <AlertTriangle className="w-3.5 h-3.5" />
            超支
          </span>
        )}
      </div>

      {hasBudget ? (
        <>
          <div className="flex items-baseline justify-between mb-1.5">
            <span className="text-xs text-slate-500">
              {formatMoney(spent)} / {formatMoney(amount)}
            </span>
            <span className="text-xs tabular-nums text-slate-500">
              {(ratio * 100).toFixed(0)}%
            </span>
          </div>
          <ProgressBar value={spent} max={amount} overBudget={overBudget} color={color} />
          {daysLeft > 0 && (
            <div className="mt-2 text-xs text-slate-500">
              剩余 {daysLeft} 天 · 日均 {formatMoney(dailyAvg)}
            </div>
          )}
        </>
      ) : (
        <div className="text-xs text-slate-400">点击设置预算</div>
      )}
    </button>
  )
}

export default BudgetCard
