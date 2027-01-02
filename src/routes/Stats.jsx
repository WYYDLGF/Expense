import { useState, useMemo } from 'react'
import { ChevronLeft, ChevronRight, Inbox, TrendingUp, TrendingDown, PiggyBank, Calendar } from 'lucide-react'
import dayjs, {
  CURRENT_MONTH, MONTH_LABEL,
} from '@/lib/date'
import { Card, CardHeader } from '@/components/ui/Card'
import { MonthSwitcher } from '@/components/transaction/MonthSwitcher'
import Button from '@/components/ui/Button'
import Empty from '@/components/ui/Empty'
import { CategoryPieChart } from '@/components/charts/CategoryPieChart'
import { CategoryBarChart } from '@/components/charts/CategoryBarChart'
import { YearTrendChart } from '@/components/charts/YearTrendChart'
import {
  useMonthlyStats, useCategoryTotals, useAllTimeStats, useYearlyStats,
} from '@/hooks/useMonthlyStats'
import { PoolChangeCard } from '@/components/stats/PoolChangeCard'
import ErrorBoundary from '@/components/ui/ErrorBoundary'
import { formatMoney } from '@/lib/format'
import useCurrencyStore from '@/store/useCurrencyStore'
import useTransactionStore from '@/store/useTransactionStore'
import usePrivacyStore, { maskAmount } from '@/store/usePrivacyStore'
import { currencyByCode, currencyRateToCny, formatCurrencyInteger } from '@/lib/currencies'

const RANGE_OPTIONS = [
  { value: 'month', label: '月度' },
  { value: 'year',  label: '年度' },
  { value: 'all',   label: '全部' },
]

const EXPENSE_CHART_COLORS = ['#c96a5d', '#d17a62', '#d09446', '#c28c6e', '#a97b6d', '#b89f8d', '#8c7a6b', '#9e8f82', '#c4a892', '#b07b6e']
const INCOME_CHART_COLORS = ['#5d9b67', '#4b8554', '#74ad7d', '#5c9489', '#8ab890', '#6d8f72', '#4a7c73', '#96c29a', '#7c9f8b', '#527d58']

export const Stats = () => {
  const [range, setRange] = useState('month')
  const [ym, setYm] = useState(CURRENT_MONTH())
  const [year, setYear] = useState(String(dayjs().year()))

  const rangeLabel = RANGE_OPTIONS.find((o) => o.value === range)?.label || '月度'
  const subLabel = range === 'month' ? MONTH_LABEL(ym) : range === 'year' ? `${year} 年` : '所有历史'

  return (
    <div className="space-y-4">
      {/* 顶部维度切换工作条 */}
      <Card className="!p-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="flex items-center justify-between lg:justify-start gap-3">
            <div>
              <h2 className="text-base font-semibold tracking-tight text-stone-900 dark:text-slate-100">
                收支统计 · {rangeLabel}
              </h2>
              <p className="text-xs text-stone-500 dark:text-slate-400 mt-0.5 flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5" />
                {subLabel}
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
            <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-stone-100 dark:bg-slate-800/80 sm:w-52 shrink-0">
              {RANGE_OPTIONS.map((o) => (
                <button
                  key={o.value}
                  onClick={() => setRange(o.value)}
                  className={`h-8 rounded-lg text-xs font-medium transition ${
                    range === o.value
                      ? 'bg-white dark:bg-slate-700 text-brand-700 dark:text-brand-100 shadow-soft'
                      : 'text-stone-500 dark:text-slate-400 hover:text-stone-700 dark:hover:text-slate-200'
                  }`}
                >
                  {o.label}
                </button>
              ))}
            </div>

            <div className="sm:w-56 shrink-0">
              {range === 'month' && <MonthSwitcher value={ym} onChange={setYm} allowFuture={false} />}
              {range === 'year'  && <YearSwitcher value={year} onChange={setYear} />}
              {range === 'all'   && (
                <div className="h-[46px] rounded-xl bg-stone-50 dark:bg-slate-800/60 border border-stone-200/70 dark:border-slate-700/70 flex items-center justify-center text-xs text-stone-500 dark:text-slate-400">
                  显示所有历史记录
                </div>
              )}
            </div>
          </div>
        </div>
      </Card>

      {range === 'month' && <MonthView ym={ym} />}
      {range === 'year'  && <YearView year={year} />}
      {range === 'all'   && <AllView />}

      {/* 资产池变化统计（卡片内可独立选择 月度/年度/全部） */}
      <ErrorBoundary>
        <PoolChangeCard />
      </ErrorBoundary>
    </div>
  )
}

