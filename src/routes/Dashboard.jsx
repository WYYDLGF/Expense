import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Wallet,
  ChevronRight,
  TrendingUp,
  TrendingDown,
  PiggyBank,
  Eye,
  EyeOff,
  Target,
  ArrowUpRight,
  ArrowDownRight,
} from 'lucide-react'
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts'
import { Card, CardHeader } from '@/components/ui/Card'
import { MonthSwitcher } from '@/components/transaction/MonthSwitcher'
import { useMonthlyStats } from '@/hooks/useMonthlyStats'
import { CURRENT_MONTH, MONTH_LABEL } from '@/lib/date'
import { formatMoney } from '@/lib/format'
import useAssetStore from '@/store/useAssetStore'
import useSnapshotStore from '@/store/useSnapshotStore'
import useAssetChangeStore from '@/store/useAssetChangeStore'
import useCurrencyStore from '@/store/useCurrencyStore'
import useCategoryStore from '@/store/useCategoryStore'
import usePoolStore from '@/store/usePoolStore'
import useAllocationStore from '@/store/useAllocationStore'
import useBudgetStore from '@/store/useBudgetStore'
import useTransactionStore from '@/store/useTransactionStore'
import usePrivacyStore, { maskAmount } from '@/store/usePrivacyStore'
import { currencyTotals, totalsByOwnerInCny } from '@/lib/assets'
import { poolSummaries } from '@/lib/pools'
import { currencyByCode, formatCurrencyInteger, formatCurrencyValue, currencyRateToCny } from '@/lib/currencies'
import { poolColorOf } from '@/components/assets/icons'

const TAX_CATEGORY_NAMES = new Set(['税务', '缴税', '税费', '个人所得税', '薪俸税'])

const CURRENCY_TINTS = {
  CNY: { bg: 'bg-brand-50 dark:bg-brand-500/15', fg: 'text-brand-700 dark:text-brand-100', bar: 'bg-brand-600' },
  HKD: { bg: 'bg-teal-50 dark:bg-teal-500/15', fg: 'text-teal-700 dark:text-teal-300', bar: 'bg-teal-500' },
  USD: { bg: 'bg-emerald-50 dark:bg-emerald-500/15', fg: 'text-emerald-700 dark:text-emerald-300', bar: 'bg-emerald-500' },
  EUR: { bg: 'bg-indigo-50 dark:bg-indigo-500/15', fg: 'text-indigo-700 dark:text-indigo-300', bar: 'bg-indigo-500' },
  JPY: { bg: 'bg-amber-50 dark:bg-amber-500/15', fg: 'text-amber-700 dark:text-amber-300', bar: 'bg-amber-500' },
  THB: { bg: 'bg-rose-50 dark:bg-rose-500/15', fg: 'text-rose-700 dark:text-rose-300', bar: 'bg-rose-500' },
  AUD: { bg: 'bg-sky-50 dark:bg-sky-500/15', fg: 'text-sky-700 dark:text-sky-300', bar: 'bg-sky-500' },
}
const DEFAULT_CURRENCY_TINT = { bg: 'bg-stone-100 dark:bg-slate-700/40', fg: 'text-slate-600 dark:text-slate-300', bar: 'bg-slate-400' }

const KpiTile = ({ label, value, icon: Icon, tone, hidden }) => {
  const palette = {
    income:  { bg: 'bg-income-soft dark:bg-emerald-500/15', fg: 'text-income' },
    expense: { bg: 'bg-expense-soft dark:bg-rose-500/15',   fg: 'text-expense' },
    brand:   { bg: 'bg-brand-50 dark:bg-brand-500/15',      fg: 'text-brand-600 dark:text-brand-100' },
  }
  const p = palette[tone] || palette.brand
  return (
    <div className="rounded-xl border border-stone-200/70 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5 sm:p-3.5 min-w-0">
      <div className="flex items-center justify-between gap-1 mb-1 sm:mb-1.5">
        <span className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 truncate">{label}</span>
        <span className={`hidden sm:inline-flex w-6 h-6 rounded-lg items-center justify-center shrink-0 ${p.bg} ${p.fg}`}>
          <Icon className="w-3.5 h-3.5" />
        </span>
      </div>
      <div className="text-[13px] sm:text-lg font-bold tabular-nums tracking-tight text-slate-900 dark:text-white truncate">
        {maskAmount(value, hidden)}
      </div>
    </div>
  )
}

