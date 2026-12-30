import clsx from 'clsx'

export const ProgressBar = ({ value = 0, max = 100, color, overBudget }) => {
  const ratio = max > 0 ? Math.min(value / max, 1) : 0
  const visualRatio = max > 0 ? value / max : 0
  const barColor =
    color ||
    (overBudget
      ? 'bg-expense'
      : visualRatio > 0.8
      ? 'bg-amber-500'
      : 'bg-brand-500')

  return (
    <div className="w-full">
      <div className="h-2 w-full bg-slate-100 dark:bg-slate-700 rounded-full overflow-hidden">
        <div
          className={clsx('h-full transition-all duration-500', barColor)}
          style={{ width: `${ratio * 100}%` }}
        />
      </div>
    </div>
  )
}

export default ProgressBar