/* ==================== 月度视图 ==================== */
const MonthView = ({ ym }) => {
  const hidden = usePrivacyStore((s) => s.hidden)
  const { income, expense, balance, incomeByCurrency, expenseByCurrency } = useMonthlyStats(ym)
  const expenseCats = useCategoryTotals(ym, 'expense')
  const incomeCats = useCategoryTotals(ym, 'income')

  const expPie = expenseCats.map((c, idx) => ({
    name: c.category.name,
    value: Number(c.amount.toFixed(2)),
    color: EXPENSE_CHART_COLORS[idx % EXPENSE_CHART_COLORS.length],
    share: expense > 0 ? ((c.amount / expense) * 100).toFixed(1) : 0,
  }))
  const incPie = incomeCats.map((c, idx) => ({
    name: c.category.name,
    value: Number(c.amount.toFixed(2)),
    color: INCOME_CHART_COLORS[idx % INCOME_CHART_COLORS.length],
    share: income > 0 ? ((c.amount / income) * 100).toFixed(1) : 0,
  }))

  return (
    <>
      <SummaryCards income={income} expense={expense} balance={balance} hidden={hidden} />
      <CurrencyTotals income={incomeByCurrency} expense={expenseByCurrency} hidden={hidden} />
      {(expense > 0 || income > 0) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {expense > 0 && (
            <Card className="h-full">
              <CardHeader
                title="支出分类占比"
                action={<span className="text-xs text-stone-500 tabular-nums">共 {maskAmount(formatMoney(expense), hidden)}</span>}
              />
              <CategoryPieChart data={expPie} />
              <div className="mt-3 border-t border-stone-100 dark:border-slate-800 pt-3">
                <CategoryBarChart data={expPie} total={expense} />
              </div>
            </Card>
          )}
          {income > 0 && (
            <Card className="h-full">
              <CardHeader
                title="收入分类占比"
                action={<span className="text-xs text-stone-500 tabular-nums">共 {maskAmount(formatMoney(income), hidden)}</span>}
              />
              <CategoryPieChart data={incPie} />
              <div className="mt-3 border-t border-stone-100 dark:border-slate-800 pt-3">
                <CategoryBarChart data={incPie} total={income} />
              </div>
            </Card>
          )}
        </div>
      )}
      {expense === 0 && income === 0 && (
        <Empty
          icon={<Inbox className="w-12 h-12" />}
          title={MONTH_LABEL(ym) + ' 暂无数据'}
          description="添加记录后会显示统计图表"
        />
      )}
    </>
  )
}

