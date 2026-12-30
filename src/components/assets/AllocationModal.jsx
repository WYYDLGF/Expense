import { useState, useEffect } from 'react'
import usePoolStore from '@/store/usePoolStore'
import useAllocationStore from '@/store/useAllocationStore'
import useAssetStore from '@/store/useAssetStore'
import useSnapshotStore from '@/store/useSnapshotStore'
import useAssetChangeStore from '@/store/useAssetChangeStore'
import useCurrencyStore from '@/store/useCurrencyStore'
import { getAccountCurrentBalance } from '@/lib/assets'
import { allocationsForAccount, validateAllocations } from '@/lib/pools'
import { currencyByCode, formatCurrencyValue } from '@/lib/currencies'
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

function AllocationModal({ open, onClose, account }) {
  const pools = usePoolStore((s) => s.pools)
  const { allocations, replaceForAccount } = useAllocationStore()
  const assets = useAssetStore((s) => s.assets)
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
      init[p.id] = found ? String(found.amount) : ''
    })
    setSelected(init)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, account])

  if (!open || !account) return null

  const balance = getAccountCurrentBalance(account, snapshots, assetChanges)
  const curDef = accountCurrencyDef(account, currencies)

  let totalSelected = 0
  livePools.forEach((p) => {
    totalSelected += Number(selected[p.id]) || 0
  })
  totalSelected = Math.round(totalSelected * 100) / 100
  const remaining = Math.round((balance - totalSelected) * 100) / 100
  const overdraft = Math.round((totalSelected - balance) * 100) / 100
  const isOver = totalSelected > balance

  const ownerLabel =
    account.ownerId && account.ownerId !== 'unassigned' ? USER_LABEL(account.ownerId) : ''

  const handleSave = () => {
    const entries = livePools.map((p) => ({ poolId: p.id, amount: Number(selected[p.id]) || 0 }))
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
    replaceForAccount(account.id, filtered, (account.currency || 'CNY').toUpperCase())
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
          <Button onClick={handleSave} disabled={isOver}>
            保存
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {/* 账户信息 */}
        <div className="rounded-xl bg-slate-50 dark:bg-slate-700/40 px-3 py-2.5">
          <p className="text-sm font-medium truncate">{account.name}</p>
          <p className="text-xs text-slate-400 mt-0.5">
            {curDef.code}
            {ownerLabel && ` · ${ownerLabel}`} · 按账户分配
          </p>
          <p className="text-lg font-semibold tabular-nums mt-1">
            {formatCurrencyValue(balance, curDef)}
          </p>
        </div>

        {/* 各资产池输入 */}
        <div className="space-y-3">
          {livePools.map((p) => (
            <div key={p.id}>
              <label className="text-xs text-slate-500 dark:text-slate-400 mb-1 block">{p.name}</label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-sm pointer-events-none">
                  {curDef.symbol}
                </span>
                <Input
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="0.01"
                  className={`${symbolPadClass(curDef.symbol)} tabular-nums`}
                  value={selected[p.id] || ''}
                  onChange={(e) =>
                    setSelected((prev) => ({ ...prev, [p.id]: e.target.value }))
                  }
                  placeholder="0"
                />
              </div>
            </div>
          ))}
          {livePools.length === 0 && (
            <p className="text-sm text-slate-400">还没有可用资产池，请先在「资产池」中创建。</p>
          )}
        </div>

        {/* 汇总 */}
        <div className="rounded-xl border border-slate-100 dark:border-slate-700 px-3 py-2.5 space-y-1">
          <div className="flex items-center justify-between text-sm">
            <span className="text-slate-500 dark:text-slate-400">已分配</span>
            <span className="font-medium tabular-nums">{formatCurrencyValue(totalSelected, curDef)}</span>
          </div>
          <div className="flex items-center justify-between text-sm">
            <span className="text-slate-500 dark:text-slate-400">未分配</span>
            <span
              className={`font-medium tabular-nums ${remaining < 0 ? 'text-expense' : 'text-slate-600 dark:text-slate-300'}`}
            >
              {formatCurrencyValue(remaining, curDef)}
            </span>
          </div>
          {isOver && (
            <p className="text-xs text-expense mt-1">
              分配金额超出当前余额 {formatCurrencyValue(overdraft, curDef)}，保存已禁用
            </p>
          )}
          {error && <p className="text-xs text-expense mt-1">{error}</p>}
        </div>
      </div>
    </Modal>
  )
}

export { AllocationModal }
export default AllocationModal