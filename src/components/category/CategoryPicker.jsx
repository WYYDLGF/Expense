import * as Icons from 'lucide-react'
import clsx from 'clsx'
import { useSortedCategories } from '@/hooks/useSortedCategories'

export const CategoryPicker = ({ type, value, onChange }) => {
  const list = useSortedCategories(type)
  return (
    <div className="grid grid-cols-4 gap-2">
      {list.map((c) => {
        const Icon = Icons[c.icon] || Icons.CircleDot
        const active = value === c.id
        return (
          <button
            type="button"
            key={c.id}
            onClick={() => onChange(c.id)}
            className={clsx(
              'flex flex-col items-center gap-1.5 p-2 rounded-xl border transition',
              active
                ? 'border-brand-500 bg-brand-50 dark:bg-brand-500/10'
                : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
            )}
          >
            <span
              className="w-9 h-9 rounded-full flex items-center justify-center"
              style={{ backgroundColor: `${c.color}20`, color: c.color }}
            >
              <Icon className="w-4.5 h-4.5" />
            </span>
            <span className="text-xs truncate w-full text-center">{c.name}</span>
          </button>
        )
      })}
    </div>
  )
}

export default CategoryPicker