/* ==================== 年度视图 ==================== */
const YearView = ({ year }) => {
  const hidden = usePrivacyStore((s) => s.hidden)
  const { monthly, totalIncome, totalExpense, totalBalance, savingsRate, expenseCategories, incomeCategories, incomeByCurrency, expenseByCurrency } = useYearlyStats(year)
  const monthlyChartData = monthly.map((m) => ({
    label: m.label,
    income: m.income,
    expense: m.expense,
    balance: m.balance,
  }))

  const expPie = expenseCategories.map((c, idx) => ({
    name: c.category.name,
    value: Number(c.amount.toFixed(2)),
    color: EXPENSE_CHART_COLORS[idx % EXPENSE_CHART_COLORS.length],
    share: totalExpense > 0 ? ((c.amount / totalExpense) * 100).toFixed(1) : 0,
  }))
  const incPie = incomeCategories.map((c, idx) => ({
    name: c.category.name,
    value: Number(c.amount.toFixed(2)),
    color: INCOME_CHART_COLORS[idx % INCOME_CHART_COLORS.length],
    share: totalIncome > 0 ? ((c.amount / totalIncome) * 100).toFixed(1) : 0,
  }))

  return (
    <>
      <SummaryCards
        income={totalIncome}
        expense={totalExpense}
        balance={totalBalance}
        hidden={hidden}
        extra={{
          label: '年度储蓄率',
          value: `${savingsRate.toFixed(1)}%`,
          icon: PiggyBank,
          color: savingsRate >= 30 ? 'income' : savingsRate >= 0 ? 'brand' : 'expense',
        }}
      />
      <CurrencyTotals income={incomeByCurrency} expense={expenseByCurrency} hidden={hidden} />
      <Card>
        <CardHeader title={`${year} 年各月份收支趋势`} />
        <YearTrendChart data={monthlyChartData} />
      </Card>
      {(totalExpense > 0 || totalIncome > 0) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {totalExpense > 0 && (
            <Card className="h-full">
              <CardHeader
                title={`${year} 年支出分类占比`}
                action={<span className="text-xs text-stone-500 tabular-nums">共 {maskAmount(formatMoney(totalExpense), hidden)}</span>}
              />
              <CategoryPieChart data={expPie} />
              <div className="mt-3 border-t border-stone-100 dark:border-slate-800 pt-3">
                <CategoryBarChart data={expPie} total={totalExpense} />
              </div>
            </Card>
          )}
          {totalIncome > 0 && (
            <Card className="h-full">
              <CardHeader
                title={`${year} 年收入来源占比`}
                action={<span className="text-xs text-stone-500 tabular-nums">共 {maskAmount(formatMoney(totalIncome), hidden)}</span>}
              />
              <CategoryPieChart data={incPie} />
              <div className="mt-3 border-t border-stone-100 dark:border-slate-800 pt-3">
                <CategoryBarChart data={incPie} total={totalIncome} />
              </div>
            </Card>
          )}
        </div>
      )}
      {totalIncome === 0 && totalExpense === 0 && (
        <Empty
          icon={<Inbox className="w-12 h-12" />}
          title={`${year} 年暂无数据`}
          description="添加记录后会显示统计图表"
        />
      )}
    </>
  )
}

