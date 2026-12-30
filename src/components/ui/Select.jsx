import clsx from 'clsx'
import { forwardRef, useState } from 'react'
import { ChevronDown } from 'lucide-react'

export const Select = forwardRef(function Select(
  { className, options = [], value, onChange, placeholder = '请选择', ...props },
  ref
) {
  const [open, setOpen] = useState(false)
  const current = options.find((o) => o.value === value)
  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={clsx('input-base flex items-center justify-between text-left', className)}
        {...props}
      >
        <span className={clsx(!current && 'text-slate-400 dark:text-slate-500')}>
          {current ? current.label : placeholder}
        </span>
        <ChevronDown className="w-4 h-4 text-slate-400" />
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
          <div className="absolute z-20 mt-1 w-full max-h-60 overflow-auto card !p-1">
            {options.map((o) => (
              <button
                key={o.value}
                type="button"
                onClick={() => {
                  onChange?.(o.value)
                  setOpen(false)
                }}
                className={clsx(
                  'w-full text-left px-3 py-2 rounded-lg text-sm transition',
                  'hover:bg-slate-100 dark:hover:bg-slate-700',
                  value === o.value && 'bg-brand-50 dark:bg-brand-500/10 text-brand-600 dark:text-brand-100'
                )}
              >
                {o.label}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  )
})

export default Select
