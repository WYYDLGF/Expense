import { useState, useMemo, useEffect } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Search, Plus, Inbox } from 'lucide-react'
import { Card } from '@/components/ui/Card'
import Button from '@/components/ui/Button'
import Input from '@/components/ui/Input'
import Empty from '@/components/ui/Empty'
import Select from '@/components/ui/Select'
import ConfirmDialog from '@/components/ui/ConfirmDialog'
import { TransactionList } from '@/components/transaction/TransactionList'
import { ExcelExportDialog } from '@/components/transaction/ExcelExportDialog'
import useTransactionStore from '@/store/useTransactionStore'
import useCategoryStore from '@/store/useCategoryStore'
import useCurrencyStore from '@/store/useCurrencyStore'
import usePrivacyStore, { maskAmount } from '@/store/usePrivacyStore'
import { useTransactions, useAvailableMonths } from '@/hooks/useMonthlyStats'
import { currencyRateToCny } from '@/lib/currencies'
import { formatMoney } from '@/lib/format'
import { MONTH_LABEL } from '@/lib/date'

const SORT_OPTIONS = [
  { value: 'created_desc', label: '按录入时间 ↓' },
  { value: 'created_asc',  label: '按录入时间 ↑' },
  { value: 'amount_desc',  label: '按金额 ↓' },
  { value: 'amount_asc',   label: '按金额 ↑' },
]