/* ==================== 全部视图 ==================== */
const AllView = () => {
  const hidden = usePrivacyStore((s) => s.hidden)
  const { yearly, totalIncome, totalExpense, totalBalance, expenseCategories, incomeCategories, incomeByCurrency, expenseByCurrency } = useAllTimeStats()
  const chartData = yearly.map((y) => ({
    label: y.label,
    income: y.income,
    expense: y.expense,
    balance: y.balance,
  }))

  const expPie = expenseCategories.map((c, idx) => ({
    name: c.category.name,
    value: Number(c.amount.toFixed(2)),
    color: EXPENSE_CHART_COLORS[idx % EXPENSE_CHART_COLORS.length],
    share: totalExpense > 0 ? ((c.amount / totalExpense) * 100).toFixed(1) : 0,
  }))
  const incPie = incomeCategories.map((c, idx) => ({
    name: c.category.name,
    value: Number(c.amount.toFixed(2)),
    color: INCOME_CHART_COLORS[idx % INCOME_CHART_COLORS.length],
    share: totalIncome > 0 ? ((c.amount / totalIncome) * 100).toFixed(1) : 0,
  }))

  return (
    <>
      <SummaryCards income={totalIncome} expense={totalExpense} balance={totalBalance} hidden={hidden} />
      <CurrencyTotals income={incomeByCurrency} expense={expenseByCurrency} hidden={hidden} />
      {yearly.length > 0 && (
        <Card>
          <CardHeader title="历年收支趋势" />
          <YearTrendChart data={chartData} />
        </Card>
      )}
      {(totalExpense > 0 || totalIncome > 0) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {totalExpense > 0 && (
            <Card className="h-full">
              <CardHeader
                title="累计支出分类占比"
                action={<span className="text-xs text-stone-500 tabular-nums">共 {maskAmount(formatMoney(totalExpense), hidden)}</span>}
              />
              <CategoryPieChart data={expPie} />
              <div className="mt-3 border-t border-stone-100 dark:border-slate-800 pt-3">
                <CategoryBarChart data={expPie} total={totalExpense} />
              </div>
            </Card>
          )}
          {totalIncome > 0 && (
            <Card className="h-full">
              <CardHeader
                title="累计收入来源占比"
                action={<span className="text-xs text-stone-500 tabular-nums">共 {maskAmount(formatMoney(totalIncome), hidden)}</span>}
              />
              <CategoryPieChart data={incPie} />
              <div className="mt-3 border-t border-stone-100 dark:border-slate-800 pt-3">
                <CategoryBarChart data={incPie} total={totalIncome} />
              </div>
            </Card>
          )}
        </div>
      )}
      {totalIncome === 0 && totalExpense === 0 && (
        <Empty
          icon={<Inbox className="w-12 h-12" />}
          title="还没有数据"
          description="添加记录后会显示统计图表"
        />
      )}
    </>
  )
}

/* ==================== 年份切换器 ==================== */
const YearSwitcher = ({ value, onChange }) => {
  const transactions = useTransactionStore((s) => s.transactions)
  const years = useMemo(() => {
    const all = new Set(transactions.map((t) => t.month?.slice(0, 4)).filter(Boolean))
    all.add(String(dayjs().year()))
    return Array.from(all).sort((a, b) => b.localeCompare(a))
  }, [transactions])
  const idx = Math.max(0, years.indexOf(value))
  const canPrev = idx < years.length - 1
  const canNext = idx > 0

  return (
    <div className="flex items-center justify-between gap-2 bg-white dark:bg-slate-800 border border-stone-200/75 dark:border-slate-700/80 rounded-xl shadow-soft px-2.5 py-1.5 h-[46px]">
      <Button size="sm" variant="ghost" onClick={() => canPrev && onChange(years[idx + 1])} disabled={!canPrev} className="!h-7 !w-7 !p-0" aria-label="上一年">
        <ChevronLeft className="w-4 h-4" />
      </Button>
      <div className="flex-1 text-center text-sm font-semibold tabular-nums">{value} 年</div>
      <Button size="sm" variant="ghost" onClick={() => canNext && onChange(years[idx - 1])} disabled={!canNext} className="!h-7 !w-7 !p-0" aria-label="下一年">
        <ChevronRight className="w-4 h-4" />
      </Button>
    </div>
  )
}

