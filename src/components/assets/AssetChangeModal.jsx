import { useEffect, useMemo, useState } from 'react'
import { Plus, Pencil, Trash2, ArrowUpRight, ArrowDownRight, X, ArrowLeftRight, Search, Filter } from 'lucide-react'
import Modal from '@/components/ui/Modal'
import Button from '@/components/ui/Button'
import Input from '@/components/ui/Input'
import Select from '@/components/ui/Select'
import { AmountInput, computeAmount } from '@/components/transaction/AmountInput'
import { ASSET_CHANGE_TYPES, ASSET_CHANGE_TYPE_LABEL, activeAccounts, getAccountCurrentBalance } from '@/lib/assets'
import { sortedPools, allocatedForAccount, accountAllocationBreakdown } from '@/lib/pools'
import { currencyByCode, formatCurrencyValue, formatCurrencyPrecise, currencyRateToCny } from '@/lib/currencies'
import { CURRENT_MONTH, MONTH_LABEL, TODAY } from '@/lib/date'
import useAssetStore from '@/store/useAssetStore'
import useAssetChangeStore from '@/store/useAssetChangeStore'
import useAllocationStore from '@/store/useAllocationStore'
import useSnapshotStore from '@/store/useSnapshotStore'
import useCurrencyStore from '@/store/useCurrencyStore'
import usePoolStore from '@/store/usePoolStore'
import TransferModal from './TransferModal'

const FORM_EMPTY = { accountId: '', date: TODAY(), type: 'deposit', sign: 1, amount: '', balanceAfter: '', note: '', poolId: '' }

const accountCurrencyDef = (account, currencies, fallbackCode = 'CNY') =>
  currencyByCode(currencies, account?.currency) || {
    code: account?.currency || fallbackCode,
    symbol: account?.currency || fallbackCode,
    decimals: 2,
  }

/**
 * 资产变动管理（独立于记账）：
 * 顶部当月/累计净变动（折合人民币）汇总，中部给定时段的变动明细列表，底部各月净变动小计。
 */
