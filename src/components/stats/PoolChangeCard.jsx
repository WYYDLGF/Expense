import { useMemo, useState } from 'react'
import { Folders, ChevronLeft, ChevronRight, ChevronDown, ChevronUp } from 'lucide-react'
import dayjs, { CURRENT_MONTH } from '@/lib/date'
import Button from '@/components/ui/Button'
import { MonthSwitcher } from '@/components/transaction/MonthSwitcher'
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid,
  ResponsiveContainer, Cell,
} from 'recharts'
import { Card, CardHeader } from '@/components/ui/Card'
import { Empty } from '@/components/ui/Empty'
import { CategoryPieChart } from '@/components/charts/CategoryPieChart'
import { OWNER_TINTS } from '@/components/assets/icons'
import { currencyByCode, formatCurrencyValue } from '@/lib/currencies'
import { computePoolStats } from '@/lib/poolStats'
import { formatMoney } from '@/lib/format'
import { useTheme } from '@/hooks/useTheme'
import { USER_LABEL } from '@/lib/users'
import usePoolStore from '@/store/usePoolStore'
import useAllocationStore from '@/store/useAllocationStore'
import useAssetStore from '@/store/useAssetStore'
import useSnapshotStore from '@/store/useSnapshotStore'
import useAssetChangeStore from '@/store/useAssetChangeStore'
import useCurrencyStore from '@/store/useCurrencyStore'
import usePrivacyStore, { maskAmount } from '@/store/usePrivacyStore'

const RANGE_LABEL = { month: '月度', year: '年度', all: '全部' }
const POS_COLOR = '#5d9b67'
const NEG_COLOR = '#d17a62'

