import { useEffect, useMemo, useState } from 'react'
import { ChevronDown, Pencil } from 'lucide-react'
import { ResponsiveContainer, PieChart, Pie, Cell } from 'recharts'
import { Card, CardHeader } from '@/components/ui/Card'
import Modal from '@/components/ui/Modal'
import Input from '@/components/ui/Input'
import Button from '@/components/ui/Button'
import useBudgetStore from '@/store/useBudgetStore'
import useCategoryStore from '@/store/useCategoryStore'
import useTransactionStore from '@/store/useTransactionStore'
import useCurrencyStore from '@/store/useCurrencyStore'
import usePrivacyStore, { maskAmount } from '@/store/usePrivacyStore'
import { currencyRateToCny } from '@/lib/currencies'
import { formatMoney } from '@/lib/format'

const CONFIG = [
  ['housing', '住房', 140000, ['房租', '物业费', '水电煤', '话费网费']],
  ['travel', '旅游', 85000, ['旅游']],
  ['food', '餐饮', 38000, ['三餐', '零食']],
  ['transport', '交通', 20000, ['交通费', '八达通']],
  ['gifts', '人情往来', 22000, ['请客送礼', '发红包']],
  ['appearance', '个人形象', 15000, ['服饰', '护肤护理', '美妆']],
  ['home', '家居日用', 12000, ['家居家具', '日用品']],
  ['electronics', '电器数码', 8000, ['电器数码']],
  ['sports_health', '运动健康', 12000, ['运动', '健康']],
  ['leisure', '休闲娱乐', 0, ['娱乐']],
  ['other', '其他', 5000, ['学习用品', '手续费', '其他']],
]
const TAX_CATEGORY_NAMES = new Set(['税务', '缴税', '税费', '个人所得税', '薪俸税'])
const INITIAL = { total: 390000, categories: { ...Object.fromEntries(CONFIG.map(([key, , amount]) => [key, amount])), flexible: 25000 } }

const MUTED_RED = '#c96a5d'
const MUTED_AMBER = '#d09446'
const SAGE_GREEN = '#5d9b67'

const statusBadge = (actual, budget, elapsedMonths) => {
  if (!budget || budget <= 0) return { text: '未设预算', cls: 'bg-stone-100 text-stone-500 dark:bg-slate-800 dark:text-slate-400', color: '#94a3b8' }
  if (actual > budget) return { text: '超全年', cls: 'bg-[#faf0ee] text-[#b35447] dark:bg-[#c96a5d]/20 dark:text-[#eab7b0]', color: MUTED_RED }
  const prorated = elapsedMonths > 0 ? budget * (elapsedMonths / 12) : 0
  if (elapsedMonths > 0 && actual > prorated) return { text: '超进度', cls: 'bg-[#faf3eb] text-[#a9722f] dark:bg-[#d09446]/20 dark:text-[#efd3a9]', color: MUTED_AMBER }
  const annualRatio = (actual / budget) * 100
  if (annualRatio >= 90) return { text: '预警', cls: 'bg-[#faf3eb] text-[#a9722f] dark:bg-[#d09446]/20 dark:text-[#efd3a9]', color: MUTED_AMBER }
  if (annualRatio >= 70) return { text: '提醒', cls: 'bg-stone-100 text-stone-600 dark:bg-slate-800 dark:text-slate-300', color: '#9a8c69' }
  return { text: '正常', cls: 'bg-[#eff5f0] text-[#44754d] dark:bg-[#5d9b67]/20 dark:text-[#c0dec5]', color: SAGE_GREEN }
}

