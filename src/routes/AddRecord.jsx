import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import * as Icons from 'lucide-react'
import {
  ArrowLeft, Calendar, ChevronDown, ChevronLeft, ChevronRight,
  Search, Check, Plus, Sparkles, Clock,
} from 'lucide-react'
import clsx from 'clsx'
import useTransactionStore from '@/store/useTransactionStore'
import { useSortedCategories } from '@/hooks/useSortedCategories'
import { evalExpr, hasOperator } from '@/lib/math'
import { formatMoney } from '@/lib/format'
import { MONTH_LABEL, CURRENT_MONTH, MONTH, TODAY } from '@/lib/date'
import { Card } from '@/components/ui/Card'
import Button from '@/components/ui/Button'
import Input from '@/components/ui/Input'

const TYPE_OPTIONS = [
  {
    value: 'expense',
    label: '支出',
    active: 'bg-expense text-white shadow-soft',
    inactive: 'text-stone-500 dark:text-slate-400 hover:text-stone-800 dark:hover:text-slate-200',
  },
  {
    value: 'income',
    label: '收入',
    active: 'bg-income text-white shadow-soft',
    inactive: 'text-stone-500 dark:text-slate-400 hover:text-stone-800 dark:hover:text-slate-200',
  },
]

const CategoryIcon = ({ name, className }) => {
  const Icon = Icons[name] || Icons.CircleDot
  return <Icon className={className} />
}

