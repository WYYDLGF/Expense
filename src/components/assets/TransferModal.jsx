import { useEffect, useMemo, useState } from 'react'
import { ArrowLeftRight, ChevronDown, Trash2, Plus, X } from 'lucide-react'
import clsx from 'clsx'
import Modal from '@/components/ui/Modal'
import Button from '@/components/ui/Button'
import Input from '@/components/ui/Input'
import Select from '@/components/ui/Select'
import { computeAmount } from '@/components/transaction/AmountInput'
import { activeAccounts, getAccountCurrentBalance } from '@/lib/assets'
import { currencyByCode, formatCurrencyValue, currencyRateToCny } from '@/lib/currencies'
import { buildTransferProjection, impliedRate } from '@/lib/transfers'
import { activePools } from '@/lib/pools'
import useAssetStore from '@/store/useAssetStore'
import useAssetChangeStore from '@/store/useAssetChangeStore'
import useAllocationStore from '@/store/useAllocationStore'
import useSnapshotStore from '@/store/useSnapshotStore'
import useCurrencyStore from '@/store/useCurrencyStore'
import usePoolStore from '@/store/usePoolStore'

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100
const TODAY = () => new Date().toISOString().slice(0, 10)

const normalizePoolSpec = (rows, sign) => {
  const map = new Map()
  ;(rows || []).forEach((p) => {
    const poolId = p?.poolId
    if (!poolId) return
    const magnitude = Math.abs(Number(p.amount) || 0)
    if (magnitude <= 0.005) return
    map.set(poolId, round2((map.get(poolId) || 0) + magnitude))
  })
  const list = [...map.entries()].map(([poolId, magnitude]) => ({ poolId, amount: round2(sign * magnitude) }))
  return list.length ? list : undefined
}

const currencyDef = (account, currencies, fallback = 'CNY') =>
  currencyByCode(currencies, account?.currency) || {
    code: account?.currency || fallback,
    symbol: account?.currency || fallback,
    decimals: 2,
  }

/** 账户选择框：选中后框内直接显示账户名 · 币种 · 归属，避免与其它全局选择器混淆 */
const AccountPicker = ({ accounts = [], value, onChange, placeholder = '请选择' }) => {
  const [open, setOpen] = useState(false)
  const sel = accounts.find((a) => a.id === value)
  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={clsx('input-base flex items-center justify-between text-left', !sel && 'text-slate-400 dark:text-slate-500')}
      >
        {sel ? (
          <span className="flex items-center gap-1.5 min-w-0">
            <span className="truncate text-slate-900 dark:text-slate-100">{sel.name}</span>
            <span className="text-xs text-slate-400 shrink-0">{sel.currency || 'CNY'}</span>
            {sel.ownerId && sel.ownerId !== 'unassigned' && (
              <span className="text-[10px] px-1 py-px rounded-md bg-slate-100 dark:bg-slate-700 text-slate-500 dark:text-slate-300 shrink-0">
                {sel.ownerId.toUpperCase()}
              </span>
            )}
          </span>
        ) : (
          placeholder
        )}
        <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
          <div className="absolute z-20 mt-1 w-full max-h-52 overflow-auto card !p-1">
            {accounts.length === 0 ? (
              <div className="px-3 py-2 text-sm text-slate-400">无可选择账户</div>
            ) : (
              accounts.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => {
                    onChange?.(a.id)
                    setOpen(false)
                  }}
                  className={clsx(
                    'w-full text-left px-3 py-2 rounded-lg text-sm transition flex items-center gap-1.5',
                    'hover:bg-slate-100 dark:hover:bg-slate-700',
                    value === a.id && 'bg-brand-50 dark:bg-brand-500/10 text-brand-600 dark:text-brand-100'
                  )}
                >
                  <span className="truncate">{a.name}</span>
                  <span className="text-xs text-slate-400 shrink-0">{a.currency || 'CNY'}</span>
                  {a.ownerId && a.ownerId !== 'unassigned' && (
                    <span className="text-[10px] px-1 py-px rounded bg-slate-100 dark:bg-slate-700 text-slate-500 dark:text-slate-300 shrink-0">
                      {a.ownerId.toUpperCase()}
                    </span>
                  )}
                </button>
              ))
            )}
          </div>
        </>
      )}
    </div>
  )
}

/**
 * 账户间转账：源账户按既有池分配占比扣减，目标账户镜像到同一批池（池合计总额不变）。
 * 跨币种时汇率可手动调整，目标币种到账金额由汇率派生。
 */
