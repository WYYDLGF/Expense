import { useState, useEffect } from 'react'
import usePoolStore from '@/store/usePoolStore'
import useAllocationStore from '@/store/useAllocationStore'
import useAssetStore from '@/store/useAssetStore'
import useCurrencyStore from '@/store/useCurrencyStore'
import { poolComposition } from '@/lib/pools'
import { currencyByCode, formatCurrencyValue } from '@/lib/currencies'
import { typeLabel } from '@/lib/assetAccountTypes'
import useAssetAccountTypeStore from '@/store/useAssetAccountTypeStore'
import Modal from '@/components/ui/Modal'
import ProgressBar from '@/components/ui/ProgressBar'

export const PoolDetailModal = ({ open, onClose, pool, allocations, accounts, targetInfo }) => {
  const types = useAssetAccountTypeStore((s) => s.types)
  const currencies = useCurrencyStore((s) => s.currencies)
  const [composition, setComposition] = useState({ owners: [], total: 0, hasMismatch: false, mismatchSum: 0 })

  useEffect(() => {
    if (!pool || !open) return
    setComposition(poolComposition(pool.id, allocations, accounts, pool.currency || 'CNY'))
  }, [pool, open, allocations, accounts])

  if (!pool) return null

  const poolCurrency = pool.currency || 'CNY'
  const curDef = currencyByCode(currencies, poolCurrency)
  const cnyDef = currencyByCode(currencies, 'CNY') || { code: 'CNY', symbol: '¥', decimals: 2 }

  return (
    <Modal open={open} onClose={onClose} title={`${pool.name} 资金构成`}>
      <div className="space-y-3">
        <div className="text-sm text-slate-500">
          {pool.description || '暂无说明'}
          <span className="ml-2 text-xs text-slate-400">
            币种：{curDef ? `${curDef.name}（${curDef.code}）` : poolCurrency}
          </span>
        </div>

        {targetInfo && (targetInfo.totalCny > 0 || targetInfo.target > 0) && (
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <div className="flex-1 min-w-0">
                {targetInfo.target > 0 ? (
                  <ProgressBar value={targetInfo.totalCny} max={targetInfo.target} />
                ) : (
                  <span className="block h-2" />
                )}
              </div>
              <span className="text-xs tabular-nums text-slate-500 shrink-0">
                {formatCurrencyValue(targetInfo.totalCny, cnyDef)}
                {targetInfo.target > 0 &&
                  ` / 目标 ${formatCurrencyValue(targetInfo.target, cnyDef)}（${Math.round((targetInfo.totalCny / targetInfo.target) * 100)}%）`}
              </span>
            </div>
            {targetInfo.byCurrency.length > 1 && (
              <div className="flex flex-wrap gap-x-3 gap-y-0.5">
                {targetInfo.byCurrency.map((c) => (
                  <span key={c.code} className="text-xs text-slate-400 tabular-nums">
                    {c.code} {formatCurrencyValue(c.amount, currencyByCode(currencies, c.code))}
                  </span>
                ))}
              </div>
            )}
            {targetInfo.missingRates.length > 0 && (
              <p className="text-[11px] text-amber-600">
                {targetInfo.missingRates.join('、')} 汇率未设置，未计入人民币总额
              </p>
            )}
          </div>
        )}

        {composition.owners.map((owner) => (
          <div key={owner.ownerId}>
            <p className="text-xs text-slate-400 mb-1">{owner.label}</p>
            <div className="space-y-1">
              {owner.accounts.map(({ account, amount }) => {
                const accountCur = currencyByCode(currencies, account.currency)
                const displayLabel = typeLabel(types, account.type)
                return (
                  <div
                    key={account.id}
                    className="flex items-center justify-between text-sm"
                  >
                    <span className="truncate mr-2">
                      {account.name}
                      <span className="text-xs text-slate-400 ml-1">{displayLabel}</span>
                    </span>
                    <span className="tabular-nums shrink-0">
                      {account.currency || 'CNY'} {formatCurrencyValue(amount, accountCur)}
                    </span>
                  </div>
                )
              })}
            </div>
          </div>
        ))}

        {composition.owners.length === 0 && (
          <p className="text-sm text-slate-400">尚无已确认的分配记录</p>
        )}
      </div>
    </Modal>
  )
}

export default PoolDetailModal