import { useState, useEffect } from 'react'
import usePoolStore from '@/store/usePoolStore'
import useAllocationStore from '@/store/useAllocationStore'
import useSnapshotStore from '@/store/useSnapshotStore'
import useAssetChangeStore from '@/store/useAssetChangeStore'
import useCurrencyStore from '@/store/useCurrencyStore'
import { getAccountCurrentBalance } from '@/lib/assets'
import { allocationsForAccount, validateAllocations } from '@/lib/pools'
import { currencyByCode, formatCurrencyPrecise } from '@/lib/currencies'
import { evalExpr, hasOperator } from '@/lib/math'
import { USER_LABEL } from '@/lib/users'
import Modal from '@/components/ui/Modal'
import Button from '@/components/ui/Button'
import Input from '@/components/ui/Input'

const symbolPadClass = (symbol) => {
  const len = String(symbol || '').trim().length
  if (len <= 1) return '!pl-8'
  if (len === 2) return '!pl-12'
  if (len === 3) return '!pl-14'
  return '!pl-16'
}

function accountCurrencyDef(account, currencies) {
  return (
    currencyByCode(currencies, account.currency) || {
      code: account.currency || 'CNY',
      symbol: account.currency || 'CNY',
      decimals: 2,
    }
  )
}

function parsePoolInput(raw) {
  const trimmed = String(raw ?? '').trim()
  if (!trimmed) return { ok: true, value: 0, error: '' }
  const res = evalExpr(trimmed)
  if (!res.ok) return { ok: false, value: 0, error: res.error || '表达式无效' }
  return { ok: true, value: Math.round(res.value * 100) / 100, error: '' }
}

