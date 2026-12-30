import { useState, useEffect } from 'react'
import { Modal } from '@/components/ui/Modal'
import Button from '@/components/ui/Button'
import Input from '@/components/ui/Input'
import { AmountInput } from './AmountInput'
import { CategorySelect } from '@/components/category/CategorySelect'
import { computeAmount } from './AmountInput'
import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react'
import { MONTH_LABEL, CURRENT_MONTH, MONTH } from '@/lib/date'

const TYPE_OPTIONS = [
  { value: 'expense', label: '支出', active: 'bg-expense text-white shadow-soft', inactive: 'text-slate-600 dark:text-slate-300' },
  { value: 'income',  label: '收入', active: 'bg-income text-white shadow-soft',  inactive: 'text-slate-600 dark:text-slate-300' },
]

export const TransactionForm = ({ open, onClose, onSubmit, initial, defaultMonth }) => {
  const [type, setType] = useState(initial?.type || 'expense')
  const [amount, setAmount] = useState(initial ? String(initial.amount) : '')
  const [categoryId, setCategoryId] = useState(initial?.categoryId || '')
  const [month, setMonth] = useState(initial?.month || defaultMonth || CURRENT_MONTH())
  const [date, setDate] = useState(initial?.date || '')
  const [showMonthPicker, setShowMonthPicker] = useState(false)
  const [pickerYear, setPickerYear] = useState(Number((initial?.month || defaultMonth || CURRENT_MONTH()).slice(0, 4)))
  const [note, setNote] = useState(initial?.note || '')
  const [error, setError] = useState('')

  useEffect(() => {
    if (open) {
      setType(initial?.type || 'expense')
      setAmount(initial ? String(initial.amount) : '')
      setCategoryId(initial?.categoryId || '')
      setMonth(initial?.month || defaultMonth || CURRENT_MONTH())
      setDate(initial?.date || '')
      setNote(initial?.note || '')
      setError('')
    }
  }, [open, initial, defaultMonth])

  const pickType = (t) => {
    setType(t)
    setCategoryId('')
    setError('')
  }

  const handleDateChange = (v) => {
    setDate(v)
    if (v && MONTH(v)) setMonth(MONTH(v))
  }

  const handleMonthPick = (ym) => {
    setMonth(ym)
    setShowMonthPicker(false)
    if (ym !== MONTH(date)) setDate('')
  }

  const submit = (e) => {
    e?.preventDefault()
    const num = computeAmount(amount)
    if (num == null || num <= 0) return setError('请输入正确的金额')
    if (!month) return setError('请选择月份')
    if (!categoryId) return setError('请选择分类')
    onSubmit({ type, amount: num, categoryId, month, date: date || undefined, note: note.trim() })
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={initial ? '编辑记录' : '记一笔'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>取消</Button>
          <Button onClick={submit}>保存</Button>
        </>
      }
    >
      <form onSubmit={submit} className="space-y-4">
        <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-700/50">
          {TYPE_OPTIONS.map((o) => (
            <button
              type="button"
              key={o.value}
              onClick={() => pickType(o.value)}
              className={`h-9 rounded-lg text-sm font-medium transition ${
                type === o.value ? o.active : o.inactive
              }`}
            >
              {o.label}
            </button>
          ))}
        </div>

        <div>
          <label className="text-xs text-slate-500 dark:text-slate-400 mb-1 block">金额</label>
          <AmountInput
            value={amount}
            onChange={(v) => { setAmount(v); setError('') }}
            autoFocus={!initial}
          />
        </div>

        <div>
          <label className="text-xs text-slate-500 dark:text-slate-400 mb-1 block">分类</label>
          <CategorySelect
            type={type}
            value={categoryId}
            onChange={(v) => { setCategoryId(v); setError('') }}
          />
        </div>

        <div>
          <label className="text-xs text-slate-500 dark:text-slate-400 mb-1 block">日期</label>
          <Input
            type="date"
            value={date}
            onChange={(e) => handleDateChange(e.target.value)}
          />
          <p className="text-xs text-slate-400 mt-1">可选填；留空则仅按「月份」记录。</p>
        </div>

        <div>
          <label className="text-xs text-slate-500 dark:text-slate-400 mb-1 block">月份</label>
          <button
            type="button"
            onClick={() => setShowMonthPicker((s) => !s)}
            className="input-base flex items-center justify-between"
          >
            <span>{MONTH_LABEL(month)}</span>
            <ChevronDown className="w-4 h-4 text-slate-400" />
          </button>
          {showMonthPicker && (
            <div className="mt-2 card !p-3">
              <div className="flex items-center justify-between mb-3">
                <Button size="sm" variant="ghost" onClick={() => setPickerYear(pickerYear - 1)}>
                  <ChevronLeft className="w-4 h-4" />
                </Button>
                <span className="text-sm font-semibold">{pickerYear} 年</span>
                <Button size="sm" variant="ghost" onClick={() => setPickerYear(pickerYear + 1)}>
                  <ChevronRight className="w-4 h-4" />
                </Button>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {Array.from({ length: 12 }, (_, i) => {
                  const m = i + 1
                  const ym = `${pickerYear}-${String(m).padStart(2, '0')}`
                  const selected = ym === month
                  return (
                    <button
                      key={ym}
                      type="button"
                      onClick={() => handleMonthPick(ym)}
                      className={`h-9 rounded-lg text-sm font-medium transition ${
                        selected
                          ? 'bg-brand-500 text-white'
                          : 'bg-slate-100 dark:bg-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      {m} 月
                    </button>
                  )
                })}
              </div>
              <button
                type="button"
                onClick={() => { handleMonthPick(CURRENT_MONTH()); }}
                className="mt-2 w-full text-xs text-brand-500"
              >
                回到本月
              </button>
            </div>
          )}
        </div>

        <div>
          <label className="text-xs text-slate-500 dark:text-slate-400 mb-1 block">备注</label>
          <Input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="可填写备注（选填）"
            maxLength={100}
          />
        </div>

        {error && <p className="text-sm text-expense">{error}</p>}
      </form>
    </Modal>
  )
}

export default TransactionForm