export const Records = () => {
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const categories = useCategoryStore((s) => s.categories)
  const currencies = useCurrencyStore((s) => s.currencies)
  const removeTransaction = useTransactionStore((s) => s.removeTransaction)
  const monthList = useAvailableMonths()
  const { hidden } = usePrivacyStore()

  const FILTER_KEY = 'expense-app:records-filters'
  const savedFilters = useMemo(() => {
    try {
      return JSON.parse(sessionStorage.getItem(FILTER_KEY) || '{}') || {}
    } catch {
      return {}
    }
  }, [])
  const hasUrlMonth = params.has('month')
  const hasUrlCat = params.has('categoryId')
  const [type, setType] = useState(() => savedFilters.type || 'all')
  const [categoryId, setCategoryId] = useState(() => (hasUrlCat ? params.get('categoryId') || '' : savedFilters.categoryId || ''))
  const [keyword, setKeyword] = useState(() => savedFilters.keyword || '')
  const [month, setMonth] = useState(() => (hasUrlMonth ? params.get('month') || '' : savedFilters.month || ''))
  const [sort, setSort] = useState(() => savedFilters.sort || 'created_desc')

  useEffect(() => {
    try {
      sessionStorage.setItem(FILTER_KEY, JSON.stringify({ type, categoryId, keyword, month, sort }))
    } catch {
      // ignore storage quota errors
    }
  }, [type, categoryId, keyword, month, sort])

  const hasActiveFilter = type !== 'all' || !!categoryId || !!keyword.trim() || !!month || sort !== 'created_desc'
  const resetFilters = () => {
    setType('all')
    setCategoryId('')
    setKeyword('')
    setMonth('')
    setSort('created_desc')
    const next = new URLSearchParams(params)
    next.delete('month')
    next.delete('categoryId')
    setParams(next, { replace: true })
  }
  const [confirmDel, setConfirmDel] = useState(null)
  const [exportOpen, setExportOpen] = useState(false)

  const filtered = useTransactions({
    type: type === 'all' ? undefined : type,
    categoryId: categoryId || undefined,
    keyword: keyword.trim() || undefined,
    month: month || undefined,
  })

  const sorted = useMemo(() => {
    const arr = [...filtered]
    switch (sort) {
      case 'amount_desc': return arr.sort((a, b) => b.amount - a.amount)
      case 'amount_asc':  return arr.sort((a, b) => a.amount - b.amount)
      case 'created_asc': return arr.sort((a, b) => a.createdAt - b.createdAt)
      default:            return arr.sort((a, b) => b.createdAt - a.createdAt)
    }
  }, [filtered, sort])

  const summary = useMemo(() => {
    let inc = 0
    let exp = 0
    sorted.forEach((t) => {
      const cny = Number(t.amount || 0) * currencyRateToCny(currencies, t.currency || 'CNY')
      if (t.type === 'income') inc += cny
      else if (t.type === 'expense') exp += cny
    })
    return { inc, exp, net: inc - exp }
  }, [sorted, currencies])

  return (
    <div className="space-y-4">
      <Card className="!p-3.5 space-y-2.5">
        <div className="flex items-center gap-2">
          <div className="flex-1 min-w-0">
            <Input
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="搜索月份 / 备注 / 分类"
              leftIcon={<Search className="w-4 h-4" />}
            />
          </div>
          <Button size="sm" className="shrink-0 whitespace-nowrap !h-10 px-6 sm:px-8 min-w-[116px] justify-center" leftIcon={<Plus className="w-4 h-4" />} onClick={() => navigate('/add')}>
            记一笔
          </Button>
        </div>
        <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.45fr)] lg:grid-cols-12 gap-1.5 sm:gap-2 items-center">
          <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-stone-100 dark:bg-slate-800 col-span-3 lg:col-span-3">
            {['all', 'expense', 'income'].map((t) => (
              <button
                key={t}
                onClick={() => {
                  setType(t)
                  setCategoryId('')
                  if (params.has('categoryId')) {
                    const next = new URLSearchParams(params)
                    next.delete('categoryId')
                    setParams(next, { replace: true })
                  }
                }}
                className={`h-7 rounded-lg text-xs font-medium transition ${
                  type === t ? 'bg-white dark:bg-slate-700 shadow-sm text-brand-700 dark:text-brand-100' : 'text-slate-500'
                }`}
              >
                {t === 'all' ? '全部' : t === 'expense' ? '支出' : '收入'}
              </button>
            ))}
          </div>
          <div className="lg:col-span-3">
            <Select
              value={month}
              onChange={setMonth}
              placeholder="全部月份"
              options={[{ value: '', label: '全部月份' }, ...monthList.map((m) => ({ value: m, label: MONTH_LABEL(m) }))]}
              className="!h-9 !text-xs"
            />
          </div>
          <div className="lg:col-span-3">
            <Select
              value={categoryId}
              onChange={(value) => {
                setCategoryId(value)
                const next = new URLSearchParams(params)
                if (value) next.set('categoryId', value)
                else next.delete('categoryId')
                setParams(next, { replace: true })
              }}
              placeholder="全部分类"
              options={[
                { value: '', label: '全部分类' },
                ...categories
                  .filter((c) => type === 'all' || c.type === type)
                  .map((c) => ({ value: c.id, label: c.name })),
              ]}
              className="!h-9 !text-xs"
            />
          </div>
          <div className="flex items-center gap-1 col-span-1 lg:col-span-3 min-w-0">
            <div className="flex-1 min-w-0">
              <Select
                value={sort}
                onChange={setSort}
                placeholder="排序方式"
                options={SORT_OPTIONS}
                className="!h-9 !text-xs"
              />
            </div>
            {hasActiveFilter && (
              <Button size="sm" variant="ghost" className="!h-9 shrink-0 text-xs text-slate-500 whitespace-nowrap" onClick={resetFilters}>
                清空
              </Button>
            )}
          </div>
        </div>
      </Card>

      {/* 当前筛选结果汇总条 */}
      {sorted.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <div className="rounded-xl border border-stone-200/70 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2">
            <div className="text-[11px] text-slate-400">当前筛选</div>
            <div className="text-sm font-semibold tabular-nums">{sorted.length} 笔</div>
          </div>
          <div className="rounded-xl border border-stone-200/70 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2">
            <div className="text-[11px] text-slate-400">收入合计</div>
            <div className="text-sm font-semibold tabular-nums text-income">
              {maskAmount(formatMoney(summary.inc), hidden)}
            </div>
          </div>
          <div className="rounded-xl border border-stone-200/70 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2">
            <div className="text-[11px] text-slate-400">支出合计</div>
            <div className="text-sm font-semibold tabular-nums text-expense">
              {maskAmount(formatMoney(summary.exp), hidden)}
            </div>
          </div>
          <div className="rounded-xl border border-stone-200/70 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2">
            <div className="text-[11px] text-slate-400">净额</div>
            <div className={`text-sm font-semibold tabular-nums ${summary.net >= 0 ? 'text-brand-700 dark:text-brand-100' : 'text-expense'}`}>
              {maskAmount(formatMoney(summary.net), hidden)}
            </div>
          </div>
        </div>
      )}

      {sorted.length === 0 ? (
        <Empty
          icon={<Inbox className="w-12 h-12" />}
          title="没有找到记录"
          description="尝试调整筛选条件，或点击上方「记一笔」添加新记录"
        />
      ) : (
        <TransactionList
          transactions={sorted}
          categories={categories}
          onEdit={(tx) => navigate(`/add/${tx.id}${window.location.search}`)}
          onDelete={(tx) => setConfirmDel(tx)}
          grouped={month ? 'none' : 'month'}
        />
      )}

      <ConfirmDialog
        open={!!confirmDel}
        onClose={() => setConfirmDel(null)}
        onConfirm={() => {
          removeTransaction(confirmDel.id)
          setConfirmDel(null)
        }}
        title="删除记录"
        message="确定删除该记录？此操作无法撤销。"
      />

      <ExcelExportDialog open={exportOpen} onClose={() => setExportOpen(false)} />
    </div>
  )
}

export default Records