export const Dashboard = () => {
  const navigate = useNavigate()
  const [ym, setYm] = useState(CURRENT_MONTH())
  const { income, expense, balance } = useMonthlyStats(ym)
  const { hidden, toggle } = usePrivacyStore()

  const year = new Date().getFullYear()
  const annualBudget = useBudgetStore((s) => s.annualBudgets[String(year)]?.total || 0)
  const transactions = useTransactionStore((s) => s.transactions)
  const categories = useCategoryStore((s) => s.categories)
  const currencies = useCurrencyStore((s) => s.currencies)
  const assets = useAssetStore((s) => s.assets)
  const snapshots = useSnapshotStore((s) => s.snapshots)
  const assetChanges = useAssetChangeStore((s) => s.records)
  const pools = usePoolStore((s) => s.pools)
  const allocations = useAllocationStore((s) => s.allocations)

  const cnyDef = currencyByCode(currencies, 'CNY') || { code: 'CNY', symbol: '¥', decimals: 2 }

  const taxCategoryIds = useMemo(
    () => new Set(categories.filter((c) => c.type === 'expense' && (c.id === 'cat_tax' || TAX_CATEGORY_NAMES.has(c.name))).map((c) => c.id)),
    [categories]
  )
  const annualActual = useMemo(
    () =>
      transactions
        .filter((t) => t.type === 'expense' && !taxCategoryIds.has(t.categoryId) && String(t.date || t.month || '').slice(0, 4) === String(year))
        .reduce((sum, t) => sum + Number(t.amount || 0) * currencyRateToCny(currencies, t.currency || 'CNY'), 0),
    [transactions, taxCategoryIds, currencies, year]
  )
  const annualRatio = annualBudget > 0 ? (annualActual / annualBudget) * 100 : 0

  const ownerTotalsCny = useMemo(
    () => totalsByOwnerInCny(assets, snapshots, assetChanges, currencies),
    [assets, snapshots, assetChanges, currencies]
  )

  const sortedCurrencyList = useMemo(() => {
    const list = currencyTotals(assets, snapshots, assetChanges)
    const mapped = list
      .map(({ code, total }) => ({
        code,
        total,
        cnyValue: total * currencyRateToCny(currencies, code),
      }))
      .sort((a, b) => b.cnyValue - a.cnyValue)
    const sum = mapped.reduce((s, x) => s + Math.max(0, x.cnyValue), 0) || 1
    return mapped.map((x) => ({ ...x, share: (Math.max(0, x.cnyValue) / sum) * 100 }))
  }, [assets, snapshots, assetChanges, currencies])

  const poolList = useMemo(
    () => poolSummaries(pools, allocations, assets, snapshots, assetChanges, currencies).filter((s) => !s.pool.archived),
    [pools, allocations, assets, snapshots, assetChanges, currencies]
  )

  // 近 6 个月收支趋势
  const trendData = useMemo(() => {
    const byMonth = new Map()
    transactions.forEach((t) => {
      if (taxCategoryIds.has(t.categoryId)) return
      const m = String(t.month || t.date || '').slice(0, 7)
      if (!m || m.length !== 7) return
      const prev = byMonth.get(m) || { month: m, label: m.slice(5) + '月', income: 0, expense: 0 }
      const cny = Number(t.amount || 0) * currencyRateToCny(currencies, t.currency || 'CNY')
      if (t.type === 'income') prev.income += cny
      else if (t.type === 'expense') prev.expense += cny
      byMonth.set(m, prev)
    })
    return [...byMonth.values()]
      .sort((a, b) => a.month.localeCompare(b.month))
      .slice(-6)
      .map((x) => ({ ...x, income: Math.round(x.income), expense: Math.round(x.expense) }))
  }, [transactions, currencies, taxCategoryIds])

  // 最近 6 笔收支
  const recentTxs = useMemo(
    () =>
      [...transactions]
        .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
        .slice(0, 6),
    [transactions]
  )

  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories])
  const savingsRate = income > 0 ? ((balance / income) * 100).toFixed(1) : null
  const rllShare = ownerTotalsCny.family > 0 ? Math.max(0, Math.min(100, (ownerTotalsCny.rll / ownerTotalsCny.family) * 100)) : 50
  const wyyShare = ownerTotalsCny.family > 0 ? Math.max(0, 100 - rllShare) : 50

  return (
    <div className="space-y-4 lg:space-y-6">
      {/* 顶层 Bento：左侧精简总资产卡（5列），右侧更宽的现金流趋势图（7列） */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 lg:gap-5">
        <div className="xl:col-span-5 hero-card p-4 sm:p-5 relative overflow-hidden flex flex-col justify-between">
          <div className="absolute -right-10 -top-10 w-36 h-36 rounded-full bg-white/5 blur-2xl pointer-events-none" />
          <div className="absolute -left-12 -bottom-12 w-32 h-32 rounded-full bg-white/5 blur-2xl pointer-events-none" />

          <div className="relative space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="inline-flex items-center gap-1.5 text-xs text-stone-100/85">
                <Wallet className="w-3.5 h-3.5" />
                家庭总资产
                <button
                  onClick={toggle}
                  className="ml-0.5 p-1 rounded-md hover:bg-white/10 transition"
                  aria-label="切换隐私模式"
                >
                  {hidden ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>
              <button
                onClick={() => navigate('/assets')}
                className="text-[11px] text-stone-50/90 hover:text-white bg-white/10 hover:bg-white/15 px-2.5 py-1 rounded-full inline-flex items-center gap-0.5 transition shrink-0"
              >
                资产明细 <ChevronRight className="w-3 h-3" />
              </button>
            </div>

            <div className="text-xl sm:text-[23px] font-semibold tabular-nums tracking-tight leading-tight">
              {maskAmount(formatCurrencyValue(ownerTotalsCny.family, cnyDef), hidden)}
            </div>

            {/* RLL / WYY 资产占比条：填充主卡中段并提升信息密度 */}
            <div className="pt-1 space-y-1.5">
              <div className="flex items-center justify-between text-[11px] text-stone-100/80 tabular-nums">
                <span>RLL 占比 {rllShare.toFixed(1)}%</span>
                <span>WYY 占比 {wyyShare.toFixed(1)}%</span>
              </div>
              <div className="h-2 rounded-full bg-white/15 overflow-hidden flex">
                <div
                  className="h-full bg-white/85 transition-all duration-500"
                  style={{ width: `${rllShare}%` }}
                />
                <div
                  className="h-full bg-[#c5e2c9] transition-all duration-500"
                  style={{ width: `${wyyShare}%` }}
                />
              </div>
            </div>
          </div>

          <div className="relative grid grid-cols-3 gap-2.5 mt-4 pt-3.5 border-t border-white/15">
            <div className="text-left">
              <div className="text-[11px] text-stone-100/75">RLL 资产</div>
              <div className="text-sm sm:text-[15px] font-semibold tabular-nums mt-0.5">
                {maskAmount(formatCurrencyValue(ownerTotalsCny.rll, cnyDef), hidden)}
              </div>
            </div>
            <div className="text-center">
              <div className="text-[11px] text-stone-100/75">WYY 资产</div>
              <div className="text-sm sm:text-[15px] font-semibold tabular-nums mt-0.5">
                {maskAmount(formatCurrencyValue(ownerTotalsCny.wyy, cnyDef), hidden)}
              </div>
            </div>
            <div className="text-right">
              <div className="text-[11px] text-stone-100/75">当月储蓄率</div>
              <div className="text-sm sm:text-[15px] font-semibold tabular-nums mt-0.5">
                {savingsRate !== null ? `${savingsRate}%` : '—'}
              </div>
            </div>
          </div>
        </div>

        <Card className="xl:col-span-7 flex flex-col justify-between">
          <CardHeader
            title="近 6 个月现金流趋势"
            action={
              <button
                onClick={() => navigate('/stats')}
                className="text-xs font-medium text-brand-600 dark:text-brand-100 hover:underline inline-flex items-center"
              >
                查看分析 <ChevronRight className="w-3.5 h-3.5" />
              </button>
            }
          />
          {trendData.length === 0 ? (
            <div className="h-40 grid place-items-center text-xs text-slate-400">暂无趋势数据</div>
          ) : (
            <div className="h-40 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={trendData} barGap={4} margin={{ top: 4, right: 6, left: 6, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e7e5e4" opacity={0.6} />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                  <Tooltip
                    cursor={{ fill: 'rgba(93,155,103,0.08)' }}
                    formatter={(val, name) => [
                      hidden ? '••••' : formatMoney(val),
                      name === 'income' ? '收入' : '支出',
                    ]}
                    contentStyle={{
                      borderRadius: '12px',
                      border: '1px solid #e7e5e4',
                      fontSize: '12px',
                      boxShadow: '0 6px 20px rgba(15,23,42,0.08)',
                    }}
                  />
                  <Bar dataKey="income" fill="#5d9b67" radius={[4, 4, 0, 0]} maxBarSize={24} />
                  <Bar dataKey="expense" fill="#d17a62" radius={[4, 4, 0, 0]} maxBarSize={24} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
          <div className="flex items-center justify-end gap-4 text-[11px] text-slate-500 mt-2">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: '#5d9b67' }} />收入
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: '#d17a62' }} />支出（不含税务）
            </span>
          </div>
        </Card>
      </div>

      {/* 月度收支汇总：标题与月份切换紧凑对齐，消除中间空白 */}
      <Card className="!p-4 space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
          <div>
            <h2 className="text-sm font-semibold text-stone-800 dark:text-slate-100">
              {MONTH_LABEL(ym)}收支汇总
            </h2>
            <p className="text-[11px] text-stone-400 dark:text-slate-500 mt-0.5">
              切换月份查看对应收入、支出与净结余
            </p>
          </div>
          <div className="w-full sm:w-72 shrink-0">
            <MonthSwitcher value={ym} onChange={setYm} />
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          <KpiTile label="本月收入" value={formatMoney(income)} icon={TrendingUp} tone="income" hidden={hidden} />
          <KpiTile label="本月支出" value={formatMoney(expense)} icon={TrendingDown} tone="expense" hidden={hidden} />
          <KpiTile label="本月结余" value={formatMoney(balance)} icon={PiggyBank} tone={balance >= 0 ? 'brand' : 'expense'} hidden={hidden} />
        </div>
      </Card>

      {/* 中层 Bento：资产池目标进度（均匀铺满整张卡片） + 年度预算 & 币种构成 */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-5 items-stretch">
        <Card className="lg:col-span-6 flex flex-col h-full">
          <CardHeader
            title="资产池目标进度"
            action={
              <button
                onClick={() => navigate('/assets')}
                className="text-xs font-medium text-brand-600 dark:text-brand-100 hover:underline inline-flex items-center"
              >
                管理分配 <ChevronRight className="w-3.5 h-3.5" />
              </button>
            }
          />
          {poolList.length === 0 ? (
            <div className="flex-1 grid place-items-center py-8 text-xs text-slate-400">暂无资产池</div>
          ) : (
            <div className="flex-1 flex flex-col justify-between gap-3">
              {poolList.map((s) => {
                const pct = s.target > 0 ? Math.min(100, (s.totalCny / s.target) * 100) : 0
                const pColor = poolColorOf(s.pool, pools)
                return (
                  <div key={s.pool.id} className="space-y-1.5 py-0.5">
                    <div className="flex items-center justify-between text-xs sm:text-sm gap-2">
                      <span className="inline-flex items-center gap-1.5 font-medium text-slate-800 dark:text-slate-100 truncate">
                        <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: pColor }} />
                        <span className="truncate">{s.pool.name}</span>
                      </span>
                      <span className="tabular-nums text-xs shrink-0 text-slate-500">
                        <strong className="text-slate-900 dark:text-white font-semibold">
                          {maskAmount(formatCurrencyValue(s.totalCny, cnyDef), hidden)}
                        </strong>
                        {s.target > 0 && (
                          <span> / {maskAmount(formatCurrencyInteger(s.target, cnyDef), hidden)}</span>
                        )}
                      </span>
                    </div>
                    {s.target > 0 ? (
                      <div className="flex items-center gap-2">
                        <div className="flex-1 h-2 rounded-full bg-stone-100 dark:bg-slate-800 overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all duration-500"
                            style={{ width: `${pct}%`, backgroundColor: pColor }}
                          />
                        </div>
                        <span className="text-[11px] font-medium tabular-nums text-slate-500 w-10 text-right inline-flex items-center justify-end gap-0.5">
                          <Target className="w-3 h-3 hidden sm:inline" style={{ color: pColor }} />
                          {Math.round((s.totalCny / s.target) * 100)}%
                        </span>
                      </div>
                    ) : (
                      <div className="h-1.5 rounded-full bg-stone-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full w-full rounded-full opacity-55"
                          style={{ backgroundColor: pColor }}
                        />
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </Card>

        <div className="lg:col-span-6 space-y-4 lg:space-y-6">
          <Card>
            <CardHeader
              title={`${year} 年度生活预算`}
              action={
                <button
                  onClick={() => navigate('/budget')}
                  className="text-xs font-medium text-brand-600 dark:text-brand-100 hover:underline inline-flex items-center"
                >
                  查看明细 <ChevronRight className="w-3.5 h-3.5" />
                </button>
              }
            />
            <div className="grid grid-cols-3 gap-2 text-center text-xs py-2.5 rounded-xl bg-stone-50 dark:bg-slate-800/60">
              <div>
                <span className="text-slate-500 dark:text-slate-400">年度预算</span>
                <strong className="block text-sm font-semibold tabular-nums mt-0.5">
                  {maskAmount(formatMoney(annualBudget), hidden)}
                </strong>
              </div>
              <div>
                <span className="text-slate-500 dark:text-slate-400">实际支出</span>
                <strong className="block text-sm font-semibold tabular-nums mt-0.5">
                  {maskAmount(formatMoney(annualActual), hidden)}
                </strong>
              </div>
              <div>
                <span className="text-slate-500 dark:text-slate-400">剩余预算</span>
                <strong className="block text-sm font-semibold tabular-nums mt-0.5">
                  {maskAmount(formatMoney(annualBudget - annualActual), hidden)}
                </strong>
              </div>
            </div>
            <div className="mt-3.5">
              <div className="flex justify-between items-center text-xs text-slate-500 mb-1.5">
                <span>年度使用率（不含税务）</span>
                <span
                  className={`font-semibold tabular-nums ${
                    annualRatio >= 100
                      ? 'text-expense'
                      : annualRatio >= 90
                      ? 'text-amber-600'
                      : 'text-brand-600 dark:text-brand-100'
                  }`}
                >
                  {annualRatio.toFixed(1)}%
                </span>
              </div>
              <div className="h-2.5 rounded-full bg-stone-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${
                    annualRatio >= 100
                      ? 'bg-expense'
                      : annualRatio >= 90
                      ? 'bg-amber-500'
                      : 'bg-brand-600'
                  }`}
                  style={{ width: `${Math.min(100, annualRatio)}%` }}
                />
              </div>
            </div>
          </Card>

          {sortedCurrencyList.length > 0 && (
            <Card>
              <CardHeader title="各币种资产占比" />
              <div className="space-y-2.5">
                {sortedCurrencyList.slice(0, 5).map(({ code, total, cnyValue, share }) => {
                  const cur = currencyByCode(currencies, code)
                  const tint = CURRENCY_TINTS[code] || DEFAULT_CURRENCY_TINT
                  return (
                    <div key={code} className="space-y-1">
                      <div className="flex items-center justify-between text-xs gap-2">
                        <span className="inline-flex items-center gap-1.5 min-w-0">
                          <span className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold ${tint.bg} ${tint.fg}`}>
                            {code}
                          </span>
                          <span className="text-slate-600 dark:text-slate-300 truncate">{cur?.name || code}</span>
                        </span>
                        <span className="tabular-nums shrink-0">
                          <strong className="text-slate-800 dark:text-slate-100 font-semibold">
                            {maskAmount(formatCurrencyInteger(total, cur), hidden)}
                          </strong>
                          <span className="text-slate-400 ml-1.5">
                            ≈ {maskAmount(formatCurrencyInteger(cnyValue, cnyDef), hidden)} ({share.toFixed(1)}%)
                          </span>
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-stone-100 dark:bg-slate-800 overflow-hidden">
                        <div className={`h-full rounded-full ${tint.bar}`} style={{ width: `${Math.max(share, 1)}%` }} />
                      </div>
                    </div>
                  )
                })}
              </div>
            </Card>
          )}
        </div>
      </div>

      {/* 底层：近期收支流水 */}
      <Card>
        <CardHeader
          title="近期收支流水"
          action={
            <button
              onClick={() => navigate('/records')}
              className="text-xs font-medium text-brand-600 dark:text-brand-100 hover:underline inline-flex items-center"
            >
              全部记录 <ChevronRight className="w-3.5 h-3.5" />
            </button>
          }
        />
        {recentTxs.length === 0 ? (
          <div className="py-6 text-center text-xs text-slate-400">暂无收支记录</div>
        ) : (
          <div className="divide-y divide-stone-100 dark:divide-slate-800">
            {recentTxs.map((t) => {
              const cat = catMap.get(t.categoryId)
              const isInc = t.type === 'income'
              const cur = t.currency || 'CNY'
              const curDef = currencyByCode(currencies, cur)
              return (
                <button
                  key={t.id}
                  onClick={() => navigate(`/add/${t.id}`)}
                  className="w-full py-2.5 flex items-center justify-between gap-3 text-left hover:bg-stone-50/80 dark:hover:bg-slate-800/40 -mx-2 px-2 rounded-xl transition"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`w-8 h-8 rounded-xl shrink-0 grid place-items-center ${
                        isInc
                          ? 'bg-income-soft text-income dark:bg-emerald-500/15'
                          : 'bg-expense-soft text-expense dark:bg-rose-500/15'
                      }`}
                    >
                      {isInc ? <ArrowUpRight className="w-4 h-4" /> : <ArrowDownRight className="w-4 h-4" />}
                    </span>
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-slate-800 dark:text-slate-100 truncate">
                        {cat?.name || '未分类'}
                        {t.note && <span className="text-slate-400 font-normal"> · {t.note}</span>}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {t.date || t.month}
                      </div>
                    </div>
                  </div>
                  <div
                    className={`text-sm font-semibold tabular-nums shrink-0 ${
                      isInc ? 'text-income' : 'text-expense'
                    }`}
                  >
                    {maskAmount(
                      `${isInc ? '+' : '-'}${formatCurrencyValue(t.amount, curDef || cnyDef)}`,
                      hidden
                    )}
                  </div>
                </button>
              )
            })}
          </div>
        )}
      </Card>
    </div>
  )
}

export default Dashboard
