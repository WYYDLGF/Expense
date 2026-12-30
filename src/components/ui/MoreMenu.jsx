import { useState, useEffect, useRef } from 'react'
import clsx from 'clsx'
import { MoreHorizontal } from 'lucide-react'

/**
 * 更多操作菜单（MoreMenu）：
 * 点击 ... 展开下拉菜单，点击外部或选中后关闭。
 * items: [{ key, label, danger?, onClick }]
 */
export function MoreMenu({ items, className, triggerClassName }) {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)

  useEffect(() => {
    if (!open) return
    const handler = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false)
    }
    document.addEventListener('pointerdown', handler)
    return () => document.removeEventListener('pointerdown', handler)
  }, [open])

  return (
    <div
      className={clsx('relative', className)}
      ref={ref}
      onClick={(e) => e.stopPropagation()}
    >
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={clsx(
          'p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-400 dark:text-slate-500 transition',
          triggerClassName
        )}
        aria-label="更多操作"
      >
        <MoreHorizontal className="w-4 h-4" />
      </button>
      {open && (
        <div className="absolute right-0 mt-1 w-40 bg-white dark:bg-slate-800 rounded-xl shadow-lg border border-slate-200 dark:border-slate-700 py-1 z-50">
          {items.map((it) => (
            <button
              key={it.key}
              type="button"
              disabled={it.disabled}
              onClick={() => {
                setOpen(false)
                it.onClick()
              }}
              className={clsx(
                'w-full text-left px-3 py-2 text-sm transition',
                it.disabled && 'opacity-40 cursor-not-allowed',
                it.danger
                  ? 'text-expense hover:bg-red-50 dark:hover:bg-red-950'
                  : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700'
              )}
            >
              {it.label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

export default MoreMenu