export const TransferModal = ({ open, onClose, transferId, defaultFromAccountId }) => {
  const accounts = useAssetStore((s) => s.assets)
  const records = useAssetChangeStore((s) => s.records)
  const { addTransfer, updateTransfer, removeTransfer } = useAssetChangeStore()
  const allocations = useAllocationStore((s) => s.allocations)
  const snapshots = useSnapshotStore((s) => s.snapshots)
  const currencies = useCurrencyStore((s) => s.currencies)
  const pools = usePoolStore((s) => s.pools)

  /** 编辑时余额基准应去掉本次转账自己的两条腿，避免把旧金额一起算进余额 */
  const otherRecords = useMemo(
    () => (transferId ? records.filter((r) => r.transferId !== transferId) : records),
    [records, transferId]
  )

  const accountById = useMemo(() => new Map((accounts || []).map((a) => [a.id, a])), [accounts])
  const poolById = useMemo(() => new Map((pools || []).map((p) => [p.id, p])), [pools])

  const [form, setForm] = useState(null)

  useEffect(() => {
    if (!open) return
    const current = useAssetChangeStore.getState().records
    const legs = current.filter((r) => r.transferId === transferId)
    const outLeg = transferId ? legs.find((l) => l.leg === 'out') : null
    const inLeg = transferId ? legs.find((l) => l.leg === 'in') : null
    const outAmt = Math.abs(Number(outLeg?.amount) || 0)
    const outPools = outLeg?.pools || []
    setForm({
      fromAccountId: outLeg?.accountId || defaultFromAccountId || '',
      toAccountId: inLeg?.accountId || '',
      amount: outLeg ? String(outAmt) : '',
      rate: String(outLeg && inLeg ? round2(Math.abs(Number(inLeg.amount)) / outAmt) : 1),
      date: outLeg?.date || TODAY(),
      note: outLeg?.note || '',
      poolSpec: outPools.length ? outPools.map((p) => ({ poolId: p.poolId, amount: String(Math.abs(Number(p.amount) || 0)) })) : [],
      error: '',
    })
  }, [open, transferId, defaultFromAccountId])

  if (!form) return null

  const setF = (patch) => setForm((f) => ({ ...f, ...patch }))

  const fromAcc = form.fromAccountId ? accountById.get(form.fromAccountId) : null
  const toAcc = form.toAccountId ? accountById.get(form.toAccountId) : null
  const sameFx = !!(fromAcc && toAcc && (fromAcc.currency || 'CNY') === (toAcc.currency || 'CNY'))

  /** 切换账户时按币种换算率自动填汇率（无换算率则留空待手动填写） */
  const onPick = (which, id) => {
    setForm((f) => {
      const F = which === 'from' ? id : f.fromAccountId
      const T = which === 'to' ? id : f.toAccountId
      const fa = accountById.get(F)
      const ta = accountById.get(T)
      let rate
      if (fa && ta && (fa.currency || 'CNY') === (ta.currency || 'CNY')) rate = '1'
      else if (fa && ta) {
        const ir = impliedRate(fa.currency || 'CNY', ta.currency || 'CNY', (c) => currencyRateToCny(currencies, c))
        rate = ir == null ? '' : String(ir)
      } else rate = f.rate
      return { ...f, [which === 'from' ? 'fromAccountId' : 'toAccountId']: id, rate, error: '' }
    })
  }

  const swap = () => {
    setForm((f) => {
      const fa = accountById.get(f.toAccountId)
      const ta = accountById.get(f.fromAccountId)
      let rate
      if (fa && ta && (fa.currency || 'CNY') === (ta.currency || 'CNY')) rate = '1'
      else if (fa && ta) {
        const ir = impliedRate(fa.currency || 'CNY', ta.currency || 'CNY', (c) => currencyRateToCny(currencies, c))
        rate = ir == null ? '' : String(ir)
      } else rate = f.rate
      return { ...f, fromAccountId: f.toAccountId, toAccountId: f.fromAccountId, rate, error: '' }
    })
  }

  const amountNum = computeAmount(form.amount)
  const validAmount = amountNum != null && amountNum > 0
  const effectiveRate = sameFx ? 1 : Number(form.rate) > 0 ? Number(form.rate) : 0
  const inAmount = validAmount && effectiveRate > 0 ? round2(amountNum * effectiveRate) : null

  const accountList = (() => {
    const src = new Map(activeAccounts(accounts).map((a) => [a.id, a]))
    if (form.fromAccountId && !src.has(form.fromAccountId) && accountById.has(form.fromAccountId)) {
      src.set(form.fromAccountId, accountById.get(form.fromAccountId))
    }
    if (form.toAccountId && !src.has(form.toAccountId) && accountById.has(form.toAccountId)) {
      src.set(form.toAccountId, accountById.get(form.toAccountId))
    }
    return [...src.values()]
  })()

  const sourcePoolIds = (pools || []).filter((p) => !p.archived).map((p) => p.id)

  const projection = (() => {
    if (!form.fromAccountId || !form.toAccountId) return null
    if (!validAmount || effectiveRate <= 0) return null
    const useAutoWeights = !form.poolSpec || form.poolSpec.length === 0
    return buildTransferProjection({
      fromAccountId: form.fromAccountId,
      toAccountId: form.toAccountId,
      amount: amountNum,
      rate: effectiveRate,
      allocations,
      sourcePoolIds,
      poolSpec: useAutoWeights ? undefined : form.poolSpec,
    })
  })()

  const allocKey = (accountId, poolId) => `${accountId}|${poolId}`
  const allocMap = (() => {
    const m = new Map()
    ;(allocations || []).forEach((al) => m.set(allocKey(al.accountId, al.poolId), Number(al.amount) || 0))
    return m
  })()

  const fromBal = fromAcc ? getAccountCurrentBalance(fromAcc, snapshots, otherRecords) : 0
  const toBal = toAcc ? getAccountCurrentBalance(toAcc, snapshots, otherRecords) : 0

  const save = () => {
    if (!form.fromAccountId || !form.toAccountId) return setF({ error: '请选择转出与转入账户' })
    if (form.fromAccountId === form.toAccountId) return setF({ error: '转出与转入账户不能相同' })
    if (!validAmount) return setF({ error: '请输入正确的转账金额' })
    if (effectiveRate <= 0) return setF({ error: '请输入正确的汇率' })
    if (!form.date) return setF({ error: '请选择日期' })
    const poolSpecNorm = normalizePoolSpec(form.poolSpec, -1)
    if (poolSpecNorm) {
      const sum = poolSpecNorm.reduce((s, p) => s + Math.abs(p.amount), 0)
      if (round2(sum) > round2(amountNum) + 0.005) {
        return setF({ error: `分配到资产池的金额合计（${round2(sum)}）不能超过转出金额（${round2(amountNum)}）` })
      }
    }
    const payload = {
      fromAccountId: form.fromAccountId,
      toAccountId: form.toAccountId,
      amount: Math.round(amountNum * 100) / 100,
      rate: effectiveRate,
      date: form.date,
      note: String(form.note || '').trim(),
      poolSpec: poolSpecNorm,
    }
    const res = transferId ? updateTransfer(transferId, payload) : addTransfer(payload)
    if (!res.ok) return setF({ error: res.error || '保存失败，请重试' })
    onClose()
  }

  const remove = () => {
    if (!transferId) return
    if (!window.confirm('删除这笔账户间转账？将同时撤销两条账户的记录与池分配变动。')) return
    const res = removeTransfer(transferId)
    if (!res.ok) window.alert(res.error || '删除失败，请重试')
    else onClose()
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={transferId ? '编辑转账' : '账户间转账'}
    >
      <div className="space-y-3">
        <p className="text-xs text-slate-400">
          源账户按既有池分配占比扣减，目标账户镜像注入同一批池（池合计总额不变）。两边的可变现资金与资产池分配自动同步，无需手动拆池。
        </p>

        <div>
          <label className="text-xs text-slate-500 dark:text-slate-400 mb-1 block">日期</label>
          <Input type="date" value={form.date} onChange={(e) => setF({ date: e.target.value })} />
        </div>

        <div>
          <label className="text-xs text-slate-500 dark:text-slate-400 mb-1 block">转出账户（源）</label>
          <AccountPicker accounts={accountList} value={form.fromAccountId} onChange={(v) => onPick('from', v)} placeholder="选择转出账户" />
        </div>

        <div>
          <label className="text-xs text-slate-500 dark:text-slate-400 mb-1 block">
            转入账户（目标）
            <button type="button" onClick={swap} className="ml-2 inline-flex items-center gap-0.5 text-brand-600 dark:text-brand-300 font-medium">
              <ArrowLeftRight className="w-3 h-3" /> 交换方向
            </button>
          </label>
          <AccountPicker accounts={accountList} value={form.toAccountId} onChange={(v) => onPick('to', v)} placeholder="选择转入账户" />
        </div>

        {fromAcc && toAcc && (
          <div>
            <label className="text-xs text-slate-500 dark:text-slate-400 mb-1 block">用途（资产池）</label>
            <div className="space-y-2">
              <Select
                value={form.poolSpec && form.poolSpec.length ? 'manual' : 'auto'}
                onChange={(v) => setF({ poolSpec: v === 'manual' ? [{ poolId: '', amount: '' }] : [] })}
                options={[
                  { value: 'auto', label: '自动按账户占比（源账户现有分配权重）' },
                  { value: 'manual', label: '手动指定池分配' },
                ]}
              />
              {(form.poolSpec || []).length > 0 && (
                <div className="space-y-2">
                  {form.poolSpec.map((row, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <div className="flex-1 min-w-0">
                        <Select
                          value={row.poolId}
                          onChange={(v) => setF({ poolSpec: form.poolSpec.map((r, i) => (i === idx ? { ...r, poolId: v } : r)) })}
                          placeholder="选择资产池"
                          options={[{ value: '', label: '不关联' }].concat(
                            activePools(pools)
                              .filter((p) => !form.poolSpec.some((r, i) => i !== idx && r.poolId === p.id))
                              .map((p) => ({ value: p.id, label: p.name }))
                          )}
                        />
                      </div>
                      <div className="relative w-28 shrink-0">
                        <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 text-xs pointer-events-none">
                          {fromAcc.currency || 'CNY'}
                        </span>
                        <Input
                          type="number"
                          inputMode="decimal"
                          min="0"
                          step="0.01"
                          className="pl-7 tabular-nums"
                          value={row.amount}
                          onChange={(e) => setF({ poolSpec: form.poolSpec.map((r, i) => (i === idx ? { ...r, amount: e.target.value } : r)) })}
                          placeholder="0"
                        />
                      </div>
                      {form.poolSpec.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setF({ poolSpec: form.poolSpec.filter((_, i) => i !== idx) })}
                          className="p-2 rounded-md text-slate-400 hover:text-expense hover:bg-slate-100 dark:hover:bg-slate-700 shrink-0"
                          aria-label="移除该资产池"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                  <div className="flex items-center gap-3">
                    {activePools(pools).length > form.poolSpec.length && (
                      <button type="button" onClick={() => setF({ poolSpec: [...(form.poolSpec || []), { poolId: '', amount: '' }] })} className="text-xs text-brand-600 dark:text-brand-300 font-medium">
                        <Plus className="w-3.5 h-3.5 inline-block mr-1" /> 再加一个资产池
                      </button>
                    )}
                    {form.poolSpec.some((r) => r.poolId && !Number(r.amount)) && (
                      <p className="text-[11px] text-slate-400">请为每个选中的池填写金额</p>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        <div>
          <label className="text-xs text-slate-500 dark:text-slate-400 mb-1 block">
            转出金额{fromAcc ? `（${fromAcc.currency || 'CNY'}）` : ''}
          </label>
          <div className="relative">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-sm pointer-events-none">
              {fromAcc ? currencyDef(fromAcc, currencies).symbol : '¥'}
            </span>
            <Input
              type="number"
              inputMode="decimal"
              min="0"
              step="0.01"
              className="pl-8 tabular-nums"
              value={form.amount}
              onChange={(e) => setF({ amount: e.target.value })}
              placeholder="0.00"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="text-xs text-slate-500 dark:text-slate-400 mb-1 block">
              汇率{sameFx ? '（同币种）' : ''}
            </label>
            <Input
              type="number"
              inputMode="decimal"
              min="0"
              step="any"
              className="tabular-nums"
              value={form.rate}
              disabled={sameFx}
              onChange={(e) => setF({ rate: e.target.value })}
              placeholder="1"
            />
          </div>
          <div>
            <label className="text-xs text-slate-500 dark:text-slate-400 mb-1 block">
              转入金额{toAcc ? `（${toAcc.currency || 'CNY'}）` : ''}
            </label>
            <div className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-700/40 flex items-center justify-end text-sm font-semibold tabular-nums">
              {inAmount == null
                ? '—'
                : formatCurrencyValue(inAmount, currencyDef(toAcc, currencies))}
            </div>
          </div>
        </div>
        {fromAcc && toAcc && !sameFx && (
          <p className="text-[11px] text-slate-400">
            1 {fromAcc.currency || 'CNY'} = {form.rate || '?'} {toAcc.currency || 'CNY'}（按币种换算率自动填写，可手动修改）
          </p>
        )}

        {(fromAcc || toAcc) && (
          <div className="rounded-xl bg-slate-50 dark:bg-slate-700/40 px-3 py-2.5 space-y-1.5">
            {fromAcc && (
              <div className="flex items-center justify-between text-sm">
                <span className="text-slate-500 dark:text-slate-400">转出方余额</span>
                <span className="font-semibold tabular-nums">
                  {validAmount
                    ? formatCurrencyValue(round2(fromBal - amountNum), currencyDef(fromAcc, currencies))
                    : formatCurrencyValue(fromBal, currencyDef(fromAcc, currencies))}
                  {validAmount && (
                    <span className="ml-1.5 text-xs font-normal text-slate-400">
                      = {formatCurrencyValue(fromBal, currencyDef(fromAcc, currencies))} − {formatCurrencyValue(amountNum, currencyDef(fromAcc, currencies))}
                    </span>
                  )}
                </span>
              </div>
            )}
            {toAcc && (
              <div className="flex items-center justify-between text-sm">
                <span className="text-slate-500 dark:text-slate-400">转入方余额</span>
                <span className="font-semibold tabular-nums">
                  {validAmount && inAmount != null
                    ? formatCurrencyValue(round2(toBal + inAmount), currencyDef(toAcc, currencies))
                    : formatCurrencyValue(toBal, currencyDef(toAcc, currencies))}
                  {validAmount && inAmount != null && (
                    <span className="ml-1.5 text-xs font-normal text-slate-400">
                      = {formatCurrencyValue(toBal, currencyDef(toAcc, currencies))} + {formatCurrencyValue(inAmount, currencyDef(toAcc, currencies))}
                    </span>
                  )}
                </span>
              </div>
            )}
            {projection && (
              <div className="pt-1.5 border-t border-slate-200/70 dark:border-slate-600/60">
                {projection.fromPoolWeights.length === 0 ? (
                  <p className="text-[11px] text-slate-400">
                    转出方账户尚未做资金分配，本笔转账不涉及资产池。
                  </p>
                ) : (
                  <>
                    <p className="text-[11px] text-slate-400 mb-1">按占比同步各资产池（池合计总额不变）：</p>
                    <div className="space-y-1">
                      {projection.fromPoolWeights.map((w) => {
                        const pool = poolById.get(w.poolId)
                        const outShare = projection.outPools.find((p) => p.poolId === w.poolId)?.amount || 0
                        const inShare = projection.inPools.find((p) => p.poolId === w.poolId)?.amount || 0
                        const curAlloc = Number(allocMap.get(allocKey(form.fromAccountId, w.poolId)) || 0)
                        return (
                          <div key={w.poolId} className="flex items-center justify-between text-xs">
                            <span className="text-slate-500 dark:text-slate-400 truncate">
                              {pool?.name || '资产池'}
                              <span className="ml-1 text-[10px] text-slate-400">
                                {Math.round(Number(w.weight) * 1000) / 10}% · 现 {formatCurrencyValue(curAlloc, currencyDef(fromAcc, currencies))}
                              </span>
                            </span>
                            <span className="tabular-nums shrink-0">
                              <span className="text-expense">
                                −{formatCurrencyValue(Math.abs(outShare), currencyDef(fromAcc, currencies))}
                              </span>
                              <span className="text-slate-400 mx-1">→</span>
                              <span className="text-income">
                                +{formatCurrencyValue(Math.abs(inShare), currencyDef(toAcc, currencies))}
                              </span>
                            </span>
                          </div>
                        )
                      })}
                    </div>
                  </>
                )}
              </div>
            )}
            {validAmount && inAmount == null && (
              <p className="text-[11px] text-amber-700 dark:text-amber-400">
                请先填写正确的汇率，才能预览目标账户到账金额。
              </p>
            )}
          </div>
        )}

        <div>
          <label className="text-xs text-slate-500 dark:text-slate-400 mb-1 block">备注</label>
          <Input value={form.note} onChange={(e) => setF({ note: e.target.value })} placeholder="可填写备注（选填）" maxLength={100} />
        </div>

        {form.error && <p className="text-sm text-expense">{form.error}</p>}

        <div className="flex gap-2 pt-1">
          {transferId && (
            <Button variant="secondary" leftIcon={<Trash2 className="w-4 h-4" />} className="!text-expense" onClick={remove}>
              删除整个转账
            </Button>
          )}
          <div className="flex gap-2 flex-1 justify-end">
            <Button variant="secondary" onClick={onClose}>取消</Button>
            <Button onClick={save}>保存</Button>
          </div>
        </div>
      </div>
    </Modal>
  )
}

export default TransferModal