const getYesterday = () => {
  const d = new Date()
  d.setDate(d.getDate() - 1)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export const AddRecord = () => {
  const navigate = useNavigate()
  const { id } = useParams()
  const [params] = useSearchParams()
  const editing = !!id

  const transactions = useTransactionStore((s) => s.transactions)
  const addTransaction = useTransactionStore((s) => s.addTransaction)
  const updateTransaction = useTransactionStore((s) => s.updateTransaction)

  const monthParam = params.get('month')
  const defaultMonth = /^\d{4}-\d{2}$/.test(monthParam || '') ? monthParam : CURRENT_MONTH()
  const initial = editing ? transactions.find((t) => t.id === id) : null

  const [type, setType] = useState(initial?.type || 'expense')
  const [amount, setAmount] = useState(initial ? String(initial.amount) : '')
  const [categoryId, setCategoryId] = useState(initial?.categoryId || '')
  const [month, setMonth] = useState(initial?.month || defaultMonth)
  const [date, setDate] = useState(initial?.date || (editing ? '' : TODAY()))
  const [note, setNote] = useState(initial?.note || '')
  const [keyword, setKeyword] = useState('')
  const [showMonthPicker, setShowMonthPicker] = useState(false)
  const [pickerYear, setPickerYear] = useState(Number((initial?.month || defaultMonth).slice(0, 4)))
  const [error, setError] = useState('')
  const [savedToast, setSavedToast] = useState('')

  useEffect(() => {
    if (editing && !initial) {
      navigate('/records', { replace: true })
    }
  }, [editing, initial, navigate])

  useEffect(() => {
    if (initial) {
      setType(initial.type || 'expense')
      setAmount(String(initial.amount))
      setCategoryId(initial.categoryId || '')
      setMonth(initial.month || defaultMonth)
      setDate(initial.date || '')
      setNote(initial.note || '')
      setPickerYear(Number((initial.month || defaultMonth).slice(0, 4)))
      setError('')
    }
  }, [initial?.id])

  const categories = useSortedCategories(type)
  const selectedCategory = categories.find((c) => c.id === categoryId)
  const filteredCategories = useMemo(() => {
    const q = keyword.trim().toLowerCase()
    if (!q) return categories
    return categories.filter((c) => c.name.toLowerCase().includes(q))
  }, [categories, keyword])

  // 近期同类型记录（用于快速复用分类和备注）
  const recentTemplates = useMemo(() => {
    const seen = new Set()
    const list = []
    const sorted = [...transactions]
      .filter((t) => t.type === type)
      .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
    for (const t of sorted) {
      const cat = categories.find((c) => c.id === t.categoryId)
      if (!cat) continue
      const key = `${t.categoryId}::${(t.note || '').trim()}`
      if (seen.has(key)) continue
      seen.add(key)
      list.push({ ...t, category: cat })
      if (list.length >= 6) break
    }
    return list
  }, [transactions, type, categories])

  const exprResult = useMemo(() => evalExpr(amount), [amount])
  const showPreview = !!amount && hasOperator(amount)
  const isExpense = type === 'expense'

  const pickType = (next) => {
    setType(next)
    setCategoryId('')
    setKeyword('')
    setError('')
  }

  const handleDateChange = (v) => {
    setDate(v)
    if (v && MONTH(v)) {
      const m = MONTH(v)
      setMonth(m)
      setPickerYear(Number(m.slice(0, 4)))
    }
  }

  const handleMonthPick = (ym) => {
    setMonth(ym)
    setShowMonthPicker(false)
    if (date && ym !== MONTH(date)) setDate('')
  }

  const validateAndBuild = () => {
    const num = exprResult.ok ? exprResult.value : null
    if (num == null || num <= 0) {
      setError('请输入正确的金额')
      return null
    }
    if (!month) {
      setError('请选择归属月份')
      return null
    }
    if (!categoryId) {
      setError('请在右侧选择一个分类')
      return null
    }
    return {
      type,
      amount: num,
      categoryId,
      month,
      date: date || undefined,
      note: note.trim(),
    }
  }

  const handleSave = (e, keepAdding = false) => {
    e?.preventDefault()
    const payload = validateAndBuild()
    if (!payload) return
    if (editing) {
      updateTransaction(id, payload)
      navigate(-1)
      return
    }
    addTransaction(payload)
    if (keepAdding) {
      setAmount('')
      setNote('')
      setError('')
      setSavedToast(`已保存：${selectedCategory?.name || ''} ${formatMoney(payload.amount)}`)
      setTimeout(() => setSavedToast(''), 2400)
    } else {
      navigate(-1)
    }
  }

  const todayStr = TODAY()
  const yesterdayStr = getYesterday()

  return (
    <div className="space-y-4">
      {/* 顶部返回与标题栏 */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="w-9 h-9 rounded-xl border border-stone-200/80 dark:border-slate-700 bg-white dark:bg-slate-800 flex items-center justify-center text-stone-600 dark:text-slate-300 hover:bg-stone-50 dark:hover:bg-slate-700/60 transition shrink-0"
            aria-label="返回"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <h2 className="text-lg font-semibold tracking-tight text-stone-900 dark:text-slate-100 leading-tight">
              {editing ? '编辑记录' : '记一笔'}
            </h2>
            <p className="text-xs text-stone-500 dark:text-slate-400">
              支持四则运算（如 <span className="font-mono text-[11px]">32+18*2</span>），点击右侧分类即可快速录入
            </p>
          </div>
        </div>
        <span
          className={clsx(
            'hidden sm:inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium shrink-0',
            isExpense
              ? 'bg-expense-soft text-expense dark:bg-rose-500/15'
              : 'bg-income-soft text-income dark:bg-emerald-500/15'
          )}
        >
          {isExpense ? '支出模式' : '收入模式'}
        </span>
      </div>

      {savedToast && (
        <div className="card !py-2.5 !px-3.5 text-sm font-medium text-brand-700 dark:text-brand-100 bg-brand-50 dark:bg-brand-500/15 border-brand-200/70 dark:border-brand-500/30 flex items-center gap-2">
          <Check className="w-4 h-4 shrink-0" />
          <span>{savedToast}</span>
        </div>
      )}

      {/* 桌面端双栏工作台 / 移动端纵向流 */}
      <form onSubmit={(e) => handleSave(e, false)} className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* 左栏：类型、大号金额、日期月份、备注、操作按钮 */}
        <div className="lg:col-span-5 space-y-4">
          <Card className="!p-5 space-y-5">
            {/* 支出 / 收入切换 */}
            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-stone-100 dark:bg-slate-800/80">
              {TYPE_OPTIONS.map((o) => (
                <button
                  type="button"
                  key={o.value}
                  onClick={() => pickType(o.value)}
                  className={clsx(
                    'h-10 rounded-lg text-sm font-semibold transition',
                    type === o.value ? o.active : o.inactive
                  )}
                >
                  {o.label}
                </button>
              ))}
            </div>

            {/* 金额输入区 */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="text-xs font-medium text-stone-500 dark:text-slate-400">
                  金额（CNY）
                </label>
                {selectedCategory && (
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-stone-700 dark:text-slate-200 bg-stone-100 dark:bg-slate-800 px-2 py-0.5 rounded-full">
                    <span
                      className="w-4 h-4 rounded-full inline-flex items-center justify-center"
                      style={{ backgroundColor: `${selectedCategory.color}25`, color: selectedCategory.color }}
                    >
                      <CategoryIcon name={selectedCategory.icon} className="w-2.5 h-2.5" />
                    </span>
                    {selectedCategory.name}
                  </span>
                )}
              </div>
              <div className="relative">
                <span
                  className={clsx(
                    'absolute left-4 top-1/2 -translate-y-1/2 text-3xl font-semibold select-none pointer-events-none',
                    isExpense ? 'text-expense/70' : 'text-income/70'
                  )}
                >
                  ¥
                </span>
                <input
                  inputMode="decimal"
                  autoFocus={!editing}
                  value={amount}
                  onChange={(e) => { setAmount(e.target.value); setError('') }}
                  placeholder="0.00"
                  className={clsx(
                    'w-full pl-12 pr-4 py-4 text-3xl sm:text-4xl font-semibold tracking-tight tabular-nums rounded-2xl border bg-stone-50/70 dark:bg-slate-900/50 focus:bg-white dark:focus:bg-slate-800 focus:outline-none focus:ring-2 transition',
                    isExpense
                      ? 'border-stone-200 dark:border-slate-700 focus:border-expense focus:ring-rose-500/20'
                      : 'border-stone-200 dark:border-slate-700 focus:border-income focus:ring-emerald-500/20'
                  )}
                />
              </div>
              {showPreview && (
                <div className={clsx('mt-2 text-xs tabular-nums px-1', exprResult.ok ? 'text-stone-500 dark:text-slate-400' : 'text-expense')}>
                  {exprResult.ok ? (
                    <>计算结果：<span className="font-semibold text-stone-800 dark:text-slate-100">{formatMoney(exprResult.value)}</span></>
                  ) : (
                    exprResult.error || '表达式无效'
                  )}
                </div>
              )}
            </div>

            {/* 日期与归属月份（并排） */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-medium text-stone-500 dark:text-slate-400">日期（选填）</label>
                  <div className="flex items-center gap-1.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => handleDateChange(todayStr)}
                      className={clsx(
                        'px-1.5 py-0.5 rounded transition',
                        date === todayStr
                          ? 'bg-brand-50 text-brand-700 dark:bg-brand-500/20 dark:text-brand-100 font-medium'
                          : 'text-stone-400 hover:text-stone-700 dark:hover:text-slate-200'
                      )}
                    >
                      今天
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDateChange(yesterdayStr)}
                      className={clsx(
                        'px-1.5 py-0.5 rounded transition',
                        date === yesterdayStr
                          ? 'bg-brand-50 text-brand-700 dark:bg-brand-500/20 dark:text-brand-100 font-medium'
                          : 'text-stone-400 hover:text-stone-700 dark:hover:text-slate-200'
                      )}
                    >
                      昨天
                    </button>
                  </div>
                </div>
                <Input
                  type="date"
                  value={date}
                  onChange={(e) => handleDateChange(e.target.value)}
                  className="!h-10"
                />
              </div>

              <div className="relative">
                <label className="text-xs font-medium text-stone-500 dark:text-slate-400 mb-1.5 block">
                  归属月份
                </label>
                <button
                  type="button"
                  onClick={() => setShowMonthPicker((s) => !s)}
                  className="input-base !h-10 flex items-center justify-between"
                >
                  <span className="inline-flex items-center gap-1.5 text-sm">
                    <Calendar className="w-3.5 h-3.5 text-stone-400" />
                    {MONTH_LABEL(month)}
                  </span>
                  <ChevronDown className="w-4 h-4 text-stone-400" />
                </button>
                {showMonthPicker && (
                  <>
                    <div className="fixed inset-0 z-10" onClick={() => setShowMonthPicker(false)} />
                    <div className="absolute right-0 z-20 mt-1.5 w-64 card !p-3 shadow-lg">
                      <div className="flex items-center justify-between mb-2.5">
                        <Button size="sm" variant="ghost" className="!h-7 !w-7 !p-0" onClick={() => setPickerYear(pickerYear - 1)}>
                          <ChevronLeft className="w-4 h-4" />
                        </Button>
                        <span className="text-sm font-semibold tabular-nums">{pickerYear} 年</span>
                        <Button size="sm" variant="ghost" className="!h-7 !w-7 !p-0" onClick={() => setPickerYear(pickerYear + 1)}>
                          <ChevronRight className="w-4 h-4" />
                        </Button>
                      </div>
                      <div className="grid grid-cols-3 gap-1.5">
                        {Array.from({ length: 12 }, (_, i) => {
                          const m = i + 1
                          const ym = `${pickerYear}-${String(m).padStart(2, '0')}`
                          const selected = ym === month
                          return (
                            <button
                              key={ym}
                              type="button"
                              onClick={() => handleMonthPick(ym)}
                              className={clsx(
                                'h-8 rounded-lg text-xs font-medium transition',
                                selected
                                  ? 'bg-brand-600 text-white'
                                  : 'bg-stone-100 dark:bg-slate-700/70 hover:bg-stone-200 dark:hover:bg-slate-700'
                              )}
                            >
                              {m} 月
                            </button>
                          )
                        })}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleMonthPick(CURRENT_MONTH())}
                        className="mt-2.5 w-full text-xs font-medium text-brand-600 dark:text-brand-300 hover:underline"
                      >
                        回到本月
                      </button>
                    </div>
                  </>
                )}
              </div>
            </div>

            {/* 备注 */}
            <div>
              <label className="text-xs font-medium text-stone-500 dark:text-slate-400 mb-1.5 block">备注（选填）</label>
              <Input
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="例如：午饭、地铁卡充值、超市采购…"
                maxLength={100}
              />
            </div>

            {error && (
              <div className="rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200/70 dark:border-rose-500/30 px-3 py-2 text-xs font-medium text-expense">
                {error}
              </div>
            )}

            {/* 桌面端操作按钮 */}
            <div className="hidden lg:flex flex-col gap-2 pt-1">
              <div className="flex gap-2">
                <Button type="submit" variant={isExpense ? 'primary' : 'income'} className="flex-1 !h-11 text-sm font-semibold">
                  {editing ? '保存修改' : '保存记录'}
                </Button>
                {!editing && (
                  <Button
                    type="button"
                    variant="secondary"
                    className="!h-11 text-sm whitespace-nowrap"
                    leftIcon={<Plus className="w-4 h-4" />}
                    onClick={(e) => handleSave(e, true)}
                  >
                    保存并再记
                  </Button>
                )}
              </div>
              <Button type="button" variant="ghost" className="!h-9 text-xs text-stone-500" onClick={() => navigate(-1)}>
                取消并返回
              </Button>
            </div>
          </Card>

          {/* 常用 / 近期模板（桌面端左栏下方） */}
          {!editing && recentTemplates.length > 0 && (
            <Card className="!p-4 hidden lg:block">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-stone-600 dark:text-slate-300 mb-2.5">
                <Clock className="w-3.5 h-3.5 text-brand-600 dark:text-brand-300" />
                快速复用近期{isExpense ? '支出' : '收入'}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {recentTemplates.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setCategoryId(t.categoryId)
                      if (t.note) setNote(t.note)
                      setError('')
                    }}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs border border-stone-200/80 dark:border-slate-700 bg-stone-50/70 dark:bg-slate-800/50 hover:border-brand-500/50 hover:bg-brand-50/50 dark:hover:bg-brand-500/10 transition"
                  >
                    <span
                      className="w-4 h-4 rounded-full inline-flex items-center justify-center shrink-0"
                      style={{ backgroundColor: `${t.category.color}22`, color: t.category.color }}
                    >
                      <CategoryIcon name={t.category.icon} className="w-2.5 h-2.5" />
                    </span>
                    <span className="font-medium text-stone-700 dark:text-slate-200">{t.category.name}</span>
                    {t.note && <span className="text-stone-400 truncate max-w-[90px]">· {t.note}</span>}
                  </button>
                ))}
              </div>
            </Card>
          )}
        </div>

        {/* 右栏：可视化分类网格（直接平铺，一点即选） */}
        <div className="lg:col-span-7 space-y-4">
          <Card className="!p-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 mb-4">
              <div>
                <h3 className="text-sm font-semibold text-stone-800 dark:text-slate-100">
                  选择{isExpense ? '支出' : '收入'}分类
                </h3>
                <p className="text-xs text-stone-400 mt-0.5">
                  共 {categories.length} 个分类{selectedCategory ? ` · 已选「${selectedCategory.name}」` : ' · 点击卡片选择'}
                </p>
              </div>
              <div className="relative sm:w-52">
                <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-stone-400 pointer-events-none" />
                <input
                  value={keyword}
                  onChange={(e) => setKeyword(e.target.value)}
                  placeholder="筛选分类…"
                  className="w-full h-9 pl-8 pr-3 text-xs rounded-xl border border-stone-200/80 dark:border-slate-700 bg-stone-50/70 dark:bg-slate-800/60 focus:bg-white dark:focus:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-brand-500/25 focus:border-brand-500"
                />
              </div>
            </div>

            {filteredCategories.length === 0 ? (
              <div className="py-10 text-center text-xs text-stone-400">
                没有匹配的分类
              </div>
            ) : (
              <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-4 xl:grid-cols-5 gap-2.5">
                {filteredCategories.map((c) => {
                  const active = c.id === categoryId
                  return (
                    <button
                      type="button"
                      key={c.id}
                      onClick={() => { setCategoryId(c.id); setError('') }}
                      className={clsx(
                        'relative flex flex-col items-center justify-center gap-2 p-3 rounded-2xl border transition text-center group',
                        active
                          ? isExpense
                            ? 'border-expense bg-rose-50/80 dark:bg-rose-500/15 shadow-soft ring-1 ring-expense/30'
                            : 'border-income bg-emerald-50/80 dark:bg-emerald-500/15 shadow-soft ring-1 ring-income/30'
                          : 'border-stone-200/70 dark:border-slate-700/80 bg-white dark:bg-slate-800/40 hover:border-stone-300 dark:hover:border-slate-600 hover:bg-stone-50/80 dark:hover:bg-slate-800/80'
                      )}
                    >
                      {active && (
                        <span
                          className={clsx(
                            'absolute top-1.5 right-1.5 w-4 h-4 rounded-full flex items-center justify-center text-white',
                            isExpense ? 'bg-expense' : 'bg-income'
                          )}
                        >
                          <Check className="w-2.5 h-2.5" />
                        </span>
                      )}
                      <span
                        className="w-10 h-10 rounded-xl flex items-center justify-center transition group-hover:scale-105"
                        style={{ backgroundColor: `${c.color}20`, color: c.color }}
                      >
                        <CategoryIcon name={c.icon} className="w-5 h-5" />
                      </span>
                      <span
                        className={clsx(
                          'text-xs font-medium truncate w-full',
                          active
                            ? isExpense ? 'text-expense' : 'text-income'
                            : 'text-stone-700 dark:text-slate-200'
                        )}
                      >
                        {c.name}
                      </span>
                    </button>
                  )
                })}
              </div>
            )}
          </Card>

          {/* 移动端快速复用模板 */}
          {!editing && recentTemplates.length > 0 && (
            <Card className="!p-4 lg:hidden">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-stone-600 dark:text-slate-300 mb-2">
                <Sparkles className="w-3.5 h-3.5 text-brand-600 dark:text-brand-300" />
                快速复用
              </div>
              <div className="flex flex-wrap gap-1.5">
                {recentTemplates.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setCategoryId(t.categoryId)
                      if (t.note) setNote(t.note)
                      setError('')
                    }}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs border border-stone-200/80 dark:border-slate-700 bg-stone-50/70 dark:bg-slate-800/50"
                  >
                    <span
                      className="w-4 h-4 rounded-full inline-flex items-center justify-center shrink-0"
                      style={{ backgroundColor: `${t.category.color}22`, color: t.category.color }}
                    >
                      <CategoryIcon name={t.category.icon} className="w-2.5 h-2.5" />
                    </span>
                    <span className="font-medium text-stone-700 dark:text-slate-200">{t.category.name}</span>
                  </button>
                ))}
              </div>
            </Card>
          )}
        </div>

        {/* 移动端操作按钮栏 */}
        <div className="lg:hidden flex gap-2.5 pt-1 pb-2">
          <Button type="button" variant="secondary" className="!h-11 px-4" onClick={() => navigate(-1)}>
            取消
          </Button>
          {!editing && (
            <Button
              type="button"
              variant="secondary"
              className="!h-11 px-3 text-xs whitespace-nowrap"
              onClick={(e) => handleSave(e, true)}
            >
              保存并再记
            </Button>
          )}
          <Button type="submit" variant={isExpense ? 'primary' : 'income'} className="flex-1 !h-11 font-semibold">
            {editing ? '保存修改' : '保存'}
          </Button>
        </div>
      </form>
    </div>
  )
}

export default AddRecord
