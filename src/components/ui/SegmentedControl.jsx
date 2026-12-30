import clsx from 'clsx'

/**
 * 轻量级 SegmentedControl（分段选择器）。
 * 复用 Tailwind + 统一 design token，不依赖 daisyUI。
 */
export function SegmentedControl({ options, value, onChange, className, size = 'md' }) {
  const sizes = {
    md: { box: 'p-0.5', item: 'px-4 py-1.5 text-sm' },
    sm: { box: 'p-0.5', item: 'px-2.5 py-1 text-xs' },
  }
  const s = sizes[size] || sizes.md
  return (
    <div className={clsx('inline-flex rounded-xl bg-slate-100 dark:bg-slate-800', s.box, className)}>
      {options.map((opt) => {
        const active = value === opt.value
        return (
          <button
            key={opt.value}
            type="button"
            onClick={() => onChange(opt.value)}
            className={clsx(
              'relative font-medium rounded-lg transition-all whitespace-nowrap',
              s.item,
              active
                ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-sm'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
            )}
          >
            {opt.label}
          </button>
        )
      })}
    </div>
  )
}

export default SegmentedControl