import { useMemo } from 'react'
import { evalExpr, hasOperator } from '@/lib/math'
import { formatMoney } from '@/lib/format'
import clsx from 'clsx'

/**
 * 金额输入框：支持数学表达式 + 实时预览
 * 提交时返回已计算好的数值（不保存原始表达式）
 */
export const AmountInput = ({ value, onChange, onValidChange, autoFocus, symbol = '¥' }) => {
  const result = useMemo(() => evalExpr(value), [value])

  const showPreview = value && hasOperator(value)
  const previewValid = result.ok
  const previewText = !value
    ? ''
    : previewValid
    ? `= ${symbol === '¥' ? formatMoney(result.value) : `${symbol}${Number(result.value).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}`
    : `= ${result.error || '无效'}`

  return (
    <div>
      <div className="relative">
        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xl sm:text-2xl text-slate-400 pointer-events-none select-none whitespace-nowrap">
          {symbol || '¥'}
        </span>
        <input
          inputMode="decimal"
          autoFocus={autoFocus}
          value={value}
          onChange={(e) => {
            const v = e.target.value
            onChange(v)
            const r = evalExpr(v)
            onValidChange?.(r.ok ? r.value : null)
          }}
          placeholder="0.00"
          className={clsx(
            'w-full pr-3 py-3 text-2xl font-semibold tabular-nums rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-brand-500/40 focus:border-brand-500',
            String(symbol || '¥').length <= 1 ? 'pl-9' : String(symbol || '¥').length === 2 ? 'pl-14' : String(symbol || '¥').length === 3 ? 'pl-16' : 'pl-20'
          )}
        />
      </div>
      {showPreview && (
        <div
          className={clsx(
            'mt-1.5 text-xs tabular-nums px-1',
            previewValid ? 'text-slate-500' : 'text-expense'
          )}
        >
          {previewText}
          {previewValid && (
            <span className="ml-2 text-slate-400">（将保存计算结果）</span>
          )}
        </div>
      )}
    </div>
  )
}

/**
 * 工具：从任意字符串取值（可能含表达式）
 */
export const computeAmount = (input) => {
  const r = evalExpr(input)
  return r.ok ? r.value : null
}

export default AmountInput
