import { useState, useRef, useEffect } from 'react'
import * as Icons from 'lucide-react'
import { ChevronDown, Search } from 'lucide-react'
import clsx from 'clsx'
import { useSortedCategories } from '@/hooks/useSortedCategories'

/**
 * 分类下拉选择器（替代原本的网格选择器）
 * 选中项展示图标 + 颜色点 + 名称
 * 下拉列表展示所有当前 type 的分类
 */
export const CategorySelect = ({ type, value, onChange, placeholder = '请选择分类' }) => {
  const [open, setOpen] = useState(false)
  const [keyword, setKeyword] = useState('')
  const ref = useRef(null)

  const list = useSortedCategories(type)
  const current = list.find((c) => c.id === value)
  const filtered = keyword
    ? list.filter((c) => c.name.toLowerCase().includes(keyword.toLowerCase()))
    : list

  useEffect(() => {
    if (!open) setKeyword('')
  }, [open])

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="input-base flex items-center justify-between text-left min-h-[44px]"
      >
        {current ? (
          <span className="inline-flex items-center gap-2 min-w-0">
            <span
              className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0"
              style={{ backgroundColor: `${current.color}20`, color: current.color }}
            >
              <CategoryIcon name={current.icon} className="w-4 h-4" />
            </span>
            <span className="truncate">{current.name}</span>
          </span>
        ) : (
          <span className="text-slate-400">{placeholder}</span>
        )}
        <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
          <div className="absolute z-20 mt-1 w-full card !p-1 max-h-72 overflow-hidden flex flex-col">
            <div className="px-2 pt-2 pb-1">
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  autoFocus
                  value={keyword}
                  onChange={(e) => setKeyword(e.target.value)}
                  placeholder="搜索分类"
                  className="w-full pl-7 pr-2 py-1.5 text-xs rounded-lg bg-slate-100 dark:bg-slate-700/60 focus:outline-none"
                />
              </div>
            </div>
            <div className="overflow-auto flex-1">
              {filtered.length === 0 ? (
                <div className="px-3 py-6 text-center text-xs text-slate-400">
                  没有匹配的分类
                </div>
              ) : (
                filtered.map((c) => {
                  const active = c.id === value
                  return (
                    <button
                      type="button"
                      key={c.id}
                      onClick={() => { onChange(c.id); setOpen(false) }}
                      className={clsx(
                        'w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-sm transition',
                        active
                          ? 'bg-brand-50 dark:bg-brand-500/10 text-brand-600 dark:text-brand-100'
                          : 'hover:bg-slate-100 dark:hover:bg-slate-700/60'
                      )}
                    >
                      <span
                        className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0"
                        style={{ backgroundColor: `${c.color}20`, color: c.color }}
                      >
                        <CategoryIcon name={c.icon} className="w-4 h-4" />
                      </span>
                      <span className="flex-1 text-left truncate">{c.name}</span>
                      {c.isDefault && (
                        <span className="text-[10px] text-slate-400">默认</span>
                      )}
                    </button>
                  )
                })
              )}
            </div>
          </div>
        </>
      )}
    </div>
  )
}

const CategoryIcon = ({ name, className }) => {
  const Icon = Icons[name] || Icons.CircleDot
  return <Icon className={className} />
}

export default CategorySelect
