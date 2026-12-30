import { useEffect, useMemo, useState } from 'react'
import { useParams } from 'react-router-dom'
import { Activity, BadgeDollarSign, ChevronLeft, ChevronRight, Home, ListChecks, PieChart, Wallet } from 'lucide-react'
import { Card, CardHeader } from '@/components/ui/Card'
import { supabase, isSupabaseConfigured } from '@/lib/supabase'
import { formatMoney } from '@/lib/format'
import { currencyRateToCny, formatCurrencyValue } from '@/lib/currencies'
import { activeAccounts, ASSET_CHANGE_TYPE_LABEL, currencyTotals, getAccountCurrentBalance, totalsByOwnerInCny } from '@/lib/assets'
import { poolSummaries } from '@/lib/pools'

const TABS = [
  ['home', '首页', Home],
  ['records', '收支', ListChecks],
  ['stats', '统计', PieChart],
  ['budget', '预算', BadgeDollarSign],
  ['assets', '资产', Wallet],
  ['changes', '资产变动', Activity],
]
const BUDGET_GROUPS = [
  ['housing', '住房', ['房租', '物业费', '水电煤', '话费网费']],
  ['travel', '旅游', ['旅游']],
  ['food', '餐饮', ['三餐', '零食']],
  ['transport', '交通', ['交通费', '八达通']],
  ['gifts', '人情往来', ['请客送礼', '发红包']],
  ['appearance', '个人形象', ['服饰', '护肤护理', '美妆']],
  ['home', '家居日用', ['家居家具', '日用品']],
  ['electronics', '电器数码', ['电器数码']],
  ['sports_health', '运动健康', ['运动', '健康']],
  ['leisure', '休闲娱乐', ['娱乐']],
  ['other', '其他', ['学习用品', '手续费', '其他']],
]
const readState = (payload, key) => {
  try {
    const raw = payload?.[key]
    const parsed = typeof raw === 'string' ? JSON.parse(raw || 'null') : raw
    return parsed?.state || parsed || {}
  } catch { return {} }
}
const readList = (payload, key, field) => {
  const state = readState(payload, key)
  return Array.isArray(state) ? state : Array.isArray(state[field]) ? state[field] : []
}
const dateOf = (item) => String(item?.date || item?.month || '').slice(0, 10)
// Accounting reports in the main app use transaction.month first, then fall back to date.
const monthOf = (item) => String(item?.month || item?.date || '').slice(0, 7)
const yearOf = (item) => monthOf(item).slice(0, 4)
const shiftMonth = (value, delta) => {
  const [year, month] = String(value || '').split('-').map(Number)
  const date = new Date(year || new Date().getFullYear(), (month || 1) - 1 + delta, 1)
  return date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0')
}
const changeMonthOf = (item) => String(item?.date || item?.month || '').slice(0, 7)
const amountOf = (item) => Number(item?.amount) || 0
const rateOf = (currencies, code) => currencyRateToCny(currencies, code || 'CNY')
const cnyOf = (item, currencies) => amountOf(item) * rateOf(currencies, item.currency || 'CNY')
const money = (amount, code) => code && code !== 'CNY'
  ? formatCurrencyValue(amount, { code, symbol: code, decimals: 2 })
  : formatMoney(amount)
const Progress = ({ value, max, color = 'bg-brand-500' }) => (
  <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-700 overflow-hidden">
    <div className={'h-full rounded-full ' + color} style={{ width: (max > 0 ? Math.min(100, Math.abs(value) / max * 100) : 0) + '%' }} />
  </div>
)
const ValueCard = ({ label, value, color }) => (
  <Card><p className="text-xs text-slate-500">{label}</p><strong className={'mt-1 block text-base tabular-nums ' + (color || '')}>{formatMoney(value)}</strong></Card>
)

