import { useState } from 'react'
import { Plus, Trash2, Wallet, Target } from 'lucide-react'
import { Card } from '@/components/ui/Card'
import Button from '@/components/ui/Button'
import Input from '@/components/ui/Input'
import Modal from '@/components/ui/Modal'
import Select from '@/components/ui/Select'
import useBudgetStore from '@/store/useBudgetStore'
import useSettingsStore from '@/store/useSettingsStore'
import useCategoryStore from '@/store/useCategoryStore'
import { BudgetCard } from './BudgetCard'
import { formatMoney } from '@/lib/format'
import dayjs from '@/lib/date'
import { useBudgetProgress } from '@/hooks/useBudgetProgress'

export const BudgetPanel = () => {
  const ym = dayjs().format('YYYY-MM')
  const { total, categoryBudgets } = useBudgetProgress(ym)
  const setTotalBudget = useBudgetStore((s) => s.setTotalBudget)
  const setCategoryBudget = useBudgetStore((s) => s.setCategoryBudget)
  const removeCategoryBudget = useBudgetStore((s) => s.removeCategoryBudget)
  const syncTotal = useSettingsStore((s) => s.setTotalBudget)
  const categories = useCategoryStore((s) => s.categories)

  const [editingTotal, setEditingTotal] = useState(false)
  const [totalInput, setTotalInput] = useState(String(total.amount || 0))
  const [adding, setAdding] = useState(false)
  const [newCatId, setNewCatId] = useState('')
  const [newAmount, setNewAmount] = useState('')

  const expenseCategories = categories.filter((c) => c.type === 'expense')
  const usedCatIds = new Set(categoryBudgets.map((b) => b.categoryId))
  const available = expenseCategories.filter((c) => !usedCatIds.has(c.id))

  const saveTotal = () => {
    setTotalBudget(Number(totalInput) || 0)
    syncTotal(Number(totalInput) || 0)
    setEditingTotal(false)
  }

  const addCategoryBudget = () => {
    if (!newCatId || !Number(newAmount)) return
    setCategoryBudget(newCatId, Number(newAmount))
    setNewCatId('')
    setNewAmount('')
    setAdding(false)
  }

  return (
    <Card>
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-sm font-semibold">预算管理</h3>
        <Button size="sm" leftIcon={<Plus className="w-4 h-4" />} onClick={() => setAdding(true)}>
          分类预算
        </Button>
      </div>

      <div className="space-y-2">
        <BudgetCard
          data={{
            ...total,
            label: '月度总预算',
            subLabel: total.daysLeft > 0 ? `剩余 ${total.daysLeft} 天` : '',
            color: '#3B82F6',
          }}
          onClick={() => {
            setTotalInput(String(total.amount || 0))
            setEditingTotal(true)
          }}
        />
        {categoryBudgets.length === 0 ? (
          <div className="text-center text-xs text-slate-400 py-4">
            还没有分类预算，点击「分类预算」添加
          </div>
        ) : (
          categoryBudgets.map((b) => (
            <BudgetCard
              key={b.id}
              data={{
                ...b,
                label: b.category?.name || '已删除',
                color: b.category?.color,
              }}
              onClick={() => {
                if (confirm(`确定删除「${b.category?.name}」的预算？`)) {
                  removeCategoryBudget(b.categoryId)
                }
              }}
            />
          ))
        )}
      </div>

      <Modal
        open={editingTotal}
        onClose={() => setEditingTotal(false)}
        title="月度总预算"
        footer={
          <>
            <Button variant="secondary" onClick={() => setEditingTotal(false)}>取消</Button>
            <Button onClick={saveTotal}>保存</Button>
          </>
        }
      >
        <label className="text-xs text-slate-500 mb-1 block">预算金额（¥）</label>
        <Input
          type="number"
          inputMode="decimal"
          value={totalInput}
          onChange={(e) => setTotalInput(e.target.value)}
          placeholder="0 表示不设预算"
          autoFocus
        />
        <p className="text-xs text-slate-400 mt-2">设为 0 表示不设总预算</p>
      </Modal>

      <Modal
        open={adding}
        onClose={() => setAdding(false)}
        title="添加分类预算"
        footer={
          <>
            <Button variant="secondary" onClick={() => setAdding(false)}>取消</Button>
            <Button onClick={addCategoryBudget}>保存</Button>
          </>
        }
      >
        <div className="space-y-3">
          <div>
            <label className="text-xs text-slate-500 mb-1 block">分类</label>
            <Select
              value={newCatId}
              onChange={setNewCatId}
              placeholder="选择分类"
              options={available.map((c) => ({ value: c.id, label: c.name }))}
            />
          </div>
          <div>
            <label className="text-xs text-slate-500 mb-1 block">月度预算（¥）</label>
            <Input
              type="number"
              inputMode="decimal"
              value={newAmount}
              onChange={(e) => setNewAmount(e.target.value)}
              placeholder="0"
            />
          </div>
        </div>
      </Modal>
    </Card>
  )
}

export default BudgetPanel