export const AssetChangeModal = ({ open, onClose, initialAccountId }) => {
  const accounts = useAssetStore((s) => s.assets)
  const { records, addRecord, updateRecord, removeRecord, removeTransfer } = useAssetChangeStore()
  const currencies = useCurrencyStore((s) => s.currencies)

  const [editTransferId, setEditTransferId] = useState(null)

  const actives = activeAccounts(accounts)
  const allocations = useAllocationStore((s) => s.allocations)
  const snapshots = useSnapshotStore((s) => s.snapshots)
  const accountOptions = actives.map((a) => ({
    value: a.id,
    label: `${a.name} · ${a.currency || 'CNY'}${a.ownerId ? ` · ${a.ownerId.toUpperCase()}` : ''}`,
  }))
  const typeOptions = ASSET_CHANGE_TYPES.map((t) => ({ value: t.value, label: t.label }))
  const accountById = new Map(accounts.map((a) => [a.id, a]))
  const pools = usePoolStore((s) => s.pools)
  const poolById = new Map(pools.map((p) => [p.id, p]))
  /** 某行的下拉选项：排除已被其他行占用的资产池 */
  const poolOptionsFor = (row, idx) =>
    [{ value: '', label: '不关联' }].concat(
      sortedPools(pools)
        .filter((p) => {
          if (p.id === row.poolId) return true
          return !(form?.poolRows || []).some((r, i) => i !== idx && r.poolId === p.id && Number(r.amount))
        })
        .map((p) => ({
          value: p.id,
          label: `${p.name}${p.archived ? '（已归档）' : ''}`,
        }))
    )

  const [month, setMonth] = useState(CURRENT_MONTH())
  const [form, setForm] = useState(null) // null | { mode:'create'|'edit', saving, ...f }
  const [typeFilter, setTypeFilter] = useState('all') // 'all' | 'transfer' | 'normal'
  const [searchQuery, setSearchQuery] = useState('')

  useEffect(() => {
    if (open) {
      setMonth(CURRENT_MONTH())
      setForm(null)
    }
  }, [open])

  const monthOf = (r) => (r.date || (r.month ? `${r.month}-01` : '')).slice(0, 7)
  const recCny = (r) => {
    const acc = accountById.get(r.accountId)
    const code = String(acc?.currency || 'CNY').toUpperCase()
    const rate = currencyRateToCny(currencies, code)
    return Math.round((Number(r.amount) || 0) * rate * 100) / 100
  }

  const months = useMemo(() => {
    const s = new Set(records.map(monthOf))
    s.add(CURRENT_MONTH())
    return Array.from(s).sort((a, b) => b.localeCompare(a))
  }, [records])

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

  /** 转账两条腿合并为一条展示行；普通变动逐条 */
  const baseMonthRecords = useMemo(() => {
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
    return merged.filter((r) => monthOf(r) === month)
  }, [records, month, pairLegsById])

  const monthRecords = useMemo(() => {
    return baseMonthRecords.filter((r) => {
      if (typeFilter === 'transfer' && !r.isTransfer) return false
      if (typeFilter === 'normal' && r.isTransfer) return false
      if (searchQuery) {
        const q = searchQuery.toLowerCase()
        const note = (r.note || '').toLowerCase()
        const fromName = r.isTransfer ? (accountById.get(r.fromId)?.name || '').toLowerCase() : ''
        const toName = r.isTransfer ? (accountById.get(r.toId)?.name || '').toLowerCase() : ''
        const accName = r.isTransfer ? '' : (accountById.get(r.accountId)?.name || '').toLowerCase()
        if (!note.includes(q) && !fromName.includes(q) && !toName.includes(q) && !accName.includes(q)) return false
      }
      return true
    })
  }, [baseMonthRecords, typeFilter, searchQuery, accountById])

  const monthNet = records.filter((r) => monthOf(r) === month).reduce((s, r) => s + (Number(r.amount) || 0), 0)
  const monthNetCny = records.filter((r) => monthOf(r) === month).reduce((s, r) => s + recCny(r), 0)
  const allNetCny = records.reduce((s, r) => s + recCny(r), 0)

  const monthlyRows = useMemo(() => {
    const map = new Map()
    records.forEach((r) => {
      const m = monthOf(r)
      map.set(m, (map.get(m) || 0) + recCny(r))
    })
    const countMap = new Map()
    const seen = new Set()
    records.forEach((r) => {
      const m = monthOf(r)
      if (r.transferId) {
        if (seen.has(r.transferId)) return
        seen.add(r.transferId)
      }
      countMap.set(m, (countMap.get(m) || 0) + 1)
    })
    return Array.from(map.entries())
      .map(([m, net]) => ({ month: m, net: Math.round(net * 100) / 100, count: countMap.get(m) || 0 }))
      .sort((a, b) => b.month.localeCompare(a.month))
  }, [records, currencies]) // eslint-disable-line react-hooks/exhaustive-deps

  const curDefFor = (r) => accountCurrencyDef(accountById.get(r.accountId), currencies)

  const startCreate = () => {
    setForm({
      mode: 'create',
      accountId: initialAccountId || '',
      date: TODAY(),
      type: 'deposit',
      sign: 1,
      amount: '',
      balanceAfter: '',
      note: '',
      poolRows: [{ poolId: '', amount: '' }],
      error: '',
    })
  }

  const startEdit = (r) => {
    const pools = r.pools || []
    setForm({
      mode: 'edit',
      saving: r,
      accountId: r.accountId,
      date: r.date || TODAY(),
      type: r.type || 'other',
      sign: Number(r.amount) >= 0 ? 1 : -1,
      amount: String(Math.abs(Number(r.amount))),
      balanceAfter: String(getAccountCurrentBalance(accountById.get(r.accountId), snapshots, records)),
      note: r.note || '',
      poolRows: pools.length
        ? pools.map((p) => ({ poolId: p.poolId, amount: String(Math.abs(Number(p.amount) || 0)) }))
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

  /** 补齐：把尚未分配的金额填入第一个「已选池但未填金额」的行 */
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
    const pools = (f.poolRows || [])
      .filter((row) => row.poolId && Number(row.amount))
      .map((row) => ({ poolId: row.poolId, amount: Math.abs(Number(row.amount) || 0) }))
    const payload = {
      accountId: f.accountId,
      date: f.date,
      type: f.type,
      amount: delta,
      note: f.note.trim(),
      pools,
      currency: acc?.currency || 'CNY',
    }
    const res = f.mode === 'edit' ? updateRecord(f.saving.id, payload) : addRecord(payload)
    if (!res.ok) {
      setF({ error: res.error || '保存失败，请重试' })
      return
    }
    setForm(null)
  }

  const selectedType = ASSET_CHANGE_TYPES.find((t) => t.value === form?.type)
  const linkedAccount = form?.accountId ? accountById.get(form.accountId) || null : null
  const linkedCur = form?.accountId ? accountCurrencyDef(accountById.get(form.accountId), currencies) : null
  const linkedAccountCurDef = linkedCur || accountCurrencyDef(null, currencies)
  const linkedBalance = linkedAccount ? getAccountCurrentBalance(linkedAccount, snapshots, records) : 0
  const linkedAllocated = linkedAccount ? allocatedForAccount(linkedAccount.id, allocations) : 0
  const linkedBreakdown = linkedAccount ? accountAllocationBreakdown(linkedAccount.id, allocations, pools) : []

  /** 表单内已填的池分配合计（按记录方向带符号），用于实时校验与「补齐剩余」 */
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

  /**
   * 保存后的预计状态，用来在提交前就暴露「重复分配」：
   * 编辑时先扣掉本记录原有的池分配与变动金额，再叠加表单里新填的部分。
   */
  const oldPoolDelta = (form?.saving?.pools || []).reduce((s, p) => s + (Number(p.amount) || 0), 0)
  const oldChange = Number(form?.saving?.amount) || 0
  const targetBalance = computeAmount(form?.balanceAfter)
  const baseBalance = form?.mode === 'edit' ? linkedBalance - oldChange : linkedBalance
  const newChange = targetBalance == null ? 0 : Math.round((targetBalance - baseBalance) * 100) / 100
  const newPoolDelta = Math.sign(newChange) * poolFilledAbs
  const projectedAllocated = Math.round((linkedAllocated - oldPoolDelta + newPoolDelta) * 100) / 100
  const projectedBalance = Math.round((linkedBalance - oldChange + newChange) * 100) / 100
  const projectedOver = projectedAllocated - projectedBalance > 0.005

  return (
    <>
    <Modal
      open={open}
      onClose={onClose}
      title="资产变动"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>关闭</Button>
          <Button leftIcon={<Plus className="w-4 h-4" />} onClick={startCreate}>记一笔变动</Button>
        </>
      }
    >
      <div className="space-y-4">
        <p className="text-xs text-slate-400">
          管理每月资产增减（入金/出金/利息/市场盈亏等），与记账完全独立。记录后账户余额与资产池分配自动同步。
        </p>

        {form && (
          <div className="card !p-3 space-y-3">
            <div className="text-sm font-semibold text-slate-700 dark:text-slate-200">
              {form.mode === 'edit' ? '编辑变动' : '新增变动'}
            </div>
            <div>
              <label className="text-xs text-slate-500 dark:text-slate-400 mb-1 block">账户</label>
              <Select value={form.accountId} onChange={(v) => setF({ accountId: v })} placeholder="选择账户" options={accountOptions} />
            </div>
            {linkedAccount && (
              <div className="rounded-xl bg-slate-50 dark:bg-slate-700/40 px-3 py-2 space-y-0.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 dark:text-slate-400">当前余额</span>
                  <span className="font-semibold tabular-nums">
                    {formatCurrencyValue(linkedBalance, linkedAccountCurDef)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 dark:text-slate-400">已分配到资产池</span>
                  <span className="font-medium tabular-nums">
                    {formatCurrencyValue(linkedAllocated, linkedAccountCurDef)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 dark:text-slate-400">待分配</span>
                  <span className="font-medium tabular-nums text-brand-600 dark:text-brand-300">
                    {formatCurrencyValue(
                      Math.round((linkedBalance - linkedAllocated) * 100) / 100,
                      linkedAccountCurDef
                    )}
                  </span>
                </div>
                {poolUsedRows.length > 0 && (
                  <div className="flex items-center justify-between text-xs pt-1 border-t border-slate-200/70 dark:border-slate-600/60">
                    <span className="text-slate-500 dark:text-slate-400">保存后分配合计</span>
                    <span className={`font-medium tabular-nums ${projectedOver ? 'text-expense' : ''}`}>
                      {formatCurrencyValue(projectedAllocated, linkedAccountCurDef)}
                    </span>
                  </div>
                )}
                {linkedBreakdown.length > 0 && (
                  <div className="pt-1 text-[11px] text-slate-400 space-y-0.5">
                    {linkedBreakdown.map(({ pool, amount }) => (
                      <div key={pool.id} className="flex justify-between">
                        <span className="truncate">{pool.name}</span>
                        <span className="tabular-nums shrink-0">{formatCurrencyValue(amount, linkedAccountCurDef)}</span>
                      </div>
                    ))}
                  </div>
                )}
                {projectedOver && (
                  <p className="text-[11px] text-expense pt-0.5">
                    超过账户余额 {formatCurrencyValue(projectedBalance, linkedAccountCurDef)}，保存将被拒绝。
                    该账户可能已在「资金分配」中把这笔钱划入资产池，请先在「资金分配」里调整，避免重复分配。
                  </p>
                )}
                <p className="text-[11px] text-slate-400 pt-0.5">
                  保存后余额将自动增减；分配到资产池的金额会同步计入该账户在各池的分配。
                </p>
              </div>
            )}
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-xs text-slate-500 dark:text-slate-400 mb-1 block">日期</label>
                <Input type="date" value={form.date} onChange={(e) => setF({ date: e.target.value })} />
              </div>
              <div>
                <label className="text-xs text-slate-500 dark:text-slate-400 mb-1 block">类型</label>
                <Select
                  value={form.type}
                  onChange={(v) => {
                    setF({ type: v })
                  }}
                  options={typeOptions}
                />
              </div>
            </div>
            <div>
              <label className="text-xs text-slate-500 dark:text-slate-400 mb-1 block">
              变动后余额{linkedCur ? `（${linkedCur.code}）` : ''}
              </label>
            <AmountInput symbol={linkedAccountCurDef?.symbol || '¥'} value={form.balanceAfter} onChange={(v) => {
              const target = computeAmount(v)
              const base = form.mode === 'edit' ? linkedBalance - Number(form.saving?.amount || 0) : linkedBalance
              const delta = target == null ? 0 : target - base
              setF({ balanceAfter: v, amount: String(Math.abs(delta)), sign: delta >= 0 ? 1 : -1, ...(delta > 0 ? { type: 'deposit' } : delta < 0 ? { type: 'withdraw' } : {}) })
            }} />
            <p className="text-xs text-slate-500 mt-1">本次变动：{form.sign < 0 ? '出金' : '入金'} {formatCurrencyPrecise((computeAmount(form.balanceAfter) || 0) - (form.mode === 'edit' ? linkedBalance - Number(form.saving?.amount || 0) : linkedBalance), linkedAccountCurDef)}</p>
              {linkedCur && (
                <p className="text-xs text-slate-400 mt-1">该账户币种：{linkedCur.code}，录入数量按账户币种计。</p>
              )}
            </div>
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs text-slate-500 dark:text-slate-400">
                  分配到资产池（选填，可多个）
                </label>
                {poolUsedRows.length > 0 && (
                  <span className="text-[11px] tabular-nums text-slate-400">
                    已分配 {formatCurrencyValue(poolFilledAbs, linkedCur || undefined)}
                    {poolChangeAbs > 0 && ` / ${formatCurrencyValue(poolChangeAbs, linkedCur || undefined)}`}
                  </span>
                )}
              </div>

              <div className="space-y-2">
                {(form.poolRows || []).map((row, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <div className="flex-1 min-w-0">
                      <Select
                        value={row.poolId}
                        onChange={(v) => setPoolRow(idx, { poolId: v })}
                        placeholder="选择资产池"
                        options={poolOptionsFor(row, idx)}
                      />
                    </div>
                    <div className="relative w-28 shrink-0">
                      <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 text-xs pointer-events-none">
                        {linkedAccountCurDef?.symbol}
                      </span>
                      <Input
                        type="number"
                        inputMode="decimal"
                        min="0"
                        step="0.01"
                        className="pl-7 tabular-nums"
                        value={row.amount}
                        onChange={(e) => setPoolRow(idx, { amount: e.target.value })}
                        placeholder="0"
                      />
                    </div>
                    {(form.poolRows || []).length > 1 && (
                      <button
                        type="button"
                        onClick={() => removePoolRow(idx)}
                        className="p-2 rounded-md text-slate-400 hover:text-expense hover:bg-slate-100 dark:hover:bg-slate-700 shrink-0"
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
                  <button
                    type="button"
                    onClick={addPoolRow}
                    className="text-xs text-brand-600 dark:text-brand-300 font-medium"
                  >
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
              <p className="text-xs text-slate-400 mt-1">
                记录后可将本笔资金拆分到多个资产池，保存时自动增减各池的分配金额（方向与本笔变动一致）；编辑/删除本记录时自动补偿。
              </p>
            </div>
            <div>
              <label className="text-xs text-slate-500 dark:text-slate-400 mb-1 block">方向</label>
              <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-700/50">
                <button
                  type="button"
                  onClick={() => setF({ sign: 1 })}
                  className={`h-9 rounded-lg text-sm font-medium transition flex items-center justify-center gap-1 ${
                    form.sign === 1 ? 'bg-income text-white shadow-soft' : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <ArrowUpRight className="w-4 h-4" /> 增加余额
                </button>
                <button
                  type="button"
                  onClick={() => setF({ sign: -1 })}
                  className={`h-9 rounded-lg text-sm font-medium transition flex items-center justify-center gap-1 ${
                    form.sign === -1 ? 'bg-expense text-white shadow-soft' : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <ArrowDownRight className="w-4 h-4" /> 减少余额
                </button>
              </div>
            </div>
            <div>
              <label className="text-xs text-slate-500 dark:text-slate-400 mb-1 block">备注</label>
              <Input value={form.note} onChange={(e) => setF({ note: e.target.value })} placeholder="可填写备注（选填）" maxLength={100} />
            </div>
            {form.error && <p className="text-sm text-expense">{form.error}</p>}
            <div className="flex gap-2">
              <Button variant="secondary" className="flex-1" onClick={() => setForm(null)}>取消</Button>
              <Button className="flex-1" onClick={save}>保存</Button>
            </div>
          </div>
        )}

        {/* 月度/累计净变动汇总 */}
        <div className="grid grid-cols-3 gap-2">
          <div className="card !p-3">
            <div className="text-xs text-slate-500 mb-1">当月净变动</div>
            <div className="text-base font-semibold tabular-nums">{formatCurrencyValue(Math.round(monthNetCny * 100) / 100, { code: 'CNY', symbol: '¥', decimals: 2 })}</div>
            <div className={`text-xs mt-0.5 ${monthNet >= 0 ? 'text-income' : 'text-expense'}`}>
              {monthNet >= 0 ? '+' : ''}{Math.round(monthNet * 100) / 100}（本币）
            </div>
          </div>
          <div className="card !p-3">
            <div className="text-xs text-slate-500 mb-1">累计净变动</div>
            <div className="text-base font-semibold tabular-nums">{formatCurrencyValue(Math.round(allNetCny * 100) / 100, { code: 'CNY', symbol: '¥', decimals: 2 })}</div>
            <div className="text-xs text-slate-400 mt-0.5">全部记录折人民币</div>
          </div>
          <div className="card !p-3">
            <div className="text-xs text-slate-500 mb-1">当月笔数</div>
            <div className="text-base font-semibold tabular-nums">{monthRecords.length}</div>
          </div>
        </div>

        {/* 月份选择 + 筛选 + 明细 */}
        <div>
          <div className="flex items-center gap-2 mb-2 flex-wrap">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400 shrink-0">月份</span>
            <Select
              value={month}
              onChange={setMonth}
              options={months.map((m) => ({ value: m, label: MONTH_LABEL(m) }))}
            />
            <Select
              value={typeFilter}
              onChange={setTypeFilter}
              options={[
                { value: 'all', label: '全部' },
                { value: 'transfer', label: '转账' },
                { value: 'normal', label: '普通变动' },
              ]}
              className="w-32"
            />
            <div className="relative flex-1 min-w-[140px] max-w-xs">
              <Search className="absolute left-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
              <Input
                type="text"
                placeholder="搜索备注/账户..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-8 text-sm"
              />
            </div>
          </div>
          {monthRecords.length === 0 ? (
            <div className="text-sm text-slate-400 py-6 text-center">{MONTH_LABEL(month)} 暂无变动记录</div>
          ) : (
            <div className="card divide-y divide-slate-100 dark:divide-slate-700/60 px-3 max-h-80 overflow-auto">
              {monthRecords.map((r) => {
                const curDef = curDefFor(r)
                if (r.isTransfer) {
                  const fromAcc = accountById.get(r.fromId)
                  const toAcc = accountById.get(r.toId)
                  const fromCur = currencyByCode(currencies, r.outCurrency) || { code: r.outCurrency, symbol: r.outCurrency, decimals: 2 }
                  const toCur = currencyByCode(currencies, r.inCurrency) || { code: r.inCurrency, symbol: r.inCurrency, decimals: 2 }
                  return (
                    <div key={r.id} className="flex items-center gap-3 py-2.5">
                      <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 bg-brand-50 dark:bg-brand-500/10 text-brand-600 dark:text-brand-300">
                        <ArrowLeftRight className="w-4 h-4" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="font-medium truncate text-sm">
                            账户间转账
                            <span className="ml-1.5 text-xs font-normal text-slate-400">
                              {fromAcc?.name || '已删除账户'} → {toAcc?.name || '已删除账户'}
                            </span>
                            {(r.outPools || []).filter((p) => poolById.has(p.poolId)).map((p) => (
                              <span
                                key={p.poolId}
                                className="ml-1.5 text-[10px] font-normal text-brand-600 dark:text-brand-300 bg-brand-50 dark:bg-brand-500/10 px-1.5 py-0.5 rounded"
                              >
                                {poolById.get(p.poolId).name} {formatCurrencyValue(Math.abs(Number(p.amount) || 0), fromCur)}
                              </span>
                            ))}
                          </span>
                          <span className="font-semibold tabular-nums shrink-0 text-sm">
                            <span className="text-expense">
                              −{formatCurrencyValue(Math.abs(r.outAmount), fromCur)}
                            </span>
                            <span className="text-slate-400 mx-1">→</span>
                            <span className="text-income">
                              +{formatCurrencyValue(Math.abs(r.inAmount), toCur)}
                            </span>
                          </span>
                        </div>
                        {r.note && <div className="text-xs text-slate-500 truncate mt-0.5">{r.note}</div>}
                        <div className="text-xs text-slate-400 mt-0.5">{r.date}</div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button onClick={() => setEditTransferId(r.id)} className="p-1.5 rounded-md hover:bg-slate-100 dark:hover:bg-slate-700" aria-label="编辑转账">
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => {
                            const res = removeTransfer(r.id)
                            if (!res?.ok) {
                              const force = window.confirm(
                                `${res?.error || '无法自动回滚资产池分配'}。\n\n是否仅删除该条记录（不自动调整资产池分配）？`
                              )
                              if (force) removeTransfer(r.id, { skipPoolSync: true })
                            }
                          }}
                          className="p-1.5 rounded-md hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-500 hover:text-expense"
                          aria-label="删除转账"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  )
                }
                const acc = accountById.get(r.accountId)
                const up = Number(r.amount) >= 0
                return (
                  <div key={r.id} className="flex items-center gap-3 py-2.5">
                    <div
                      className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                        up ? 'bg-income-soft dark:bg-emerald-500/10 text-income' : 'bg-expense-soft dark:bg-red-500/10 text-expense'
                      }`}
                    >
                      {up ? <ArrowUpRight className="w-4 h-4" /> : <ArrowDownRight className="w-4 h-4" />}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="font-medium truncate text-sm">
                          {ASSET_CHANGE_TYPE_LABEL(r.type)}
                          <span className="ml-1.5 text-xs font-normal text-slate-400">{acc?.name || '已删除账户'}</span>
                          {(r.pools || []).filter((p) => poolById.has(p.poolId)).map((p) => (
                            <span
                              key={p.poolId}
                              className="ml-1.5 text-[10px] font-normal text-brand-600 dark:text-brand-300 bg-brand-50 dark:bg-brand-500/10 px-1.5 py-0.5 rounded"
                            >
                              {poolById.get(p.poolId).name} {formatCurrencyValue(Math.abs(Number(p.amount) || 0), curDef)}
                            </span>
                          ))}
                        </span>
                        <span className={`font-semibold tabular-nums shrink-0 text-sm ${up ? 'text-income' : 'text-expense'}`}>
                          {up ? '+' : ''}{formatCurrencyValue(Number(r.amount), curDef)}
                        </span>
                      </div>
                      {r.note && <div className="text-xs text-slate-500 truncate mt-0.5">{r.note}</div>}
                      <div className="text-xs text-slate-400 mt-0.5">{r.date || r.month}</div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button onClick={() => startEdit(r)} className="p-1.5 rounded-md hover:bg-slate-100 dark:hover:bg-slate-700" aria-label="编辑">
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => {
                          if (!window.confirm('删除这条资产变动记录？')) return
                          const res = removeRecord(r.id)
                          if (!res.ok) window.alert(res.error || '删除失败，请重试')
                        }}
                        className="p-1.5 rounded-md hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-500 hover:text-expense"
                        aria-label="删除"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>

        {/* 各月净变动小计 */}
        {monthlyRows.length > 0 && (
          <div>
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">各月净变动（折人民币）</div>
            <div className="card divide-y divide-slate-100 dark:divide-slate-700/60 px-3">
              {monthlyRows.map((row) => (
                <div key={row.month} className="flex items-center justify-between py-2 text-sm">
                  <span className="text-slate-600 dark:text-slate-300">{MONTH_LABEL(row.month)}</span>
                  <span className={`font-semibold tabular-nums ${row.net >= 0 ? 'text-income' : 'text-expense'}`}>
                    {row.net >= 0 ? '+' : ''}{formatCurrencyValue(row.net, { code: 'CNY', symbol: '¥', decimals: 2 })}
                    <span className="ml-1.5 text-xs font-normal text-slate-400">{row.count} 笔</span>
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </Modal>
    <TransferModal
      open={!!editTransferId}
      onClose={() => setEditTransferId(null)}
      transferId={editTransferId}
    />
    </>
  )
}

export default AssetChangeModal