export default function SharedLedger() {
  const { token } = useParams()
  const [payload, setPayload] = useState(null)
  const [message, setMessage] = useState('正在读取共享账本…')
  const [tab, setTab] = useState('home')
  const [year, setYear] = useState(String(new Date().getFullYear()))
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7))
  const [recordType, setRecordType] = useState('all')
  const [recordMonth, setRecordMonth] = useState('all')
  const [changeType, setChangeType] = useState('all')
  const [changeMonth, setChangeMonth] = useState('all')
  const [statsType, setStatsType] = useState('expense')

  useEffect(() => {
    setRecordMonth('all')
    setChangeMonth('all')
  }, [year])

  useEffect(() => {
    let active = true
    if (!isSupabaseConfigured) {
      setMessage('共享服务尚未配置')
      return () => { active = false }
    }
    supabase.rpc('read_shared_household', { raw_token: token }).then(({ data, error }) => {
      if (!active) return
      if (error || !data) { setMessage('此分享链接无效、已撤销或已过期'); return }
      setPayload(data)
      setMessage('')
    }).catch(() => active && setMessage('读取失败，请稍后重试'))
    return () => { active = false }
  }, [token])

  const data = useMemo(() => payload ? ({
    transactions: readList(payload, 'expense-app:transactions', 'transactions'),
    categories: readList(payload, 'expense-app:categories', 'categories'),
    budgets: readState(payload, 'expense-app:budgets'),
    assets: readList(payload, 'expense-app:assets', 'assets'),
    snapshots: readList(payload, 'expense-app:snapshots', 'snapshots'),
    changes: readList(payload, 'expense-app:asset-changes', 'records'),
    pools: readList(payload, 'expense-app:asset-pools', 'pools'),
    allocations: readList(payload, 'expense-app:asset-allocations', 'allocations'),
    currencies: readList(payload, 'expense-app:currencies', 'currencies'),
  }) : null, [payload])

  if (!data) return (
    <main className="min-h-screen bg-slate-50 dark:bg-slate-900 p-4 grid place-items-center">
      <Card className="max-w-md w-full text-center"><p className="text-sm text-slate-500">{message}</p></Card>
    </main>
  )

  const { transactions, categories, budgets, assets, snapshots, changes, pools, allocations, currencies } = data
  const accountMap = new Map(assets.map((account) => [account.id, account]))
  const categoryMap = new Map(categories.map((category) => [category.id, category]))
  const yearTx = transactions.filter((item) => yearOf(item) === year)
  const monthTx = transactions.filter((item) => monthOf(item) === month)
  const typeTx = (list, type) => list.filter((item) => item.type === type)
  const total = (list, type) => typeTx(list, type).reduce((sum, item) => sum + cnyOf(item, currencies), 0)
  const yearIncome = total(yearTx, 'income')
  const yearExpense = total(yearTx, 'expense')
  const monthIncome = total(monthTx, 'income')
  const monthExpense = total(monthTx, 'expense')
  const years = [...new Set(transactions.map(yearOf).filter((value) => /^\d{4}$/.test(value)))].sort((a, b) => b.localeCompare(a))
  if (!years.includes(year)) years.unshift(year)

  const assetAccounts = activeAccounts(assets).map((account) => ({
    ...account,
    currentBalance: getAccountCurrentBalance(account, snapshots, changes),
  })).sort((a, b) => b.currentBalance * rateOf(currencies, b.currency) - a.currentBalance * rateOf(currencies, a.currency))
  const currencyRows = currencyTotals(assets, snapshots, changes)
    .sort((a, b) => Math.abs(b.total * rateOf(currencies, b.code)) - Math.abs(a.total * rateOf(currencies, a.code)))
  const ownerTotals = totalsByOwnerInCny(assets, snapshots, changes, currencies)
  const poolsSummary = poolSummaries(pools, allocations, assets, snapshots, changes, currencies).sort((a, b) => b.totalCny - a.totalCny)

  const recordMonths = [...new Set(transactions.map(monthOf).filter((value) => value.startsWith(year)))].sort((a, b) => b.localeCompare(a))
  const recordRows = yearTx.filter((item) => (recordType === 'all' || item.type === recordType) && (recordMonth === 'all' || monthOf(item) === recordMonth))
    .slice().sort((a, b) => dateOf(b).localeCompare(dateOf(a)) || (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0))
  const mappedIds = new Set(BUDGET_GROUPS.flatMap(([, , names]) =>
    categories.filter((category) => category.type === 'expense' && names.includes(category.name)).map((category) => category.id)
  ))
  const budget = budgets.annualBudgets?.[year] || { total: 0, categories: {} }
  const actualFor = (names) => yearTx.filter((item) => item.type === 'expense' && names.includes(categoryMap.get(item.categoryId)?.name))
    .reduce((sum, item) => sum + cnyOf(item, currencies), 0)
  const budgetRows = BUDGET_GROUPS.map(([key, label, names]) => ({
    key, label, budget: Number(budget.categories?.[key]) || 0, actual: actualFor(names),
  }))
  budgetRows.push({
    key: 'flexible',
    label: '弹性预算',
    budget: Number(budget.categories?.flexible) || 0,
    actual: yearTx.filter((item) => item.type === 'expense' && !mappedIds.has(item.categoryId))
      .reduce((sum, item) => sum + cnyOf(item, currencies), 0),
  })
  const budgetTotal = budgetRows.reduce((sum, row) => sum + row.budget, 0)
  const budgetActual = budgetRows.reduce((sum, row) => sum + row.actual, 0)
  const statsRows = [...typeTx(yearTx, statsType).reduce((map, item) => {
    const category = categoryMap.get(item.categoryId)
    const id = category?.id || 'other'
    const row = map.get(id) || { id, label: category?.name || '未分类', amount: 0 }
    row.amount += cnyOf(item, currencies)
    map.set(id, row)
    return map
  }, new Map()).values()].sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount))
  const statsTotal = statsRows.reduce((sum, row) => sum + Math.abs(row.amount), 0)
  const monthly = Array.from({ length: 12 }, (_, index) => {
    const value = year + '-' + String(index + 1).padStart(2, '0')
    const rows = transactions.filter((item) => monthOf(item) === value)
    return { month: value.slice(5), income: total(rows, 'income'), expense: total(rows, 'expense') }
  })
  const monthlyMax = Math.max(1, ...monthly.flatMap((row) => [row.income, row.expense]))
  const changeMonths = [...new Set(changes.map(changeMonthOf).filter((value) => value.startsWith(year)))].sort((a, b) => b.localeCompare(a))
  const filteredChanges = changes.filter((item) => changeMonthOf(item).startsWith(year) &&
    (changeMonth === 'all' || changeMonthOf(item) === changeMonth) &&
    (changeType === 'all' || item.type === changeType))
  const sortedChanges = filteredChanges.slice().sort((a, b) =>
    String(b.date || b.month || '').localeCompare(String(a.date || a.month || '')) ||
    (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0)
  )
  const title = TABS.find(([id]) => id === tab)?.[1] || '首页'

  return (
    <main className="min-h-screen bg-slate-50 dark:bg-slate-900 pb-20">
      <header className="sticky top-0 z-20 border-b border-slate-100 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 backdrop-blur">
        <div className="max-w-2xl mx-auto px-4 h-14 flex items-center justify-between">
          <h1 className="font-semibold">{title}</h1><span className="text-[11px] text-slate-500">家庭账本 · 只读</span>
        </div>
      </header>
      <div className="max-w-2xl mx-auto px-4 py-4 space-y-4">
        <div className="flex items-center justify-between">
          <div><h2 className="text-lg font-semibold">家庭账本</h2><p className="text-xs text-slate-500">此页面仅供查看</p></div>
          <label className="flex items-center gap-2 text-xs text-slate-500">年度
            <select className="input-base w-auto !h-9" value={year} onChange={(event) => setYear(event.target.value)}>
              {years.map((value) => <option key={value} value={value}>{value} 年</option>)}
            </select>
          </label>
        </div>

        {tab === 'home' && <div className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs text-slate-500">本月收支</span>
            <div className="flex items-center gap-1">
              <button type="button" aria-label="上个月" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800" onClick={() => setMonth((value) => shiftMonth(value, -1))}><ChevronLeft className="h-4 w-4" /></button>
              <select className="input-base w-auto !h-9" value={month} onChange={(event) => setMonth(event.target.value)}>
                {[...new Set([month, ...transactions.map(monthOf).filter(Boolean), new Date().toISOString().slice(0, 7)])].sort((a, b) => b.localeCompare(a)).map((value) => <option key={value} value={value}>{value}</option>)}
              </select>
              <button type="button" aria-label="下个月" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800" onClick={() => setMonth((value) => shiftMonth(value, 1))}><ChevronRight className="h-4 w-4" /></button>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <ValueCard label="本月收入" value={monthIncome} color="text-income" />
            <ValueCard label="本月支出" value={monthExpense} color="text-expense" />
            <ValueCard label="本月结余" value={monthIncome - monthExpense} />
          </div>
          <Card><CardHeader title={year + ' 年预算'} />
            <div className="grid grid-cols-3 gap-2 text-center text-xs">
              <div>年度预算<strong className="block text-sm">{formatMoney(budgetTotal)}</strong></div>
              <div>实际支出<strong className="block text-sm">{formatMoney(budgetActual)}</strong></div>
              <div>剩余预算<strong className="block text-sm">{formatMoney(budgetTotal - budgetActual)}</strong></div>
            </div>
            <div className="mt-3"><Progress value={budgetActual} max={budgetTotal} /></div>
          </Card>
          <Card><CardHeader title="家庭资产" action={<span className="text-xs text-slate-500">{assetAccounts.length} 个账户 · {poolsSummary.length} 个资产池</span>} />
            <strong className="text-xl">{formatMoney(ownerTotals.family)}</strong>
            <div className="mt-3 grid grid-cols-2 gap-2">{currencyRows.map((row) => <div key={row.code} className="rounded-lg bg-slate-50 dark:bg-slate-800 p-2 text-xs"><b>{row.code}</b><span className="float-right">{money(row.total, row.code)}</span></div>)}</div>
          </Card>
          <Card><CardHeader title={year + ' 年收入与支出'} />
            <div className="grid grid-cols-2 gap-2"><div className="rounded-lg bg-income-soft p-3 text-income">收入<strong className="block">{formatMoney(yearIncome)}</strong></div><div className="rounded-lg bg-expense-soft p-3 text-expense">支出<strong className="block">{formatMoney(yearExpense)}</strong></div></div>
          </Card>
        </div>}

        {tab === 'records' && <div className="space-y-3">
          <Card className="!p-3"><div className="grid grid-cols-2 gap-2">
            <select className="input-base !h-9" value={recordMonth} onChange={(event) => setRecordMonth(event.target.value)}>
              <option value="all">全年</option>{recordMonths.map((value) => <option key={value} value={value}>{value}</option>)}
            </select>
            <select className="input-base !h-9" value={recordType} onChange={(event) => setRecordType(event.target.value)}>
              <option value="all">全部类型</option><option value="expense">支出</option><option value="income">收入</option><option value="transfer">转账</option>
            </select>
            <span className="col-span-2 self-center text-right text-xs text-slate-500">{recordRows.length} 笔记录 · {recordMonth === 'all' ? year + ' 年' : recordMonth}</span>
          </div></Card>
          <Card><CardHeader title={year + ' 年记账记录（' + recordRows.length + '）'} />
            <div className="divide-y divide-slate-100 dark:divide-slate-700">{recordRows.map((item) => {
              const category = categoryMap.get(item.categoryId)
              const account = accountMap.get(item.accountId)
              const code = item.currency || account?.currency || 'CNY'
              const isIncome = item.type === 'income'
              const label = isIncome ? '收入' : item.type === 'expense' ? '支出' : '转账'
              return <div key={item.id} className="py-3 flex justify-between gap-3 text-xs">
                <div className="min-w-0"><strong className="block truncate">{category?.name || label}{item.note ? ' · ' + item.note : ''}</strong><span className="mt-1 block text-slate-400">{dateOf(item)} · {code}{account?.name ? ' · ' + account.name : ''}</span></div>
                <strong className={'shrink-0 ' + (isIncome ? 'text-income' : item.type === 'expense' ? 'text-expense' : 'text-slate-500')}>{isIncome ? '+' : item.type === 'expense' ? (amountOf(item) < 0 ? '+' : '−') : ''}{money(Math.abs(amountOf(item)), code)}</strong>
              </div>
            })}{!recordRows.length && <p className="py-8 text-center text-sm text-slate-400">此年度暂无记录</p>}</div>
          </Card>
        </div>}

        {tab === 'stats' && <div className="space-y-4">
          <Card><CardHeader title={year + ' 年收支统计'} />
            <div className="grid grid-cols-2 gap-2"><ValueCard label="收入" value={yearIncome} color="text-income" /><ValueCard label="支出" value={yearExpense} color="text-expense" /></div>
          </Card>
          <Card><CardHeader title="各月份趋势" /><div className="space-y-3">{monthly.map((row) => <div key={row.month} className="space-y-1.5 text-xs"><div className="flex justify-between text-slate-500"><span>{row.month} 月</span><span className="text-income">收入 {formatMoney(row.income)}</span><span className="text-expense">支出 {formatMoney(row.expense)}</span></div><Progress value={row.income} max={monthlyMax} color="bg-emerald-500" /><Progress value={row.expense} max={monthlyMax} color="bg-red-500" /></div>)}</div><p className="mt-3 text-[11px] text-slate-400">金额按交易归属月份统计，绿色为收入，红色为支出</p></Card>
          <Card><CardHeader title={statsType === 'expense' ? '支出分类' : '收入分类'} action={<select className="input-base w-auto !h-8 !text-xs" value={statsType} onChange={(event) => setStatsType(event.target.value)}><option value="expense">支出</option><option value="income">收入</option></select>} />
            <div className="space-y-3">{statsRows.map((row) => <div key={row.id}><div className="mb-1 flex justify-between text-xs"><span>{row.label}</span><strong>{formatMoney(row.amount)}</strong></div><Progress value={row.amount} max={statsTotal} color={statsType === 'income' ? 'bg-emerald-500' : 'bg-red-500'} /></div>)}</div>
          </Card>
        </div>}

        {tab === 'budget' && <div className="space-y-4">
          <Card><CardHeader title={year + ' 年预算总览'} /><div className="grid grid-cols-3 gap-2 text-center text-xs"><div>预算总额<strong className="block">{formatMoney(budgetTotal)}</strong></div><div>实际支出<strong className="block">{formatMoney(budgetActual)}</strong></div><div>剩余预算<strong className="block">{formatMoney(budgetTotal - budgetActual)}</strong></div></div><div className="mt-3"><Progress value={budgetActual} max={budgetTotal} color={budgetActual >= budgetTotal ? 'bg-expense' : 'bg-brand-500'} /></div></Card>
          <Card><CardHeader title="分类预算与实际支出" /><div className="divide-y divide-slate-100 dark:divide-slate-700">{budgetRows.map((row) => <div key={row.key} className="py-3 space-y-2"><div className="flex justify-between gap-2 text-sm"><strong>{row.label}</strong><span>{formatMoney(row.actual)} / {formatMoney(row.budget)}</span></div><div className="flex justify-between text-[11px] text-slate-400"><span>剩余 {formatMoney(row.budget - row.actual)}</span><span>{row.budget > 0 ? (row.actual / row.budget * 100).toFixed(1) + '%' : '—'}</span></div><Progress value={row.actual} max={row.budget} color={row.actual >= row.budget ? 'bg-expense' : 'bg-brand-500'} /></div>)}</div></Card>
        </div>}

        {tab === 'assets' && <div className="space-y-4">
          <Card><CardHeader title="家庭总资产" action={<span className="text-xs text-slate-500">{assetAccounts.length} 个账户</span>} /><strong className="text-xl">{formatMoney(ownerTotals.family)}</strong><p className="text-[11px] text-slate-400">折合人民币</p><div className="mt-3 space-y-2">{currencyRows.map((row) => <div key={row.code} className="flex justify-between text-xs"><span>{row.code}</span><strong>{money(row.total, row.code)} {rateOf(currencies, row.code) > 0 ? '≈ ' + formatMoney(row.total * rateOf(currencies, row.code)) : ''}</strong></div>)}</div></Card>
          <Card><CardHeader title={'按账户（' + assetAccounts.length + '）'} /><div className="divide-y divide-slate-100 dark:divide-slate-700">{assetAccounts.map((account) => <div key={account.id} className="py-2.5 flex justify-between gap-3 text-xs"><div><strong>{account.name}</strong><div className="text-slate-400 mt-0.5">{account.ownerId ? account.ownerId.toUpperCase() + ' · ' : ''}{account.currency || 'CNY'}{account.riskLevel ? ' · ' + account.riskLevel : ''}</div></div><strong>{money(account.currentBalance, account.currency || 'CNY')}</strong></div>)}</div></Card>
          <Card><CardHeader title={'按用途 · 资产池（' + poolsSummary.length + '）'} /><div className="divide-y divide-slate-100 dark:divide-slate-700">{poolsSummary.map((item) => <div key={item.pool.id} className="py-2.5 flex justify-between gap-3 text-xs"><div><strong>{item.pool.name}</strong><div className="text-slate-400 mt-0.5">{item.accountCount} 个账户{item.pool.riskLevel ? ' · ' + item.pool.riskLevel : ''}</div></div><strong>{formatMoney(item.totalCny)}</strong></div>)}</div></Card>
        </div>}

        {tab === 'changes' && <div className="space-y-3">
          <Card className="!p-3"><div className="grid grid-cols-2 gap-2">
            <select className="input-base !h-9" value={changeMonth} onChange={(event) => setChangeMonth(event.target.value)}>
              <option value="all">全年</option>{changeMonths.map((value) => <option key={value} value={value}>{value}</option>)}
            </select>
            <select className="input-base !h-9" value={changeType} onChange={(event) => setChangeType(event.target.value)}>
              <option value="all">全部类型</option><option value="deposit">入金</option><option value="withdraw">出金</option><option value="interest">利息</option><option value="market">市场盈亏</option><option value="fx">汇率变化</option><option value="other">其他</option>
            </select>
          </div></Card>
          <Card><CardHeader title={'资产变动记录（' + sortedChanges.length + '）'} /><div className="divide-y divide-slate-100 dark:divide-slate-700">{sortedChanges.map((item) => {
          const account = accountMap.get(item.accountId)
          const code = item.currency || account?.currency || 'CNY'
          const amount = amountOf(item)
          const poolNames = (item.pools || []).map((part) => pools.find((pool) => pool.id === part.poolId)?.name).filter(Boolean)
          return <div key={item.id} className="py-3 flex justify-between gap-3 text-xs"><div className="min-w-0"><strong className="block truncate">{account?.name || '已删除账户'} · {ASSET_CHANGE_TYPE_LABEL[item.type] || '其他'}{item.note ? ' · ' + item.note : ''}</strong><span className="mt-1 block text-slate-400">{item.date || item.month || '未记录日期'} · {code}{poolNames.length ? ' · ' + poolNames.join('、') : ''}</span></div><strong className={'shrink-0 ' + (amount >= 0 ? 'text-income' : 'text-expense')}>{amount >= 0 ? '+' : '−'}{money(Math.abs(amount), code)}</strong></div>
        })}{!sortedChanges.length && <p className="py-8 text-center text-sm text-slate-400">该年度/月份暂无资产变动记录</p>}</div></Card>
        </div>}
      </div>

      <nav className="fixed bottom-0 inset-x-0 z-30 border-t border-slate-100 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur pb-[env(safe-area-inset-bottom)]">
        <div className="max-w-2xl mx-auto grid grid-cols-6">{TABS.map(([id, label, Icon]) => <button key={id} type="button" onClick={() => setTab(id)} className={'flex flex-col items-center justify-center gap-1 py-2.5 text-[10px] ' + (tab === id ? 'text-brand-600 dark:text-brand-400' : 'text-slate-500 dark:text-slate-400')}><Icon className="h-5 w-5" /><span>{label}</span></button>)}</div>
      </nav>
    </main>
  )
}