/* ==================== 概览卡片 ==================== */
const CurrencyTotals = ({ income = {}, expense = {}, hidden }) => {
  const currencies = useCurrencyStore((s) => s.currencies)
  const cnyCurrency = currencyByCode(currencies, 'CNY') || { code: 'CNY', symbol: '¥' }
  const rows = [...new Set([...Object.keys(income), ...Object.keys(expense)])].sort()
  if (!rows.length || (rows.length === 1 && rows[0] === 'CNY')) return null
  return (
    <Card className="!p-3.5">
      <h3 className="text-xs font-semibold text-stone-700 dark:text-slate-200 mb-2.5">按币种统计</h3>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
        {rows.map((code) => {
          const rate = currencyRateToCny(currencies, code) || 0
          const currency = currencyByCode(currencies, code)
          const incomeAmount = income[code] || 0
          const expenseAmount = expense[code] || 0
          return (
            <div key={code} className="rounded-xl bg-stone-50/90 dark:bg-slate-800/60 border border-stone-200/60 dark:border-slate-700/60 px-3 py-2 flex flex-col gap-1">
              <span className="text-[11px] font-semibold text-stone-500 dark:text-slate-400">{code}</span>
              <div className="flex items-baseline justify-between gap-2 text-xs">
                <span className="text-stone-600 dark:text-slate-300 font-medium">收入</span>
                <span className="tabular-nums font-semibold text-income">
                  {maskAmount(formatCurrencyInteger(incomeAmount, currency), hidden)}
                  <span className="ml-1 text-[10px] font-normal text-stone-500 dark:text-slate-400">
                    ≈ {maskAmount(formatCurrencyInteger(incomeAmount * rate, cnyCurrency), hidden)}
                  </span>
                </span>
              </div>
              <div className="flex items-baseline justify-between gap-2 text-xs">
                <span className="text-stone-600 dark:text-slate-300 font-medium">支出</span>
                <span className="tabular-nums font-semibold text-expense">
                  {maskAmount(formatCurrencyInteger(expenseAmount, currency), hidden)}
                  <span className="ml-1 text-[10px] font-normal text-stone-500 dark:text-slate-400">
                    ≈ {maskAmount(formatCurrencyInteger(expenseAmount * rate, cnyCurrency), hidden)}
                  </span>
                </span>
              </div>
            </div>
          )
        })}
      </div>
    </Card>
  )
}

const SummaryCards = ({ income, expense, balance, extra, hidden }) => (
  <div className={`grid gap-2 sm:gap-3 ${extra ? 'grid-cols-2 lg:grid-cols-4' : 'grid-cols-3'}`}>
    <SummaryCard
      label="总收入"
      value={maskAmount(formatMoney(income), hidden)}
      icon={TrendingUp}
      color="income"
    />
    <SummaryCard
      label="总支出"
      value={maskAmount(formatMoney(expense), hidden)}
      icon={TrendingDown}
      color="expense"
    />
    <SummaryCard
      label="净结余"
      value={maskAmount(formatMoney(balance), hidden)}
      icon={PiggyBank}
      color={balance >= 0 ? 'brand' : 'expense'}
    />
    {extra && (
      <SummaryCard
        label={extra.label}
        value={extra.value}
        icon={extra.icon}
        color={extra.color}
      />
    )}
  </div>
)

const SummaryCard = ({ label, value, icon: Icon, color, className }) => {
  const palette = {
    income:  { bg: 'bg-income-soft dark:bg-emerald-500/15', fg: 'text-income' },
    expense: { bg: 'bg-expense-soft dark:bg-rose-500/15',   fg: 'text-expense' },
    brand:   { bg: 'bg-brand-50 dark:bg-brand-500/15',      fg: 'text-brand-600 dark:text-brand-100' },
  }
  const p = palette[color] || palette.brand
  return (
    <div className={`card !p-2.5 sm:!p-4 flex flex-col justify-between min-w-0 ${className || ''}`}>
      <div className="flex items-center justify-between gap-1 mb-1 sm:mb-2">
        <span className="text-[11px] sm:text-xs font-medium text-stone-500 dark:text-slate-400 truncate">{label}</span>
        <span className={`hidden sm:inline-flex w-7 h-7 rounded-lg items-center justify-center shrink-0 ${p.bg} ${p.fg}`}>
          <Icon className="w-4 h-4" />
        </span>
      </div>
      <div className={`text-[13px] sm:text-xl font-semibold tracking-tight tabular-nums truncate ${color === 'expense' && value.startsWith('-') ? 'text-expense' : 'text-stone-900 dark:text-slate-100'}`}>
        {value}
      </div>
    </div>
  )
}

export default Stats