/** 各资产池「期末余额」条形图 */
const PoolBalanceBarChart = ({ data, height, hidden }) => {
  const { theme } = useTheme()
  const isDark = theme === 'dark' || (theme === 'system' && typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches)
  const axisColor = isDark ? '#64748B' : '#94A3B8'
  const gridColor = isDark ? '#334155' : '#E2E8F0'

  if (!data.length) {
    return (
      <div className="h-40 flex items-center justify-center text-sm text-slate-400">暂无数据</div>
    )
  }

  const dynamicHeight = height || Math.max(200, Math.min(480, data.length * 32 + 20))

  const BalanceValueLabel = (props) => {
    const { x, y, width, height: barH, value } = props
    return (
      <text
        x={x + width + 6}
        y={y + barH / 2}
        fill="#64748B"
        textAnchor="start"
        dominantBaseline="central"
        style={{ fontSize: 11, fontWeight: 600 }}
      >
        {hidden ? '••••' : formatMoney(Number(value))}
      </text>
    )
  }

  return (
    <div style={{ width: '100%', height: dynamicHeight }}>
      <ResponsiveContainer>
        <BarChart data={data} layout="vertical" margin={{ top: 8, right: 92, left: 4, bottom: 0 }} barCategoryGap={6}>
          <CartesianGrid strokeDasharray="3 3" stroke={gridColor} horizontal={false} />
          <XAxis
            type="number"
            domain={[0, 'auto']}
            tick={{ fontSize: 11, fill: axisColor }}
            tickLine={false}
            axisLine={false}
            tickFormatter={(v) => (hidden ? '••' : Math.abs(Number(v)) >= 1000 ? `${Math.round(Number(v) / 1000)}k` : Math.round(Number(v)))}
          />
          <YAxis
            type="category"
            dataKey="name"
            tick={{ fontSize: 11, fill: axisColor }}
            tickLine={false}
            axisLine={false}
            width={92}
            tickMargin={8}
            tickFormatter={(v) => (String(v).length > 8 ? `${String(v).slice(0, 7)}…` : v)}
          />
          <Tooltip
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null
              const p = payload[0]
              return (
                <div className="card !p-2 text-xs">
                  <div className="font-medium mb-1">{p.payload.name}</div>
                  <div className="tabular-nums font-semibold">{hidden ? '••••' : formatMoney(p.value)}</div>
                  <div className="text-slate-500">期末余额 · {p.payload.share}%</div>
                </div>
              )
            }}
            cursor={{ fill: isDark ? '#1e293b' : '#f1f5f9' }}
          />
          <Bar dataKey="value" radius={[0, 6, 6, 0]} maxBarSize={20} label={<BalanceValueLabel />}>
            {data.map((entry, i) => (
              <Cell key={i} fill={entry.color} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

/**
 * 双向零轴净变动排行视图：
 * 替代传统 SVG 纵轴条形图，避免长名称截断，支持正负双向比例条、
 * 流入/流出/净额汇总条、以及点击展开来源账户明细。
 */
const NetChangeDivergingList = ({ data, hidden, expandable = false }) => {
  const [expanded, setExpanded] = useState({})

  const sorted = useMemo(
    () => [...data].sort((a, b) => Math.abs(b.value) - Math.abs(a.value)),
    [data]
  )

  const summary = useMemo(() => {
    let pos = 0
    let neg = 0
    sorted.forEach((d) => {
      const v = Number(d.value) || 0
      if (v >= 0) pos += v
      else neg += Math.abs(v)
    })
    return { pos, neg, net: pos - neg }
  }, [sorted])

  const maxAbs = useMemo(
    () => Math.max(1, ...sorted.map((d) => Math.abs(Number(d.value) || 0))),
    [sorted]
  )

  if (!sorted.length) {
    return (
      <div className="h-32 flex items-center justify-center text-sm text-slate-400">暂无数据</div>
    )
  }

  return (
    <div className="space-y-3">
      {/* 顶部流入/流出/净额速览条 */}
      <div className="grid grid-cols-3 gap-2 rounded-xl bg-stone-50/90 dark:bg-slate-800/60 border border-stone-200/60 dark:border-slate-700/60 px-3 py-2 text-center">
        <div>
          <div className="text-[10px] sm:text-[11px] text-stone-500 dark:text-slate-400">增加合计</div>
          <div className="text-xs sm:text-sm font-semibold tabular-nums mt-0.5" style={{ color: POS_COLOR }}>
            +{maskAmount(formatMoney(summary.pos), hidden)}
          </div>
        </div>
        <div className="border-x border-stone-200/70 dark:border-slate-700/70">
          <div className="text-[10px] sm:text-[11px] text-stone-500 dark:text-slate-400">减少合计</div>
          <div className="text-xs sm:text-sm font-semibold tabular-nums mt-0.5" style={{ color: NEG_COLOR }}>
            −{maskAmount(formatMoney(summary.neg), hidden)}
          </div>
        </div>
        <div>
          <div className="text-[10px] sm:text-[11px] text-stone-500 dark:text-slate-400">期间净额</div>
          <div
            className="text-xs sm:text-sm font-semibold tabular-nums mt-0.5"
            style={{ color: summary.net >= 0 ? POS_COLOR : NEG_COLOR }}
          >
            {hidden ? '••••' : formatMoney(summary.net, { sign: true })}
          </div>
        </div>
      </div>

      {/* 零轴双向条形明细 */}
      <div className="divide-y divide-stone-100 dark:divide-slate-800/80">
        {sorted.map((item, idx) => {
          const val = Number(item.value) || 0
          const isPos = val >= 0
          const pct = Math.min(100, (Math.abs(val) / maxAbs) * 100)
          const hasDetail = expandable && (item.detail || []).length > 0
          const isOpen = !!expanded[item.name]
          const isUnlinked = item.name === '未关联资产池'
          const barColor = isUnlinked ? '#9ca3af' : (isPos ? POS_COLOR : NEG_COLOR)

          return (
            <div key={`${item.name}-${idx}`} className="py-2.5 first:pt-1 last:pb-1">
              <div
                onClick={() => hasDetail && setExpanded((prev) => ({ ...prev, [item.name]: !prev[item.name] }))}
                className={`flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-3 ${hasDetail ? 'cursor-pointer group' : ''}`}
              >
                {/* 左侧：名称 + 固定归属列 + 展开箭头 */}
                <div className="flex items-center justify-between sm:w-48 lg:w-56 shrink-0 gap-2 min-w-0">
                  <div className="flex-1 min-w-0 flex items-center gap-1.5">
                    <span className="text-xs sm:text-sm font-medium text-stone-800 dark:text-slate-100 truncate flex-1 min-w-0">
                      {item.name}
                    </span>
                    {hasDetail && (
                      <span className="text-stone-400 group-hover:text-stone-600 dark:group-hover:text-slate-200 shrink-0">
                        {isOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                      </span>
                    )}
                  </div>
                  <span className="w-10 shrink-0 flex justify-center">
                    {item.ownerId && item.ownerId !== 'unassigned' ? (
                      <span className={`text-[10px] font-semibold px-1.5 py-px rounded-md leading-4 whitespace-nowrap ${OWNER_TINTS[item.ownerId] || 'bg-slate-100 text-slate-500'}`}>
                        {USER_LABEL(item.ownerId)}
                      </span>
                    ) : null}
                  </span>
                  {/* 手机端右上角直接显示金额 */}
                  <span
                    className="sm:hidden text-xs font-semibold tabular-nums shrink-0"
                    style={{ color: isUnlinked ? '#6b7280' : (isPos ? POS_COLOR : NEG_COLOR) }}
                  >
                    {hidden ? '••••' : formatMoney(val, { sign: true })}
                  </span>
                </div>

                {/* 中间：零轴双向水平比例条 */}
                <div className="flex-1 min-w-0 flex items-center gap-2">
                  <div className="flex-1 h-5 rounded-md bg-stone-100/80 dark:bg-slate-800/70 relative flex items-center overflow-hidden">
                    {/* 负半轴 */}
                    <div className="w-1/2 h-full flex justify-end items-center pr-px">
                      {!isPos && Math.abs(val) > 0 && (
                        <div
                          className="h-3 rounded-l transition-all duration-300"
                          style={{ width: `${Math.max(pct, 2)}%`, backgroundColor: barColor }}
                        />
                      )}
                    </div>
                    {/* 零轴参考线 */}
                    <div className="w-px h-full bg-stone-300 dark:bg-slate-600 shrink-0" />
                    {/* 正半轴 */}
                    <div className="w-1/2 h-full flex justify-start items-center pl-px">
                      {isPos && Math.abs(val) > 0 && (
                        <div
                          className="h-3 rounded-r transition-all duration-300"
                          style={{ width: `${Math.max(pct, 2)}%`, backgroundColor: barColor }}
                        />
                      )}
                    </div>
                  </div>
                  {item.count > 0 && (
                    <span className="text-[11px] text-stone-400 dark:text-slate-500 tabular-nums shrink-0 w-9 text-right">
                      {item.count} 笔
                    </span>
                  )}
                </div>

                {/* 桌面端右侧：精确净变动金额 */}
                <div
                  className="hidden sm:block sm:w-28 text-right text-sm font-semibold tabular-nums shrink-0"
                  style={{ color: isUnlinked ? '#6b7280' : (isPos ? POS_COLOR : NEG_COLOR) }}
                >
                  {hidden ? '••••' : formatMoney(val, { sign: true })}
                </div>
              </div>

              {/* 可展开的来源账户明细 */}
              {hasDetail && isOpen && (
                <div className="mt-2 ml-0 sm:ml-4 pl-3 border-l-2 border-stone-200 dark:border-slate-700 space-y-1">
                  <div className="text-[11px] text-stone-400 dark:text-slate-500">变动来源账户</div>
                  {item.detail.map((d) => {
                    const dv = Number(d.value) || 0
                    return (
                      <div
                        key={d.id ?? d.name}
                        className="grid grid-cols-[minmax(0,1fr)_38px_84px] items-center gap-2 text-xs"
                      >
                        <span className="text-stone-600 dark:text-slate-300 truncate">{d.name}</span>
                        <span className="flex justify-center">
                          {d.ownerId && d.ownerId !== 'unassigned' ? (
                            <span className={`text-[9px] font-semibold px-1.5 py-px rounded leading-4 whitespace-nowrap ${OWNER_TINTS[d.ownerId] || 'bg-slate-100 text-slate-500'}`}>
                              {USER_LABEL(d.ownerId)}
                            </span>
                          ) : null}
                        </span>
                        <span
                          className="tabular-nums font-medium text-right whitespace-nowrap"
                          style={{ color: dv >= 0 ? POS_COLOR : NEG_COLOR }}
                        >
                          {hidden ? '••••' : formatMoney(dv, { sign: true })}
                        </span>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}

const MiniStat = ({ label, value, sub, tone }) => {
  const palette = {
    income: { fg: 'text-income' },
    expense: { fg: 'text-expense' },
    brand: { fg: 'text-brand-600 dark:text-brand-100' },
    slate: { fg: 'text-slate-600 dark:text-slate-300' },
  }
  const p = palette[tone] || palette.slate
  return (
    <div className="card !p-3 flex items-center justify-between gap-3 sm:block min-w-0">
      <div className="min-w-0">
        <div className={`inline-flex items-center gap-1.5 ${p.fg} text-xs sm:mb-1.5`}>{label}</div>
        {sub && <div className="text-[11px] sm:text-xs text-slate-400 mt-0.5 sm:hidden">{sub}</div>}
      </div>
      <div className="text-base font-semibold tabular-nums text-right sm:text-left shrink-0 sm:break-all">{value}</div>
      {sub && <div className="hidden sm:block text-xs text-slate-400 mt-0.5 truncate">{sub}</div>}
    </div>
  )
}

const RANGE_OPTIONS = [
  { value: 'month', label: '月度' },
  { value: 'year', label: '年度' },
  { value: 'all', label: '全部' },
]

/** 资产池变化专属期间选择器：月度/年度/全部 + 月份/年份切换（不跟随顶部收支统计） */
const PoolPeriodPicker = ({ range, ym, year, setRange, setYm, setYear, years }) => {
  const idx = Math.max(0, years.indexOf(year))
  const canPrev = idx < years.length - 1
  const canNext = idx > 0
  return (
    <div>
      <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-700/50">
        {RANGE_OPTIONS.map((o) => (
          <button
            key={o.value}
            onClick={() => setRange(o.value)}
            className={`h-8 rounded-lg text-sm font-medium transition ${
              range === o.value ? 'bg-white dark:bg-slate-800 shadow-soft' : 'text-slate-500'
            }`}
          >
            {o.label}
          </button>
        ))}
      </div>
      <div className="mt-2">
        {range === 'month' && <MonthSwitcher value={ym} onChange={setYm} allowFuture={false} />}
        {range === 'year' && (
          <div className="flex items-center justify-between gap-2 bg-white dark:bg-slate-800 rounded-2xl shadow-soft px-3 py-1.5">
            <Button size="sm" variant="ghost" onClick={() => canPrev && setYear(years[idx + 1])} disabled={!canPrev} className="!h-7 !w-7 !p-0" aria-label="上一年">
              <ChevronLeft className="w-4 h-4" />
            </Button>
            <div className="flex-1 text-center text-sm font-semibold tabular-nums">{year} 年</div>
            <Button size="sm" variant="ghost" onClick={() => canNext && setYear(years[idx - 1])} disabled={!canNext} className="!h-7 !w-7 !p-0" aria-label="下一年">
              <ChevronRight className="w-4 h-4" />
            </Button>
          </div>
        )}
        {range === 'all' && (
          <div className="text-xs text-slate-500 text-center py-2">显示所有历史记录</div>
        )}
      </div>
    </div>
  )
}

export const PoolChangeCard = () => {
  const [range, setRange] = useState('month')
  const [ym, setYm] = useState(CURRENT_MONTH())
  const [year, setYear] = useState(String(dayjs().year()))
  const hidden = usePrivacyStore((s) => s.hidden)
  const pools = usePoolStore((s) => s.pools)
  const allocations = useAllocationStore((s) => s.allocations)
  const accounts = useAssetStore((s) => s.assets)
  const snapshots = useSnapshotStore((s) => s.snapshots)
  const assetChanges = useAssetChangeStore((s) => s.records)
  const currencies = useCurrencyStore((s) => s.currencies)
  const cnyDef = currencyByCode(currencies, 'CNY') || { code: 'CNY', symbol: '¥', decimals: 2 }
  const years = useMemo(() => {
    const all = new Set(
      assetChanges
        .map((r) => String(r.date ? String(r.date).slice(0, 4) : r.month ? r.month.slice(0, 4) : ''))
        .filter(Boolean)
    )
    all.add(String(dayjs().year()))
    return Array.from(all).sort((a, b) => b.localeCompare(a))
  }, [assetChanges])

  const stats = useMemo(
    () => computePoolStats({ pools, allocations, accounts, snapshots, assetChanges, currencies, range, ym, year }),
    [pools, allocations, accounts, snapshots, assetChanges, currencies, range, ym, year]
  )

  const { pie, netBar, acctBar, totalEnd, totalNet, totalNetCny, unlinkedNet, unlinkedCount, missingCount, linkedCount } = stats
  const hint = range === 'month' ? `本月（${ym}）` : range === 'year' ? `${year} 年` : '全部历史'

  if (!stats.hasAny) {
    return (
      <Card>
        <CardHeader title={`资产池变化 · ${RANGE_LABEL[range]}`} action={<span className="text-xs text-slate-500">{hint}</span>} />
        <div className="mt-3">
          <PoolPeriodPicker range={range} ym={ym} year={year} setRange={setRange} setYm={setYm} setYear={setYear} years={years} />
        </div>
        <Empty
          icon={<Folders className="w-10 h-10" />}
          title="暂无资产池变动"
          description={`${hint}没有资产变动记录；在「资产」→ 资产变动中记录后，会按该账户的「资金分配」占比自动归入各资产池。`}
        />
      </Card>
    )
  }

  return (
    <>
      <Card>
        <CardHeader title={`资产池变化 · ${RANGE_LABEL[range]}`} action={<span className="text-xs text-slate-500">{hint}</span>} />
        <div className="mt-3">
          <PoolPeriodPicker range={range} ym={ym} year={year} setRange={setRange} setYm={setYm} setYear={setYear} years={years} />
        </div>
        <p className="text-xs text-slate-400 mt-3 mb-3 leading-relaxed">
          期末余额 = 池当前分配总额；期间净变动 = 该期间资产变动记录（入金/出金/利息等）的净值归属；期初 = 期末 − 净变动（推算）。
          未在变动记录中指定资产池的部分，按该账户「资金分配」的现有占比自动归入相应资产池；账户尚未做任何分配时才会显示为「未关联资产池」。
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <MiniStat label="期末余额合计" value={maskAmount(formatCurrencyValue(totalEnd, cnyDef), hidden)} sub="全部资产池分配总额" tone="brand" />
          <MiniStat
            label="期间净变动"
            value={maskAmount(formatCurrencyValue(totalNetCny, cnyDef), hidden)}
            sub={`已关联至池 ${maskAmount(formatCurrencyValue(totalNet, cnyDef), hidden)}`}
            tone={totalNetCny >= 0 ? 'income' : 'expense'}
          />
          <MiniStat
            label="归入资产池笔数"
            value={`${linkedCount} 笔`}
            sub={unlinkedCount > 0 ? `另有 ${unlinkedCount} 笔未归入任何池` : '变动均已归入资产池'}
            tone="slate"
          />
        </div>
      </Card>

      <Card>
        <CardHeader title="各资产池期末余额" action={<span className="text-xs text-slate-500">共 {maskAmount(formatMoney(totalEnd), hidden)}</span>} />
        <CategoryPieChart data={pie} />
        <div className="mt-2 border-t border-slate-100 dark:border-slate-700 pt-3">
          <PoolBalanceBarChart data={pie} hidden={hidden} />
        </div>
      </Card>

      <Card>
        <CardHeader title="各资产池期间净变动" action={<span className="text-xs text-slate-500">{hint} · 点击可展开来源账户</span>} />
        <NetChangeDivergingList data={netBar} hidden={hidden} expandable />
      </Card>

      {acctBar.length > 0 && (
        <Card>
          <CardHeader title="各账户期间净变动" action={<span className="text-xs text-slate-500">{hint} · 变动来源账户</span>} />
          <NetChangeDivergingList data={acctBar} hidden={hidden} />
        </Card>
      )}

      {(unlinkedCount > 0 || missingCount > 0) && (
        <Card>
          <div className="text-xs text-slate-500 space-y-1">
            {unlinkedCount > 0 && (
              <p>尚未分配到任何资产池的变动：{unlinkedCount} 笔，净额 {hidden ? '••••' : formatMoney(unlinkedNet, { sign: true })}，未计入任何池。</p>
            )}
            {missingCount > 0 && <p>{missingCount} 笔变动因币种汇率未设置未计入。</p>}
          </div>
        </Card>
      )}
    </>
  )
}

export default PoolChangeCard