function AllocationModal({ open, onClose, account }) {
  const pools = usePoolStore((s) => s.pools)
  const { allocations, replaceForAccount } = useAllocationStore()
  const snapshots = useSnapshotStore((s) => s.snapshots)
  const assetChanges = useAssetChangeStore((s) => s.records)
  const currencies = useCurrencyStore((s) => s.currencies)

  const livePools = (pools || []).filter((p) => p && !p.deletedAt && !p.archived)
  const [selected, setSelected] = useState({})
  const [error, setError] = useState('')

  useEffect(() => {
    if (!open || !account) return
    setError('')
    const existing = allocationsForAccount(account.id, allocations)
    const init = {}
    livePools.forEach((p) => {
      const found = existing.find((a) => a.poolId === p.id)
      init[p.id] = found ? Number(found.amount).toFixed(2) : ''
    })
    setSelected(init)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, account])

  if (!open || !account) return null

  const balance = Math.round((Number(getAccountCurrentBalance(account, snapshots, assetChanges)) || 0) * 100) / 100
  const curDef = accountCurrencyDef(account, currencies)

  const parsedByPool = {}
  let totalSelected = 0
  let hasInvalidExpr = false
  livePools.forEach((p) => {
    const raw = selected[p.id] || ''
    const parsed = parsePoolInput(raw)
    parsedByPool[p.id] = parsed
    if (!parsed.ok) hasInvalidExpr = true
    else totalSelected += parsed.value
  })
  totalSelected = Math.round(totalSelected * 100) / 100
  const remaining = Math.round((balance - totalSelected) * 100) / 100
  const overdraft = Math.round((totalSelected - balance) * 100) / 100
  const isOver = totalSelected > balance + 0.005

  const ownerLabel =
    account.ownerId && account.ownerId !== 'unassigned' ? USER_LABEL(account.ownerId) : ''

  const handleAssignAll = (targetPoolId) => {
    const next = {}
    livePools.forEach((p) => {
      next[p.id] = p.id === targetPoolId && balance > 0 ? balance.toFixed(2) : ''
    })
    setError('')
    setSelected(next)
  }

  const handleBlur = (poolId) => {
    const raw = selected[poolId] || ''
    if (!String(raw).trim()) return
    const parsed = parsePoolInput(raw)
    if (parsed.ok) {
      setSelected((prev) => ({
        ...prev,
        [poolId]: parsed.value === 0 ? '' : parsed.value.toFixed(2),
      }))
    }
  }

  const handleSave = () => {
    if (hasInvalidExpr) {
      setError('请先修正无效的计算表达式')
      return
    }
    const entries = livePools.map((p) => ({
      poolId: p.id,
      amount: parsedByPool[p.id]?.value || 0,
    }))
    const v = validateAllocations(balance, entries)
    if (!v.ok) {
      setError(v.message)
      return
    }

    const existing = allocationsForAccount(account.id, allocations)
    const accountCurrency = (account.currency || 'CNY').toUpperCase()
    const hasCurrencyMismatch = existing.some(
      (al) => al.currency && al.currency.toUpperCase() !== accountCurrency
    )
    if (hasCurrencyMismatch) {
      if (!window.confirm('该账户已有分配的币种与账户币种不一致，请检查后手动调整。是否继续保存？')) return
    }

    const filtered = entries.filter((e) => e.amount > 0)
    replaceForAccount(account.id, filtered, accountCurrency)
    onClose()
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="资金分配"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            取消
          </Button>
          <Button onClick={handleSave} disabled={isOver || hasInvalidExpr}>
            保存
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {/* 账户信息与实时汇总（与余额放在一起，置顶展示） */}
        <div className="rounded-xl bg-slate-50 dark:bg-slate-700/40 px-3 py-2.5 space-y-2.5">
          <div>
            <p className="text-sm font-medium truncate">{account.name}</p>
            <p className="text-xs text-slate-400 mt-0.5">
              {curDef.code}
              {ownerLabel && ` · ${ownerLabel}`} · 按账户分配（支持 + − 运算）
            </p>
          </div>
          <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-600/60">
            <div className="min-w-0">
              <p className="text-[11px] text-slate-400 dark:text-slate-500">当前余额</p>
              <p className="text-sm font-semibold tabular-nums truncate text-slate-900 dark:text-white mt-0.5">
                {formatCurrencyPrecise(balance, curDef)}
              </p>
            </div>
            <div className="min-w-0">
              <p className="text-[11px] text-slate-400 dark:text-slate-500">已分配</p>
              <p className="text-sm font-semibold tabular-nums truncate text-slate-700 dark:text-slate-200 mt-0.5">
                {formatCurrencyPrecise(totalSelected, curDef)}
              </p>
            </div>
            <div className="min-w-0 text-right">
              <p className="text-[11px] text-slate-400 dark:text-slate-500">未分配</p>
              <p
                className={`text-sm font-semibold tabular-nums truncate mt-0.5 ${
                  remaining < -0.005 ? 'text-expense' : 'text-slate-700 dark:text-slate-200'
                }`}
              >
                {formatCurrencyPrecise(Math.abs(remaining) < 0.005 ? 0 : remaining, curDef)}
              </p>
            </div>
          </div>
          {isOver && (
            <p className="text-xs text-expense">
              分配金额超出当前余额 {formatCurrencyPrecise(overdraft, curDef)}，保存已禁用
            </p>
          )}
          {error && <p className="text-xs text-expense">{error}</p>}
        </div>

        {/* 各资产池输入 */}
        <div className="space-y-3">
          {livePools.map((p) => {
            const raw = selected[p.id] || ''
            const parsed = parsedByPool[p.id]
            const showExprPreview = raw && hasOperator(raw) && parsed?.ok
            const showExprError = raw && !parsed?.ok
            return (
              <div key={p.id}>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {p.name}
                  </label>
                  <div className="flex items-center gap-2 shrink-0">
                    {showExprPreview && (
                      <span className="text-[11px] text-slate-400 dark:text-slate-500 tabular-nums">
                        = {formatCurrencyPrecise(parsed.value, curDef)}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => handleAssignAll(p.id)}
                      disabled={balance <= 0}
                      className="text-[11px] font-medium text-[#44754d] dark:text-[#90c99a] hover:underline disabled:opacity-40 disabled:no-underline"
                    >
                      全部分配
                    </button>
                  </div>
                </div>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-sm pointer-events-none">
                    {curDef.symbol}
                  </span>
                  <Input
                    type="text"
                    inputMode="decimal"
                    className={`${symbolPadClass(curDef.symbol)} tabular-nums ${
                      showExprError ? '!border-expense focus:!border-expense' : ''
                    }`}
                    value={raw}
                    onChange={(e) => {
                      setError('')
                      setSelected((prev) => ({ ...prev, [p.id]: e.target.value }))
                    }}
                    onBlur={() => handleBlur(p.id)}
                    placeholder="0.00"
                  />
                </div>
                {showExprError && (
                  <p className="text-[11px] text-expense mt-1">{parsed.error}</p>
                )}
              </div>
            )
          })}
          {livePools.length === 0 && (
            <p className="text-sm text-slate-400">还没有可用资产池，请先在「资产池」中创建。</p>
          )}
        </div>
      </div>
    </Modal>
  )
}

export { AllocationModal }
export default AllocationModal