export default function Budget() {
  const [year, setYear] = useState(() => new Date().getFullYear())
  const [openKey, setOpenKey] = useState('')
  const [editing, setEditing] = useState(null)
  const [overSort, setOverSort] = useState('amount') // 'amount' | 'ratio'
  const { hidden } = usePrivacyStore()
  const { annualBudgets, setAnnualTotal, setAnnualCategory } = useBudgetStore()
  const categories = useCategoryStore((s) => s.categories)
  const transactions = useTransactionStore((s) => s.transactions)
  const currencies = useCurrencyStore((s) => s.currencies)
  const config = annualBudgets[year] || (year === 2027 ? INITIAL : { total: 0, categories: {} })
  const displayedCategoryTotal = CONFIG.reduce((sum, [key]) => sum + (Number(config.categories?.[key]) || 0), 0) + (Number(config.categories?.flexible) || 0)

  useEffect(() => {
    if (annualBudgets[year] && Number(annualBudgets[year].total) !== displayedCategoryTotal) {
      useBudgetStore.getState().setAnnualBudget(year, {
        ...annualBudgets[year],
        categories: Object.fromEntries([
          ...CONFIG.map(([key]) => [key, Number(config.categories?.[key]) || 0]),
          ['flexible', Number(config.categories?.flexible) || 0],
        ]),
      })
    }
  }, [year, annualBudgets, config, displayedCategoryTotal])

  const computed = useMemo(() => CONFIG.map(([key, name, , names]) => {
    const ids = new Set(categories.filter((c) => c.type === 'expense' && names.includes(c.name)).map((c) => c.id))
    const actual = transactions
      .filter((t) => t.type === 'expense' && ids.has(t.categoryId) && String(t.date || t.month || '').slice(0, 4) === String(year))
      .reduce((sum, t) => sum + Number(t.amount || 0) * currencyRateToCny(currencies, t.currency || 'CNY'), 0)
    return { key, name, budget: Number(config.categories?.[key] || 0), actual }
  }), [categories, transactions, currencies, year, config])

  const taxCategoryIds = useMemo(
    () => new Set(categories.filter((c) => c.type === 'expense' && (c.id === 'cat_tax' || TAX_CATEGORY_NAMES.has(c.name))).map((c) => c.id)),
    [categories]
  )
  const taxTxs = useMemo(
    () => transactions.filter((t) => t.type === 'expense' && taxCategoryIds.has(t.categoryId) && String(t.date || t.month || '').slice(0, 4) === String(year)),
    [transactions, taxCategoryIds, year]
  )
  const taxActual = useMemo(
    () => taxTxs.reduce((sum, t) => sum + Number(t.amount || 0) * currencyRateToCny(currencies, t.currency || 'CNY'), 0),
    [taxTxs, currencies]
  )

  const configuredCategoryIds = useMemo(
    () => new Set(CONFIG.flatMap(([, , , names]) =>
      categories.filter((c) => c.type === 'expense' && names.includes(c.name)).map((c) => c.id)
    )),
    [categories]
  )
  const flexibleBudget = Number(config.categories?.flexible || 0)
  const flexibleTxs = useMemo(
    () => transactions.filter((t) => t.type === 'expense' && !configuredCategoryIds.has(t.categoryId) && !taxCategoryIds.has(t.categoryId) && String(t.date || t.month || '').slice(0, 4) === String(year)),
    [transactions, configuredCategoryIds, taxCategoryIds, year]
  )
  const flexibleActual = useMemo(
    () => flexibleTxs.reduce((sum, t) => sum + Number(t.amount || 0) * currencyRateToCny(currencies, t.currency || 'CNY'), 0),
    [flexibleTxs, currencies]
  )

  const actual = computed.reduce((s, x) => s + x.actual, 0) + flexibleActual
  const now = new Date()
  const currentYear = now.getFullYear()
  const elapsedMonths = year < currentYear ? 12 : year > currentYear ? 0 : now.getMonth() + 1
  const timeRatioPct = (elapsedMonths / 12) * 100

  const overBudgetRows = useMemo(() => {
    if (elapsedMonths <= 0) return []
    const allRows = [
      ...computed,
      { key: 'flexible', name: '弹性预算', budget: flexibleBudget, actual: flexibleActual },
    ]
    return allRows
      .filter((r) => {
        if (r.budget <= 0) return false
        const prorated = r.budget * (elapsedMonths / 12)
        return r.actual > prorated
      })
      .map((r) => {
        const prorated = r.budget * (elapsedMonths / 12)
        const overAmount = r.actual - prorated
        const overRatio = prorated > 0 ? (overAmount / prorated) * 100 : 0
        const overFullYear = r.actual > r.budget
        return { ...r, prorated, overAmount, overRatio, overFullYear }
      })
      .sort((a, b) => (overSort === 'ratio' ? b.overRatio - a.overRatio : b.overAmount - a.overAmount))
  }, [computed, flexibleBudget, flexibleActual, elapsedMonths, overSort])
  const totalOverAmount = overBudgetRows.reduce((s, r) => s + r.overAmount, 0)
  const total = displayedCategoryTotal
  const pct = total ? (actual / total) * 100 : 0
  const totalBadge = statusBadge(actual, total, elapsedMonths)

  const gaugeData = [
    { name: '已使用', value: Math.min(pct, 100) },
    { name: '剩余', value: Math.max(100 - pct, 0) },
  ]

  const openEditor = (label, old, onSave) => setEditing({ label, value: String(old ?? 0), onSave })
  const confirmEdit = () => {
    if (!editing) return
    const value = Number(editing.value)
    if (Number.isFinite(value) && value >= 0) editing.onSave(value)
    setEditing(null)
  }
  const updateCategoryBudget = (key, value) => {
    if (!annualBudgets[year] && year === 2027) useBudgetStore.getState().setAnnualBudget(year, INITIAL)
    setAnnualCategory(year, key, value)
  }

  const renderTxList = (txs, emptyText) => {
    if (!txs.length) return <p className="text-xs text-slate-400 py-1.5">{emptyText}</p>
    return (
      <div className="mt-2.5 space-y-1 rounded-xl bg-stone-50/80 dark:bg-slate-800/50 p-2.5 max-h-60 overflow-y-auto">
        {txs.map((t) => {
          const cur = t.currency || 'CNY'
          const cny = Number(t.amount || 0) * currencyRateToCny(currencies, cur)
          return (
            <div key={t.id} className="flex justify-between text-xs py-0.5 gap-2">
              <span className="truncate text-slate-600 dark:text-slate-300">
                {t.date || t.month} · {categories.find((c) => c.id === t.categoryId)?.name}{t.note ? ` · ${t.note}` : ''}
              </span>
              <b className="tabular-nums shrink-0 text-slate-800 dark:text-slate-100">
                {maskAmount(cur !== 'CNY' ? `${cur} ${t.amount} (≈${formatMoney(cny)})` : formatMoney(cny), hidden)}
              </b>
            </div>
          )
        })}
      </div>
    )
  }

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 lg:gap-6 items-start">
      {/* 左侧总览仪表盘 */}
      <div className="xl:col-span-4 space-y-4 xl:sticky xl:top-24">
        <Card>
          <CardHeader
            title="年度生活预算"
            action={
              <select
                className="px-2.5 py-1 rounded-full border border-stone-200 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-brand-500/30"
                value={year}
                onChange={(e) => setYear(Number(e.target.value))}
              >
                {Array.from({ length: 11 }, (_, i) => 2022 + i).map((y) => (
                  <option key={y} value={y}>{y} 年</option>
                ))}
              </select>
            }
          />

          <div className="relative h-44 w-full flex items-center justify-center">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={gaugeData}
                  innerRadius={58}
                  outerRadius={76}
                  startAngle={90}
                  endAngle={-270}
                  dataKey="value"
                  stroke="none"
                >
                  <Cell fill={totalBadge.color} />
                  <Cell fill="#e7e5e4" />
                </Pie>
              </PieChart>
            </ResponsiveContainer>
            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
              <span className="text-[11px] text-slate-400">总使用率</span>
              <span className="text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                {pct.toFixed(1)}%
              </span>
              <span className={`mt-1 text-[10px] font-medium px-2 py-0.5 rounded-full ${totalBadge.cls}`}>
                {totalBadge.text}
              </span>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 pt-3 mt-1 border-t border-stone-100 dark:border-slate-800">
            <span className="text-xs text-slate-500">年度预算总额</span>
            <span className="inline-flex items-center gap-1.5">
              <b className="text-base font-bold tabular-nums">{maskAmount(formatMoney(total), hidden)}</b>
              {year !== 2026 && (
                <button
                  className="p-1 rounded-lg text-brand-600 hover:bg-brand-50 dark:hover:bg-brand-500/15 transition"
                  onClick={() => openEditor('年度预算总额', total, (v) => setAnnualTotal(year, v))}
                  aria-label="编辑年度预算"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
              )}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2.5 mt-3">
            <div className="rounded-xl bg-stone-50 dark:bg-slate-800/60 p-2.5 text-center">
              <span className="text-[11px] text-slate-500">实际支出</span>
              <strong className="block text-sm font-semibold tabular-nums mt-0.5">
                {maskAmount(formatMoney(actual), hidden)}
              </strong>
            </div>
            <div className="rounded-xl bg-stone-50 dark:bg-slate-800/60 p-2.5 text-center">
              <span className="text-[11px] text-slate-500">剩余可用</span>
              <strong className={`block text-sm font-semibold tabular-nums mt-0.5 ${total - actual < 0 ? 'text-[#b35447]' : ''}`}>
                {maskAmount(formatMoney(total - actual), hidden)}
              </strong>
            </div>
          </div>

          <div className="mt-2.5 px-2.5 py-1.5 rounded-lg bg-stone-50/90 dark:bg-slate-800/50 text-[11px] text-stone-500 dark:text-slate-400 flex items-center justify-between tabular-nums">
            <span>时间进度基准</span>
            <span className="font-medium text-stone-700 dark:text-slate-200">
              {elapsedMonths === 0 ? '尚未开始' : `${elapsedMonths}/12（${timeRatioPct.toFixed(1)}%）`}
            </span>
          </div>
        </Card>

        <Card>
          <CardHeader
            title="超支与超进度统计"
            action={
              <div className="flex items-center gap-0.5 p-0.5 rounded-lg bg-stone-100 dark:bg-slate-800 text-[11px]">
                <button
                  type="button"
                  onClick={() => setOverSort('amount')}
                  className={`px-2 py-0.5 rounded-md transition ${overSort === 'amount' ? 'bg-white dark:bg-slate-700 font-medium text-[#b35447] shadow-sm' : 'text-stone-500'}`}
                >
                  金额
                </button>
                <button
                  type="button"
                  onClick={() => setOverSort('ratio')}
                  className={`px-2 py-0.5 rounded-md transition ${overSort === 'ratio' ? 'bg-white dark:bg-slate-700 font-medium text-[#b35447] shadow-sm' : 'text-stone-500'}`}
                >
                  比例
                </button>
              </div>
            }
          />
          {elapsedMonths <= 0 ? (
            <div className="py-4 text-center text-xs text-stone-500 bg-stone-50 dark:bg-slate-800/50 rounded-xl">
              该预算年度尚未开始
            </div>
          ) : overBudgetRows.length === 0 ? (
            <div className="py-4 text-center text-xs text-[#44754d] dark:text-[#c0dec5] bg-[#eff5f0] dark:bg-[#5d9b67]/15 rounded-xl">
              所有分类均在 {elapsedMonths}/12 时间进度以内
            </div>
          ) : (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs px-2.5 py-1.5 rounded-lg bg-[#faf0ee] dark:bg-[#c96a5d]/15">
                <span className="text-stone-600 dark:text-slate-300">共 {overBudgetRows.length} 个超 {elapsedMonths}/12 进度</span>
                <b className="text-[#b35447] dark:text-[#eab7b0] tabular-nums">+{maskAmount(formatMoney(totalOverAmount), hidden)}</b>
              </div>
              <div className="divide-y divide-stone-100 dark:divide-slate-800">
                {overBudgetRows.map((r) => (
                  <button
                    key={r.key}
                    type="button"
                    onClick={() => setOpenKey(r.key)}
                    className="w-full py-2 grid grid-cols-[minmax(0,1fr)_42px_auto_48px] items-center gap-2 text-left hover:bg-stone-50/80 dark:hover:bg-slate-800/40 px-1 rounded-lg transition"
                  >
                    <span className="text-xs font-medium text-stone-700 dark:text-slate-200 truncate">{r.name}</span>
                    <span className="flex justify-center">
                      {r.overFullYear ? (
                        <span className="text-[9px] font-medium px-1 py-px rounded bg-[#faf0ee] text-[#b35447] dark:bg-[#c96a5d]/20 dark:text-[#eab7b0] whitespace-nowrap">超全年</span>
                      ) : null}
                    </span>
                    <span className="text-right font-semibold tabular-nums text-xs text-[#b35447] dark:text-[#eab7b0] whitespace-nowrap">
                      +{maskAmount(formatMoney(r.overAmount), hidden)}
                    </span>
                    <span className="flex justify-end">
                      <span className="w-full text-center text-[10px] px-1 py-0.5 rounded-full bg-[#faf0ee] text-[#b35447] dark:bg-[#c96a5d]/20 dark:text-[#eab7b0] tabular-nums whitespace-nowrap">
                        +{r.overRatio.toFixed(0)}%
                      </span>
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </Card>

        <Card className="bg-stone-50/80 dark:bg-slate-900/80">
          <CardHeader title="税务专项（不计入生活预算）" action={<span className="text-xs text-slate-500">{year} 年</span>} />
          <button className="w-full text-left text-sm" onClick={() => setOpenKey(openKey === 'tax' ? '' : 'tax')}>
            <span className="flex justify-between items-center">
              <span className="text-slate-600 dark:text-slate-300">年度税务支出（{taxTxs.length} 笔）</span>
              <b className="tabular-nums inline-flex items-center gap-1">
                {maskAmount(formatMoney(taxActual), hidden)}
                <ChevronDown className={`w-3.5 h-3.5 text-slate-400 transition-transform ${openKey === 'tax' ? 'rotate-180' : ''}`} />
              </b>
            </span>
          </button>
          <p className="text-[11px] text-slate-400 mt-1.5">
            记账时选择「税务」分类的支出会单独汇总在这里，不会占用年度生活预算或弹性预算。
          </p>
          {openKey === 'tax' && renderTxList(taxTxs, '今年暂无税务支出记录')}
        </Card>
      </div>

      {/* 右侧分类预算卡片网格 */}
      <div className="xl:col-span-8">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 lg:gap-4">
          {computed.map((row) => {
            const ratio = row.budget ? (row.actual / row.budget) * 100 : 0
            const badge = statusBadge(row.actual, row.budget, elapsedMonths)
            const txs = transactions.filter(
              (t) =>
                t.type === 'expense' &&
                String(t.date || t.month || '').slice(0, 4) === String(year) &&
                CONFIG.find((x) => x[0] === row.key)?.[3].includes(categories.find((c) => c.id === t.categoryId)?.name)
            )
            return (
              <Card key={row.key} className="!p-4">
                <button className="w-full text-left" onClick={() => setOpenKey(openKey === row.key ? '' : row.key)}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="inline-flex items-center gap-2 min-w-0">
                      <b className="text-sm font-semibold text-slate-900 dark:text-white">{row.name}</b>
                      {row.budget > 0 && (badge.text === '超全年' || badge.text === '超进度' || badge.text === '预警') && (
                        <span className={`text-[10px] font-medium px-1.5 py-0.5 rounded-full ${badge.cls}`}>
                          {badge.text}
                        </span>
                      )}
                    </div>
                    <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform shrink-0 ${openKey === row.key ? 'rotate-180' : ''}`} />
                  </div>
                  <div className="mt-2 flex items-baseline justify-between gap-2 tabular-nums">
                    <span className="text-lg font-bold text-slate-900 dark:text-white">
                      {maskAmount(formatMoney(row.actual), hidden)}
                    </span>
                    <span className="text-xs text-slate-400">
                      / {maskAmount(formatMoney(row.budget), hidden)}
                    </span>
                  </div>
                </button>
                <div className="relative h-2 rounded-full bg-stone-100 dark:bg-slate-800 my-2.5 overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{ width: `${Math.min(100, ratio)}%`, backgroundColor: badge.color }}
                  />
                  {elapsedMonths > 0 && elapsedMonths < 12 && (
                    <span
                      className="absolute top-0 bottom-0 w-[1.5px] bg-stone-400/70 dark:bg-slate-400/70 pointer-events-none"
                      style={{ left: `${timeRatioPct}%` }}
                      title={`当前时间进度 ${elapsedMonths}/12`}
                    />
                  )}
                </div>
                <div className="flex justify-between text-xs text-slate-500">
                  <span className="tabular-nums">剩余 {maskAmount(formatMoney(row.budget - row.actual), hidden)} · {ratio.toFixed(1)}%</span>
                  <button
                    className="text-brand-600 dark:text-brand-100 font-medium hover:underline"
                    onClick={() => openEditor(`设置「${row.name}」预算`, row.budget, (v) => updateCategoryBudget(row.key, v))}
                  >
                    调整
                  </button>
                </div>
                {openKey === row.key && renderTxList(txs, '今年暂无该分类支出记录')}
              </Card>
            )
          })}

          {/* 弹性预算卡 */}
          <Card className="!p-4 border-dashed">
            <button className="w-full text-left" onClick={() => setOpenKey(openKey === 'flexible' ? '' : 'flexible')}>
              <div className="flex items-start justify-between gap-2">
                <b className="text-sm font-semibold text-slate-900 dark:text-white">弹性预算</b>
                <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform shrink-0 ${openKey === 'flexible' ? 'rotate-180' : ''}`} />
              </div>
              <div className="mt-2 flex items-baseline justify-between gap-2 tabular-nums">
                <span className="text-lg font-bold text-slate-900 dark:text-white">
                  {maskAmount(formatMoney(flexibleActual), hidden)}
                </span>
                <span className="text-xs text-slate-400">
                  / {maskAmount(formatMoney(flexibleBudget), hidden)}
                </span>
              </div>
            </button>
            <div className="relative h-2 rounded-full bg-stone-100 dark:bg-slate-800 my-2.5 overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${flexibleBudget ? Math.min(100, (flexibleActual / flexibleBudget) * 100) : 0}%`,
                  backgroundColor: statusBadge(flexibleActual, flexibleBudget, elapsedMonths).color,
                }}
              />
              {elapsedMonths > 0 && elapsedMonths < 12 && (
                <span
                  className="absolute top-0 bottom-0 w-[1.5px] bg-stone-400/70 dark:bg-slate-400/70 pointer-events-none"
                  style={{ left: `${timeRatioPct}%` }}
                  title={`当前时间进度 ${elapsedMonths}/12`}
                />
              )}
            </div>
            <div className="flex justify-between text-xs text-slate-500">
              <span className="tabular-nums">未纳入分类 · {flexibleTxs.length} 笔 · 剩余 {maskAmount(formatMoney(flexibleBudget - flexibleActual), hidden)}</span>
              <button
                className="text-brand-600 dark:text-brand-100 font-medium hover:underline"
                onClick={() => openEditor('设置弹性预算', flexibleBudget, (v) => setAnnualCategory(year, 'flexible', v))}
              >
                调整
              </button>
            </div>
            {openKey === 'flexible' && renderTxList(flexibleTxs, '暂无弹性预算支出记录')}
          </Card>
        </div>
      </div>

      <Modal
        open={!!editing}
        onClose={() => setEditing(null)}
        title={editing?.label || '调整预算'}
        footer={
          <>
            <Button variant="secondary" onClick={() => setEditing(null)}>取消</Button>
            <Button onClick={confirmEdit}>保存</Button>
          </>
        }
      >
        <div className="space-y-2">
          <label className="text-xs text-slate-500 dark:text-slate-400 block">预算金额（人民币）</label>
          <Input
            type="number"
            inputMode="decimal"
            step="100"
            autoFocus
            value={editing?.value ?? ''}
            onChange={(e) => setEditing((prev) => (prev ? { ...prev, value: e.target.value } : null))}
            onKeyDown={(e) => e.key === 'Enter' && confirmEdit()}
            placeholder="0"
          />
        </div>
      </Modal>
    </div>
  )
}
