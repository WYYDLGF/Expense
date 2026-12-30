import { useState } from 'react'
import * as Icons from 'lucide-react'
import { Plus, Trash2, Pencil, X, Check, ArrowUp, ArrowDown } from 'lucide-react'
import { Card } from '@/components/ui/Card'
import Button from '@/components/ui/Button'
import Input from '@/components/ui/Input'
import Modal from '@/components/ui/Modal'
import ConfirmDialog from '@/components/ui/ConfirmDialog'
import SegmentedControl from '@/components/ui/SegmentedControl'
import useCategoryStore from '@/store/useCategoryStore'
import useTransactionStore from '@/store/useTransactionStore'
import { useSortedCategories } from '@/hooks/useSortedCategories'
import { CATEGORY_COLORS, CATEGORY_ICONS } from '@/constants/colors'
import { FALLBACK_EXPENSE_ID, FALLBACK_INCOME_ID } from '@/constants/defaultCategories'

export const CategoryManager = () => {
  const addCategory = useCategoryStore((s) => s.addCategory)
  const updateCategory = useCategoryStore((s) => s.updateCategory)
  const removeCategory = useCategoryStore((s) => s.removeCategory)
  const moveCategory = useCategoryStore((s) => s.moveCategory)
  const sortMode = useCategoryStore((s) => s.sortMode)
  const setSortMode = useCategoryStore((s) => s.setSortMode)
  const removeByCategory = useTransactionStore((s) => s.removeByCategory)

  const [tab, setTab] = useState('expense')
  const [editing, setEditing] = useState(null) // { id?, name, icon, color, type }
  const [confirmDel, setConfirmDel] = useState(null)

  const list = useSortedCategories(tab)

  const openAdd = () =>
    setEditing({ name: '', icon: CATEGORY_ICONS[0], color: CATEGORY_COLORS[0], type: tab })
  const openEdit = (c) => setEditing({ ...c })

  const save = () => {
    if (!editing.name?.trim()) return
    if (editing.id) updateCategory(editing.id, editing)
    else addCategory(editing)
    setEditing(null)
  }

  const handleDelete = () => {
    if (!confirmDel) return
    const fallback = confirmDel.type === 'expense' ? FALLBACK_EXPENSE_ID : FALLBACK_INCOME_ID
    removeByCategory(confirmDel.id, fallback)
    removeCategory(confirmDel.id)
    setConfirmDel(null)
  }

  return (
    <Card>
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-sm font-semibold">分类管理</h3>
        <div className="flex items-center gap-2">
          <SegmentedControl
            size="sm"
            options={[
              { value: 'manual', label: '手动' },
              { value: 'amount', label: '按金额' },
              { value: 'frequency', label: '按频率' },
            ]}
            value={sortMode}
            onChange={setSortMode}
          />
          <Button size="sm" leftIcon={<Plus className="w-4 h-4" />} onClick={openAdd}>
            新增
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-700/50 mb-3">
        {['expense', 'income'].map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`h-8 rounded-lg text-sm font-medium transition ${
              tab === t
                ? 'bg-white dark:bg-slate-800 shadow-soft'
                : 'text-slate-500'
            }`}
          >
            {t === 'expense' ? '支出' : '收入'}
          </button>
        ))}
      </div>

      <div className="space-y-1">
        {list.map((c, i) => {
          const Icon = Icons[c.icon] || Icons.CircleDot
          return (
            <div
              key={c.id}
              className="flex items-center gap-3 px-2 py-2.5 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700/40"
            >
              <span
                className="w-8 h-8 rounded-lg flex items-center justify-center"
                style={{ backgroundColor: `${c.color}20`, color: c.color }}
              >
                <Icon className="w-4 h-4" />
              </span>
              <span className="flex-1 text-sm">{c.name}</span>
              {sortMode === 'manual' && (
                <span className="flex items-center gap-0.5">
                  <button
                    onClick={() => moveCategory(c.id, -1)}
                    disabled={i === 0}
                    className="p-1 rounded-md hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-30 disabled:hover:bg-transparent"
                    title="上移"
                  >
                    <ArrowUp className="w-3.5 h-3.5 text-slate-500" />
                  </button>
                  <button
                    onClick={() => moveCategory(c.id, 1)}
                    disabled={i === list.length - 1}
                    className="p-1 rounded-md hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-30 disabled:hover:bg-transparent"
                    title="下移"
                  >
                    <ArrowDown className="w-3.5 h-3.5 text-slate-500" />
                  </button>
                </span>
              )}
              {c.isDefault ? (
                <span className="text-xs text-slate-400">默认</span>
              ) : (
                <>
                  <button
                    onClick={() => openEdit(c)}
                    className="p-1.5 rounded-md hover:bg-slate-100 dark:hover:bg-slate-700"
                  >
                    <Pencil className="w-3.5 h-3.5 text-slate-500" />
                  </button>
                  <button
                    onClick={() => setConfirmDel(c)}
                    className="p-1.5 rounded-md hover:bg-slate-100 dark:hover:bg-slate-700"
                  >
                    <Trash2 className="w-3.5 h-3.5 text-slate-500 hover:text-expense" />
                  </button>
                </>
              )}
            </div>
          )
        })}
      </div>

      <Modal
        open={!!editing}
        onClose={() => setEditing(null)}
        title={editing?.id ? '编辑分类' : '新增分类'}
        footer={
          <>
            <Button variant="secondary" onClick={() => setEditing(null)}>取消</Button>
            <Button onClick={save}>保存</Button>
          </>
        }
      >
        {editing && (
          <div className="space-y-4">
            <div>
              <label className="text-xs text-slate-500 mb-1 block">名称</label>
              <Input
                value={editing.name}
                onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                placeholder="如：咖啡"
                maxLength={10}
              />
            </div>
            <div>
              <label className="text-xs text-slate-500 mb-1 block">颜色</label>
              <div className="flex flex-wrap gap-2">
                {CATEGORY_COLORS.map((color) => (
                  <button
                    key={color}
                    onClick={() => setEditing({ ...editing, color })}
                    className="w-7 h-7 rounded-full flex items-center justify-center transition"
                    style={{ backgroundColor: color }}
                  >
                    {editing.color === color && <Check className="w-3.5 h-3.5 text-white" />}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="text-xs text-slate-500 mb-1 block">图标</label>
              <div className="grid grid-cols-8 gap-1.5 max-h-48 overflow-auto p-1">
                {CATEGORY_ICONS.map((name) => {
                  const Icon = Icons[name]
                  return (
                    <button
                      key={name}
                      onClick={() => setEditing({ ...editing, icon: name })}
                      className={`aspect-square rounded-lg flex items-center justify-center transition ${
                        editing.icon === name
                          ? 'bg-brand-500 text-white'
                          : 'bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-200 hover:bg-slate-200'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </button>
                  )
                })}
              </div>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={!!confirmDel}
        onClose={() => setConfirmDel(null)}
        onConfirm={handleDelete}
        title="删除分类"
        message={`确定删除「${confirmDel?.name}」？该分类下的记录将归入「其他」。`}
      />
    </Card>
  )
}

export default CategoryManager
