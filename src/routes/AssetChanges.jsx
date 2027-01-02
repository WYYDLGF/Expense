import { useState, useMemo, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { Search, Plus, Inbox, ArrowUpDown, Trash2, Edit3, X, ArrowUpRight, ArrowDownRight, ArrowLeftRight, Filter } from 'lucide-react'
import { Card } from '@/components/ui/Card'
import Button from '@/components/ui/Button'
import Input from '@/components/ui/Input'
import Empty from '@/components/ui/Empty'
import Select from '@/components/ui/Select'
import ConfirmDialog from '@/components/ui/ConfirmDialog'
import TransferModal from '@/components/assets/TransferModal'
import AccountPicker from '@/components/assets/AccountPicker'
import { AmountInput, computeAmount } from '@/components/transaction/AmountInput'
import useAssetChangeStore from '@/store/useAssetChangeStore'
import useAssetStore from '@/store/useAssetStore'
import usePoolStore from '@/store/usePoolStore'
import useAllocationStore from '@/store/useAllocationStore'
import useSnapshotStore from '@/store/useSnapshotStore'
import useCurrencyStore from '@/store/useCurrencyStore'
import usePrivacyStore, { maskAmount } from '@/store/usePrivacyStore'
import { currencyByCode, formatCurrencyValue, formatCurrencyPrecise, currencyRateToCny } from '@/lib/currencies'
import { MONTH_LABEL, CURRENT_MONTH, TODAY } from '@/lib/date'
import { activeAccounts, getAccountCurrentBalance, ASSET_CHANGE_TYPES } from '@/lib/assets'
import { sortedPools, allocatedForAccount, accountAllocationBreakdown } from '@/lib/pools'

const SORT_OPTIONS = [
  { value: 'created_desc', label: '按录入时间 ↓' },
  { value: 'created_asc',  label: '按录入时间 ↑' },
  { value: 'amount_desc',  label: '按金额 ↓' },
  { value: 'amount_asc',   label: '按金额 ↑' },
  { value: 'date_desc',    label: '按日期 ↓' },
  { value: 'date_asc',     label: '按日期 ↑' },
]

const TYPE_LABEL = {
  all: '全部',
  transfer: '转账',
  deposit: '入金',
  withdraw: '出金',
  interest: '利息',
  market: '市场盈亏',
  fx: '汇率变化',
  other: '其他',
}

export const AssetChanges = () => {
  const navigate = useNavigate()
  const hidden = usePrivacyStore((s) => s.hidden)
  const { records, removeRecord, removeTransfer, addRecord, updateRecord } = useAssetChangeStore()
  const accounts = useAssetStore((s) => s.assets)
  const pools = usePoolStore((s) => s.pools)
  const currencies = useCurrencyStore((s) => s.currencies)
  const cnyDef = currencyByCode(currencies, 'CNY') || { code: 'CNY', symbol: '¥', decimals: 2 }

  const accountOptions = [{ value: '', label: '全部账户' }, ...(accounts || []).map((a) => ({
    value: a.id,
    label: `${a.name} · ${a.currency || 'CNY'}${a.ownerId ? ` · ${a.ownerId.toUpperCase()}` : ''}`,
  }))]

  const FILTER_KEY = 'expense-app:asset-changes-filters'
  const savedFilters = useMemo(() => {
    try {
      return JSON.parse(sessionStorage.getItem(FILTER_KEY) || '{}') || {}
    } catch {
      return {}
    }
  }, [])
  const [type, setType] = useState(() => savedFilters.type || 'all')
  const [accountId, setAccountId] = useState(() => savedFilters.accountId || '')
  const [keyword, setKeyword] = useState(() => savedFilters.keyword || '')
  const [month, setMonth] = useState(() => savedFilters.month || '')
  const [sort, setSort] = useState(() => savedFilters.sort || 'created_desc')

  useEffect(() => {
    try {
      sessionStorage.setItem(FILTER_KEY, JSON.stringify({ type, accountId, keyword, month, sort }))
    } catch {
      // ignore storage quota errors
    }
  }, [type, accountId, keyword, month, sort])

  const hasActiveFilter = type !== 'all' || !!accountId || !!keyword.trim() || !!month || sort !== 'created_desc'
  const resetFilters = () => {
    setType('all')
    setAccountId('')
    setKeyword('')
    setMonth('')
    setSort('created_desc')
  }
  const [confirmDel, setConfirmDel] = useState(null)
  const [forceDel, setForceDel] = useState(null)
  const [form, setForm] = useState(null)
  const [transferModal, setTransferModal] = useState(null)

  const months = useMemo(() => {
    const s = new Set(records.map((r) => (r.date || (r.month ? `${r.month}-01` : '')).slice(0, 7)))
    s.add(CURRENT_MONTH())
    return Array.from(s).sort((a, b) => b.localeCompare(a))
  }, [records])

  const monthOf = (r) => (r.date || (r.month ? `${r.month}-01` : '')).slice(0, 7)
  const recCny = (r) => {
    const acc = accounts?.find((a) => a.id === r.accountId)
    const code = String(acc?.currency || r.currency || 'CNY').toUpperCase()
    const rate = currencyRateToCny(currencies, code)
    return Math.round((Number(r.amount) || 0) * rate * 100) / 100
  }

  const pairLegsById = useMemo(() => {
    const m = new Map()
    records.forEach((r) => {
      if (r.transferId) {
        if (!m.has(r.transferId)) m.set(r.transferId, [])
        m.get(r.transferId).push(r)
      }
    })
    return m
  }, [records])

  const mergedRecords = useMemo(() => {
    const merged = []
    const seen = new Set()
    ;[...records]
      .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))
      .forEach((r) => {
        if (r.transferId) {
          if (seen.has(r.transferId)) return
          seen.add(r.transferId)
          const legs = pairLegsById.get(r.transferId)
          const out = legs.find((l) => l.leg === 'out') || legs[0]
          const inn = legs.find((l) => l.leg === 'in')
          merged.push({
            id: r.transferId,
            isTransfer: true,
            date: out.date,
            createdAt: out.createdAt || 0,
            note: out.note || inn?.note || '',
            fromId: out.accountId,
            toId: inn?.accountId,
            outAmount: Number(out.amount),
            outCurrency: out.currency,
            inAmount: Number(inn?.amount || 0),
            inCurrency: inn?.currency || out.currency,
            outPools: out.pools,
            inPools: inn?.pools,
          })
        } else {
          merged.push(r)
        }
      })
    return merged
  }, [records, pairLegsById])

  const filtered = useMemo(() => {
    return mergedRecords.filter((r) => {
      const recordType = r.isTransfer ? 'transfer' : r.type
      if (type !== 'all' && recordType !== type) return false
      if (accountId) {
        if (r.isTransfer) {
          if (r.fromId !== accountId && r.toId !== accountId) return false
        } else {
          if (r.accountId !== accountId) return false
        }
      }
      if (keyword) {
        const q = keyword.toLowerCase()
        const note = (r.note || '').toLowerCase()
        const fromName = r.isTransfer ? (accounts?.find((a) => a.id === r.fromId)?.name || '').toLowerCase() : ''
        const toName = r.isTransfer ? (accounts?.find((a) => a.id === r.toId)?.name || '').toLowerCase() : ''
        const accName = r.isTransfer ? '' : (accounts?.find((a) => a.id === r.accountId)?.name || '').toLowerCase()
        if (!note.includes(q) && !fromName.includes(q) && !toName.includes(q) && !accName.includes(q)) return false
      }
      if (month && monthOf(r) !== month) return false
      return true
    })
  }, [mergedRecords, type, accountId, keyword, month, accounts])

  const sorted = useMemo(() => {
    const arr = [...filtered]
    switch (sort) {
      case 'amount_desc': return arr.sort((a, b) => {
        const va = a.isTransfer ? Math.abs(a.outAmount) : Math.abs(Number(a.amount) || 0)
        const vb = b.isTransfer ? Math.abs(b.outAmount) : Math.abs(Number(b.amount) || 0)
        return vb - va
      })
      case 'amount_asc':  return arr.sort((a, b) => {
        const va = a.isTransfer ? Math.abs(a.outAmount) : Math.abs(Number(a.amount) || 0)
        const vb = b.isTransfer ? Math.abs(b.outAmount) : Math.abs(Number(b.amount) || 0)
        return va - vb
      })
      case 'date_desc':    return arr.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))
      case 'date_asc':     return arr.sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')))
      case 'created_asc':  return arr.sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0))
      default:             return arr.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
    }
  }, [filtered, sort])

  const summary = useMemo(() => {
    let transferCount = 0
    let inflowCny = 0
    let outflowCny = 0
    filtered.forEach((r) => {
      if (r.isTransfer) {
        transferCount += 1
      } else {
        const cny = recCny(r)
        if (cny >= 0) inflowCny += cny
        else outflowCny += Math.abs(cny)
      }
    })
    return {
      total: filtered.length,
      transferCount,
      inflowCny: Math.round(inflowCny * 100) / 100,
      outflowCny: Math.round(outflowCny * 100) / 100,
      netCny: Math.round((inflowCny - outflowCny) * 100) / 100,
    }
  }, [filtered, accounts, currencies])

  const remove = (r) => {
    if (r.isTransfer) {
      setConfirmDel({ id: r.id, isTransfer: true })
    } else {
      setConfirmDel({ id: r.id, isTransfer: false })
    }
  }

  const actives = activeAccounts(accounts)
  const allocations = useAllocationStore((s) => s.allocations)
  const snapshots = useSnapshotStore((s) => s.snapshots)
  const accountById = new Map((accounts || []).map((a) => [a.id, a]))
  const accountCurrencyDef = (account, currencies, fallbackCode = 'CNY') =>
    currencyByCode(currencies, account?.currency) || {
      code: account?.currency || fallbackCode,
      symbol: account?.currency || fallbackCode,
      decimals: 2,
    }

  const FORM_EMPTY = { accountId: '', date: TODAY(), type: 'deposit', sign: 1, amount: '', balanceAfter: '', note: '', poolRows: [{ poolId: '', amount: '' }] }

  const startCreate = () => {
    setForm({ mode: 'create', ...FORM_EMPTY })
  }

  const startEdit = (r) => {
    const poolsList = r.pools || []
    setForm({
      mode: 'edit',
      saving: r,
      accountId: r.accountId,
      date: r.date || CURRENT_MONTH() + '-01',
      type: r.type || 'other',
      sign: Number(r.amount) >= 0 ? 1 : -1,
      amount: String(Math.abs(Number(r.amount))),
      balanceAfter: String(getAccountCurrentBalance(accountById.get(r.accountId), snapshots, records)),
      note: r.note || '',
      poolRows: poolsList.length
        ? poolsList.map((p) => ({ poolId: p.poolId, amount: String(Math.abs(Number(p.amount) || 0)) }))
        : [{ poolId: '', amount: '' }],
      error: '',
    })
  }

  const setF = (patch) => setForm((f) => ({ ...f, ...patch }))

  const setPoolRow = (idx, patch) =>
    setForm((f) => ({
      ...f,
      poolRows: f.poolRows.map((row, i) => (i === idx ? { ...row, ...patch } : row)),
    }))

  const addPoolRow = () => setForm((f) => ({ ...f, poolRows: [...f.poolRows, { poolId: '', amount: '' }] }))

  const removePoolRow = (idx) =>
    setForm((f) => ({ ...f, poolRows: f.poolRows.filter((_, i) => i !== idx) }))

  const fillRemaining = () => {
    const remainingAbs = poolRemainingAbs
    if (remainingAbs <= 0.005) return
    setForm((f) => {
      const target = f.poolRows.findIndex((r) => r.poolId && !Number(r.amount))
      if (target < 0) return f
      const rows = f.poolRows.map((row, i) =>
        i === target ? { ...row, amount: String(Math.round(remainingAbs * 100) / 100) } : row
      )
      return { ...f, poolRows: rows }
    })
  }

  const save = () => {
    const f = form
    if (!f) return
    if (!f.accountId) return setF({ error: '请选择账户' })
    const targetBalance = computeAmount(f.balanceAfter)
    if (targetBalance == null || targetBalance < 0) return setF({ error: '请输入正确的变动后余额' })
    if (!f.date) return setF({ error: '请选择日期' })
    const acc = accountById.get(f.accountId)
    const currentBalance = getAccountCurrentBalance(acc, snapshots, records)
    const baseBalance = f.mode === 'edit' ? currentBalance - Number(f.saving.amount || 0) : currentBalance
    const delta = Math.round((targetBalance - baseBalance) * 100) / 100
    if (Math.abs(delta) < 0.005) return setF({ error: '变动后余额与当前余额相同，无需记录' })
    const poolRows = (f.poolRows || [])
      .filter((row) => row.poolId && Number(row.amount))
      .map((row) => ({ poolId: row.poolId, amount: Math.abs(Number(row.amount) || 0) }))
    const payload = {
      accountId: f.accountId,
      date: f.date,
      type: f.type,
      amount: delta,
      note: f.note.trim(),
      pools: poolRows,
      currency: acc?.currency || 'CNY',
    }
    const res = f.mode === 'edit' ? updateRecord(f.saving.id, payload) : addRecord(payload)
    if (!res.ok) {
      setF({ error: res.error || '保存失败，请重试' })
      return
    }
    setForm(null)
  }

  const linkedAccount = form?.accountId ? accountById.get(form.accountId) || null : null
  const linkedCur = form?.accountId ? accountCurrencyDef(accountById.get(form.accountId), currencies) : null
  const linkedAccountCurDef = linkedCur || accountCurrencyDef(null, currencies)
  const linkedBalance = linkedAccount ? getAccountCurrentBalance(linkedAccount, snapshots, records) : 0
  const linkedAllocated = linkedAccount ? allocatedForAccount(linkedAccount.id, allocations) : 0
  const linkedBreakdown = linkedAccount ? accountAllocationBreakdown(linkedAccount.id, allocations, pools) : []

  const poolFilledAbs = (form?.poolRows || []).reduce(
    (s, row) => (row.poolId ? s + Math.abs(Number(row.amount) || 0) : s),
    0
  )
  const poolChangeAbs = Math.abs(computeAmount(form?.amount) || 0)
  const poolRemainingAbs = Math.round((poolChangeAbs - poolFilledAbs) * 100) / 100
  const poolOverfilled = -poolRemainingAbs > 0.005
  const poolUsedRows = (form?.poolRows || []).filter((r) => r.poolId && Number(r.amount))
  const poolFillableRow = (form?.poolRows || []).some((r) => r.poolId && !Number(r.amount))
  const selectablePools = sortedPools(pools).filter(
    (p) => !(form?.poolRows || []).some((r) => r.poolId === p.id && Number(r.amount))
  )

  return (
    <>
      <div className="space-y-4">
        {/* 筛选与操作栏 */}
        <Card className="!p-4 space-y-3">
          <div className="flex flex-col lg:flex-row gap-2.5">
            <div className="flex-1 min-w-0">
              <Input
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                placeholder="搜索备注、账户名称…"
                leftIcon={<Search className="w-4 h-4" />}
              />
            </div>
            <div className="grid grid-cols-2 gap-2 shrink-0 lg:w-64">
              <Button
                size="sm"
                variant="primary"
                className="w-full justify-center whitespace-nowrap"
                leftIcon={<ArrowLeftRight className="w-3.5 h-3.5 shrink-0" />}
                onClick={() => setTransferModal({})}
              >
                转账
              </Button>
              <Button
                size="sm"
                variant="income"
                className="w-full justify-center whitespace-nowrap"
                leftIcon={<Plus className="w-4 h-4 shrink-0" />}
                onClick={startCreate}
              >
                记一笔变动
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-3 lg:grid-cols-12 gap-1.5 sm:gap-2.5 items-center">
            <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-stone-100 dark:bg-slate-800/80 col-span-3 lg:col-span-4">
              {['all', 'transfer', 'deposit', 'withdraw'].map((t) => (
                <button
                  key={t}
                  onClick={() => setType(t)}
                  className={`h-8 rounded-lg text-xs font-medium transition whitespace-nowrap ${
                    type === t
                      ? 'bg-white dark:bg-slate-700 text-brand-700 dark:text-brand-100 shadow-soft'
                      : 'text-stone-500 dark:text-slate-400 hover:text-stone-700 dark:hover:text-slate-200'
                  }`}
                >
                  {TYPE_LABEL[t] || t}
                </button>
              ))}
            </div>
            <div className="col-span-1 lg:col-span-2 min-w-0">
              <Select
                value={month}
                onChange={setMonth}
                placeholder="全部月份"
                options={[{ value: '', label: '全部月份' }, ...months.map((m) => ({ value: m, label: MONTH_LABEL(m) }))]}
                className="!h-9 !text-xs"
              />
            </div>
            <div className="col-span-1 lg:col-span-3 min-w-0">
              <Select
                value={accountId}
                onChange={setAccountId}
                placeholder="全部账户"
                options={accountOptions}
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
                <Button size="sm" variant="ghost" className="!h-9 shrink-0 text-xs text-stone-500 whitespace-nowrap" onClick={resetFilters}>
                  清空
                </Button>
              )}
            </div>
          </div>
        </Card>

        {/* 当前筛选汇总条 */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="card !p-3.5">
            <div className="text-[11px] font-medium text-stone-500 dark:text-slate-400 flex items-center gap-1.5">
              <Filter className="w-3.5 h-3.5 text-brand-600 dark:text-brand-300" />
              当前筛选笔数
            </div>
            <div className="mt-1.5 text-lg font-semibold tabular-nums text-stone-900 dark:text-slate-100">
              {summary.total} <span className="text-xs font-normal text-stone-400">笔（含转账 {summary.transferCount}）</span>
            </div>
          </div>
          <div className="card !p-3.5">
            <div className="text-[11px] font-medium text-stone-500 dark:text-slate-400">非转账增加（≈ CNY）</div>
            <div className="mt-1.5 text-lg font-semibold tabular-nums text-income">
              +{maskAmount(formatCurrencyValue(summary.inflowCny, cnyDef), hidden)}
            </div>
          </div>
          <div className="card !p-3.5">
            <div className="text-[11px] font-medium text-stone-500 dark:text-slate-400">非转账减少（≈ CNY）</div>
            <div className="mt-1.5 text-lg font-semibold tabular-nums text-expense">
              −{maskAmount(formatCurrencyValue(summary.outflowCny, cnyDef), hidden)}
            </div>
          </div>
          <div className="card !p-3.5">
            <div className="text-[11px] font-medium text-stone-500 dark:text-slate-400">净变动（≈ CNY）</div>
            <div className={`mt-1.5 text-lg font-semibold tabular-nums ${summary.netCny >= 0 ? 'text-brand-700 dark:text-brand-100' : 'text-expense'}`}>
              {summary.netCny >= 0 ? '+' : ''}{maskAmount(formatCurrencyValue(summary.netCny, cnyDef), hidden)}
            </div>
          </div>
        </div>

        {/* 记录列表 */}
        {sorted.length === 0 ? (
          <Empty
            icon={<Inbox className="w-12 h-12" />}
            title="没有找到记录"
            description="尝试调整筛选条件，或在「资产」页点击「记一笔变动」"
            action={
              <Button onClick={() => navigate('/assets')} leftIcon={<Plus className="w-4 h-4" />}>
                回资产页
              </Button>
            }
          />
        ) : (
          <div className="card !p-0 overflow-hidden">
            <div className="divide-y divide-stone-100 dark:divide-slate-800/80 max-h-[calc(100vh-300px)] lg:max-h-none overflow-auto">
              {sorted.map((r) => {
                const curDef = currencyByCode(currencies, r.isTransfer ? r.outCurrency : r.currency) || { code: r.isTransfer ? r.outCurrency : r.currency, symbol: r.isTransfer ? r.outCurrency : r.currency, decimals: 2 }
                if (r.isTransfer) {
                  const fromAcc = accounts?.find((a) => a.id === r.fromId)
                  const toAcc = accounts?.find((a) => a.id === r.toId)
                  const fromCur = currencyByCode(currencies, r.outCurrency) || { code: r.outCurrency, symbol: r.outCurrency, decimals: 2 }
                  const toCur = currencyByCode(currencies, r.inCurrency) || { code: r.inCurrency, symbol: r.inCurrency, decimals: 2 }
                  return (
                    <div key={r.id} className="flex items-center gap-3 px-4 py-3 hover:bg-stone-50/80 dark:hover:bg-slate-800/40 transition">
                      <div className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 bg-brand-50 dark:bg-brand-500/15 text-brand-600 dark:text-brand-300">
                        <ArrowLeftRight className="w-4 h-4" />
                      </div>
                      <div className="flex-1 min-w-0 grid grid-cols-1 sm:grid-cols-[56px_minmax(0,1fr)_184px_auto] lg:grid-cols-[56px_minmax(0,1fr)_208px_190px] sm:items-center gap-1.5 sm:gap-3">
                        <span className="hidden sm:inline-flex justify-center text-[11px] font-medium px-1.5 py-0.5 rounded-md bg-brand-50 dark:bg-brand-500/15 text-brand-700 dark:text-brand-200 whitespace-nowrap">
                          {TYPE_LABEL.transfer}
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="sm:hidden text-[10px] font-medium px-1.5 py-px rounded bg-brand-50 dark:bg-brand-500/15 text-brand-700 dark:text-brand-200 shrink-0">
                              {TYPE_LABEL.transfer}
                            </span>
                            <span className="text-sm font-medium text-stone-800 dark:text-slate-100 truncate">
                              {fromAcc?.name || '已删除账户'} → {toAcc?.name || '已删除账户'}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 mt-0.5 text-xs text-stone-400 dark:text-slate-500">
                            <span className="tabular-nums shrink-0">{r.date}</span>
                            {r.note && <span className="truncate">· {r.note}</span>}
                          </div>
                        </div>
                        <div className="space-y-1 min-w-0">
                          {(r.outPools || []).filter((p) => pools?.find((pl) => pl.id === p.poolId)).map((p) => (
                            <div
                              key={p.poolId}
                              className="flex items-center justify-between gap-2 text-[11px] font-medium text-brand-700 dark:text-brand-200 bg-brand-50/85 dark:bg-brand-500/15 px-2 py-0.5 rounded-md"
                            >
                              <span className="truncate">{pools?.find((pl) => pl.id === p.poolId)?.name}</span>
                              <span className="tabular-nums shrink-0">
                                {maskAmount(formatCurrencyValue(Math.abs(Number(p.amount) || 0), fromCur), hidden)}
                              </span>
                            </div>
                          ))}
                        </div>
                        <span className="font-semibold tabular-nums shrink-0 text-sm sm:text-right whitespace-nowrap">
                          <span className="text-expense">
                            −{maskAmount(formatCurrencyValue(Math.abs(r.outAmount), fromCur), hidden)}
                          </span>
                          <span className="text-stone-300 dark:text-slate-600 mx-1">→</span>
                          <span className="text-income">
                            +{maskAmount(formatCurrencyValue(Math.abs(r.inAmount), toCur), hidden)}
                          </span>
                        </span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button onClick={() => navigate(`/assets?editTransfer=${r.id}`)} className="p-1.5 rounded-lg text-stone-400 hover:text-stone-700 hover:bg-stone-100 dark:hover:bg-slate-700 transition" aria-label="编辑转账">
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => remove(r)}
                          className="p-1.5 rounded-lg text-stone-400 hover:text-expense hover:bg-rose-50 dark:hover:bg-rose-500/10 transition"
                          aria-label="删除转账"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  )
                }
                const acc = accounts?.find((a) => a.id === r.accountId)
                const up = Number(r.amount) >= 0
                const poolById = new Map((pools || []).map((p) => [p.id, p]))
                return (
                  <div key={r.id} className="flex items-center gap-3 px-4 py-3 hover:bg-stone-50/80 dark:hover:bg-slate-800/40 transition">
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                        up ? 'bg-income-soft dark:bg-emerald-500/15 text-income' : 'bg-expense-soft dark:bg-rose-500/15 text-expense'
                      }`}
                    >
                      {up ? <ArrowUpRight className="w-4 h-4" /> : <ArrowDownRight className="w-4 h-4" />}
                    </div>
                    <div className="flex-1 min-w-0 grid grid-cols-1 sm:grid-cols-[56px_minmax(0,1fr)_184px_auto] lg:grid-cols-[56px_minmax(0,1fr)_208px_190px] sm:items-center gap-1.5 sm:gap-3">
                      <span className={`hidden sm:inline-flex justify-center text-[11px] font-medium px-1.5 py-0.5 rounded-md whitespace-nowrap ${
                        up ? 'bg-income-soft dark:bg-emerald-500/15 text-income' : 'bg-expense-soft dark:bg-rose-500/15 text-expense'
                      }`}>
                        {TYPE_LABEL[r.type] || r.type}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className={`sm:hidden text-[10px] font-medium px-1.5 py-px rounded shrink-0 ${
                            up ? 'bg-income-soft dark:bg-emerald-500/15 text-income' : 'bg-expense-soft dark:bg-rose-500/15 text-expense'
                          }`}>
                            {TYPE_LABEL[r.type] || r.type}
                          </span>
                          <span className="text-sm font-medium text-stone-800 dark:text-slate-100 truncate">
                            {acc?.name || '已删除账户'}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 mt-0.5 text-xs text-stone-400 dark:text-slate-500">
                          <span className="tabular-nums shrink-0">{r.date || r.month}</span>
                          {r.note && <span className="truncate">· {r.note}</span>}
                        </div>
                      </div>
                      <div className="space-y-1 min-w-0">
                        {(r.pools || []).filter((p) => poolById.has(p.poolId)).map((p) => (
                          <div
                            key={p.poolId}
                            className="flex items-center justify-between gap-2 text-[11px] font-medium text-brand-700 dark:text-brand-200 bg-brand-50/85 dark:bg-brand-500/15 px-2 py-0.5 rounded-md"
                          >
                            <span className="truncate">{poolById.get(p.poolId)?.name}</span>
                            <span className="tabular-nums shrink-0">
                              {maskAmount(formatCurrencyValue(Math.abs(Number(p.amount) || 0), curDef), hidden)}
                            </span>
                          </div>
                        ))}
                      </div>
                      <span className={`font-semibold tabular-nums shrink-0 text-sm sm:text-right whitespace-nowrap ${up ? 'text-income' : 'text-expense'}`}>
                        {up ? '+' : ''}{maskAmount(formatCurrencyValue(Number(r.amount), curDef), hidden)}
                      </span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button onClick={() => startEdit(r)} className="p-1.5 rounded-lg text-stone-400 hover:text-stone-700 hover:bg-stone-100 dark:hover:bg-slate-700 transition" aria-label="编辑">
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => remove(r)}
                        className="p-1.5 rounded-lg text-stone-400 hover:text-expense hover:bg-rose-50 dark:hover:bg-rose-500/10 transition"
                        aria-label="删除"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}

        <ConfirmDialog
          open={!!confirmDel}
          onClose={() => setConfirmDel(null)}
          onConfirm={() => {
            const target = confirmDel
            const res = target.isTransfer ? removeTransfer(target.id) : removeRecord(target.id)
            setConfirmDel(null)
            if (!res?.ok) {
              setForceDel({
                ...target,
                error: res?.error || '无法自动回滚资产池分配',
              })
            }
          }}
          title="删除记录"
          message={confirmDel?.isTransfer ? '删除这笔转账？将同时撤销两条账户的记录与池分配变动。' : '删除这条资产变动记录？'}
        />

        <ConfirmDialog
          open={!!forceDel}
          onClose={() => setForceDel(null)}
          onConfirm={() => {
            const target = forceDel
            setForceDel(null)
            if (target.isTransfer) removeTransfer(target.id, { skipPoolSync: true })
            else removeRecord(target.id, { skipPoolSync: true })
          }}
          title="自动回滚资产池失败"
          confirmText="仅删除记录"
          message={`${forceDel?.error || '无法自动回滚资产池分配'}。是否仅删除该条记录（不自动调整资产池分配）？删除后你可以手动核对「资产与用途」里的分配金额。`}
        />

        {form && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/35 backdrop-blur-[2px]">
            <div className="w-full max-w-lg bg-white dark:bg-slate-800 rounded-2xl shadow-xl border border-stone-200/70 dark:border-slate-700 overflow-hidden">
              <div className="flex items-center justify-between px-4 py-3 border-b border-stone-100 dark:border-slate-700">
                <h3 className="text-base font-semibold">{form.mode === 'edit' ? '编辑变动' : '新增变动'}</h3>
                <button onClick={() => setForm(null)} className="p-1 rounded-lg hover:bg-stone-100 dark:hover:bg-slate-700">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="p-4 space-y-4 max-h-[70vh] overflow-auto">
                <div>
                  <label className="text-xs text-stone-500 dark:text-slate-400 mb-1 block">账户</label>
                  <AccountPicker accounts={actives} value={form.accountId} onChange={(v) => setF({ accountId: v })} placeholder="选择账户" />
                </div>
                {linkedAccount && (
                  <div className="rounded-xl bg-stone-50 dark:bg-slate-700/40 border border-stone-200/60 dark:border-slate-600/50 px-3 py-2 space-y-0.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-stone-500 dark:text-slate-400">当前余额</span>
                      <span className="font-semibold tabular-nums">{maskAmount(formatCurrencyValue(linkedBalance, linkedAccountCurDef), hidden)}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-stone-500 dark:text-slate-400">已分配到资产池</span>
                      <span className="font-medium tabular-nums">{maskAmount(formatCurrencyValue(linkedAllocated, linkedAccountCurDef), hidden)}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-stone-500 dark:text-slate-400">待分配</span>
                      <span className="font-medium tabular-nums text-brand-600 dark:text-brand-300">{maskAmount(formatCurrencyValue(Math.round((linkedBalance - linkedAllocated) * 100) / 100, linkedAccountCurDef), hidden)}</span>
                    </div>
                    {linkedBreakdown.length > 0 && (
                      <div className="pt-1 mt-1 border-t border-stone-200/70 dark:border-slate-600/60 text-[11px] text-stone-400 space-y-0.5">
                        {linkedBreakdown.map(({ pool, amount }) => (
                          <div key={pool.id} className="flex justify-between gap-3">
                            <span className="truncate">{pool.name}</span>
                            <span className="tabular-nums shrink-0">{formatCurrencyValue(amount, linkedAccountCurDef)}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-xs text-stone-500 dark:text-slate-400 mb-1 block">日期</label>
                    <Input type="date" value={form.date} onChange={(e) => setF({ date: e.target.value })} />
                  </div>
                  <div>
                    <label className="text-xs text-stone-500 dark:text-slate-400 mb-1 block">类型</label>
                    <Select
                      value={form.type}
                      onChange={(v) => setF({ type: v })}
                      options={ASSET_CHANGE_TYPES.map((t) => ({ value: t.value, label: t.label }))}
                    />
                  </div>
                </div>
                <div>
                  <label className="text-xs text-stone-500 dark:text-slate-400 mb-1 block">
                    变动后余额{linkedCur ? `（${linkedCur.code}）` : ''}
                  </label>
                  <AmountInput symbol={linkedAccountCurDef?.symbol || '¥'} value={form.balanceAfter} onChange={(v) => {
                    const target = computeAmount(v)
                    const base = form.mode === 'edit' ? linkedBalance - Number(form.saving?.amount || 0) : linkedBalance
                    const delta = target == null ? 0 : target - base
                    setF({ balanceAfter: v, amount: String(Math.abs(delta)), sign: delta >= 0 ? 1 : -1, ...(delta > 0 ? { type: 'deposit' } : delta < 0 ? { type: 'withdraw' } : {}) })
                  }} />
                  <p className="text-xs text-stone-500 mt-1">本次变动：{form.sign < 0 ? '出金' : '入金'} {formatCurrencyPrecise((computeAmount(form.balanceAfter) || 0) - (form.mode === 'edit' ? linkedBalance - Number(form.saving?.amount || 0) : linkedBalance), linkedAccountCurDef)}</p>
                  {linkedCur && (
                    <p className="text-xs text-stone-400 mt-1">该账户币种：{linkedCur.code}，录入数量按账户币种计。</p>
                  )}
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs text-stone-500 dark:text-slate-400">
                      分配到资产池（选填，可多个）
                    </label>
                    {poolUsedRows.length > 0 && (
                      <span className="text-[11px] tabular-nums text-stone-400">
                        已分配 {formatCurrencyValue(poolFilledAbs, linkedCur || undefined)}
                        {poolChangeAbs > 0 && ` / ${formatCurrencyValue(poolChangeAbs, linkedCur || undefined)}`}
                      </span>
                    )}
                  </div>
                  <div className="space-y-2">
                    {(form.poolRows || []).map((row, idx) => (
                      <div key={idx} className="flex items-center gap-2">
                        <div className="w-[42%] min-w-0 shrink-0">
                          <Select
                            value={row.poolId}
                            onChange={(v) => setPoolRow(idx, { poolId: v })}
                            placeholder="选择资产池"
                            options={[{ value: '', label: '不关联' }].concat(
                              sortedPools(pools)
                                .filter((p) => !form.poolRows.some((r, i) => i !== idx && r.poolId === p.id && Number(r.amount)))
                                .map((p) => ({ value: p.id, label: `${p.name}${p.archived ? '（已归档）' : ''}` }))
                            )}
                          />
                        </div>
                        <div className="relative flex-1 min-w-0">
                          <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-stone-400 text-[10px] whitespace-nowrap pointer-events-none">
                            {linkedAccountCurDef?.symbol}
                          </span>
                          <Input
                            type="number"
                            inputMode="decimal"
                            min="0"
                            step="0.01"
                            className="pl-12 tabular-nums"
                            value={row.amount}
                            onChange={(e) => setPoolRow(idx, { amount: e.target.value })}
                            placeholder="0"
                          />
                        </div>
                        {(form.poolRows || []).length > 1 && (
                          <button
                            type="button"
                            onClick={() => removePoolRow(idx)}
                            className="p-2 rounded-md text-stone-400 hover:text-expense hover:bg-stone-100 dark:hover:bg-slate-700 shrink-0"
                            aria-label="移除该资产池"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                  <div className="flex items-center gap-3 mt-2">
                    {selectablePools.length > 0 && (
                      <button type="button" onClick={addPoolRow} className="text-xs text-brand-600 dark:text-brand-300 font-medium">
                        + 再加一个资产池
                      </button>
                    )}
                    {poolUsedRows.length > 0 && poolFillableRow && poolRemainingAbs > 0.005 && (
                      <button type="button" onClick={fillRemaining} className="text-xs text-brand-600 dark:text-brand-300 font-medium">
                        剩余 {formatCurrencyValue(poolRemainingAbs, linkedCur || undefined)} 填入空白池
                      </button>
                    )}
                  </div>
                  {poolOverfilled && (
                    <p className="text-[11px] text-expense mt-1">
                      各池分配合计已超出本笔变动金额，请调整后再保存
                    </p>
                  )}
                  <p className="text-xs text-stone-400 mt-1">
                    记录后可将本笔资金拆分到多个资产池，保存时自动增减各池的分配金额（方向与本笔变动一致）；编辑/删除本记录时自动补偿。
                  </p>
                </div>
                <div>
                  <label className="text-xs text-stone-500 dark:text-slate-400 mb-1 block">方向</label>
                  <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-stone-100 dark:bg-slate-700/50">
                    <button
                      type="button"
                      onClick={() => setF({ sign: 1 })}
                      className={`h-9 rounded-lg text-sm font-medium transition flex items-center justify-center gap-1 ${
                        form.sign === 1 ? 'bg-income text-white shadow-soft' : 'text-stone-600 dark:text-slate-300'
                      }`}
                    >
                      <ArrowUpRight className="w-4 h-4" /> 增加余额
                    </button>
                    <button
                      type="button"
                      onClick={() => setF({ sign: -1 })}
                      className={`h-9 rounded-lg text-sm font-medium transition flex items-center justify-center gap-1 ${
                        form.sign === -1 ? 'bg-expense text-white shadow-soft' : 'text-stone-600 dark:text-slate-300'
                      }`}
                    >
                      <ArrowDownRight className="w-4 h-4" /> 减少余额
                    </button>
                  </div>
                </div>
                <div>
                  <label className="text-xs text-stone-500 dark:text-slate-400 mb-1 block">备注</label>
                  <Input value={form.note} onChange={(e) => setF({ note: e.target.value })} placeholder="可填写备注（选填）" maxLength={100} />
                </div>
                {form.error && <p className="text-sm text-expense">{form.error}</p>}
                <div className="flex gap-2 pt-2">
                  <Button variant="secondary" className="flex-1" onClick={() => setForm(null)}>取消</Button>
                  <Button className="flex-1" onClick={save}>保存</Button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
      <TransferModal
        open={!!transferModal}
        onClose={() => setTransferModal(null)}
        transferId={transferModal?.transferId}
        defaultFromAccountId={transferModal?.accountId}
      />
    </>
  )
}
