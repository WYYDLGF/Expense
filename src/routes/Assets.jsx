import { useMemo, useState } from 'react'
import clsx from 'clsx'
import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip } from 'recharts'
import useAssetStore from '@/store/useAssetStore'
import useSnapshotStore from '@/store/useSnapshotStore'
import usePoolStore from '@/store/usePoolStore'
import useAllocationStore from '@/store/useAllocationStore'
import useCurrencyStore from '@/store/useCurrencyStore'
import useAssetChangeStore from '@/store/useAssetChangeStore'
import usePrivacyStore, { maskAmount } from '@/store/usePrivacyStore'
import { totalsByOwnerByCurrency, activeAccounts } from '@/lib/assets'
import { totalAllocatedByCurrency, poolSummaries } from '@/lib/pools'
import { currencyByCode, currencyRateToCny, formatCurrencyValue, formatCurrencyInteger } from '@/lib/currencies'
import { Card } from '@/components/ui/Card'
import SegmentedControl from '@/components/ui/SegmentedControl'
import AssetManager from '@/components/assets/AssetManager'
import PoolManager from '@/components/assets/PoolManager'
import AssetAllocationSummary from '@/components/assets/AssetAllocationSummary'
import { Wallet } from 'lucide-react'

const VIEW_OPTIONS = [
  { value: 'accounts', label: '按账户' },
  { value: 'pools', label: '按用途' },
  { value: 'allocation', label: '按配置' },
]

const OWNER_OPTIONS = [
  { value: 'family', label: '家庭' },
  { value: 'rll', label: 'RLL' },
  { value: 'wyy', label: 'WYY' },
]

const CURRENCY_TINTS = {
  CNY: { cls: 'bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-100', hex: '#5d9b67' },
  HKD: { cls: 'bg-teal-50 text-teal-700 dark:bg-teal-500/15 dark:text-teal-300', hex: '#5c9489' },
  USD: { cls: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300', hex: '#8ab890' },
  EUR: { cls: 'bg-slate-100 text-slate-700 dark:bg-slate-700/50 dark:text-slate-200', hex: '#7b8fa1' },
  JPY: { cls: 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300', hex: '#d09446' },
  THB: { cls: 'bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300', hex: '#d17a62' },
  AUD: { cls: 'bg-sky-50 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300', hex: '#6d98a8' },
}

export function Assets() {
  const { assets } = useAssetStore()
  const { snapshots } = useSnapshotStore()
  const { records: assetChanges } = useAssetChangeStore()
  const { pools } = usePoolStore()
  const { allocations } = useAllocationStore()
  const { currencies } = useCurrencyStore()
  const { hidden } = usePrivacyStore()

  const [view, setView] = useState('accounts')
  const [ownerFilter, setOwnerFilter] = useState('family')

  const activeAccountsList = activeAccounts(assets || [])
  const familyByCurrency = totalsByOwnerByCurrency(assets, snapshots, assetChanges)
  const allocateCurrencyList = totalAllocatedByCurrency(allocations)
  const summaries = poolSummaries(pools, allocations, assets, snapshots, assetChanges, currencies)
  const activePoolsCount = summaries.filter((s) => !s.pool.archived).length

  const displayCurrencyList = useMemo(() => {
    const map = ownerFilter === 'family' ? familyByCurrency.family : familyByCurrency[ownerFilter] || new Map()
    return Array.from(map.entries())
      .map(([code, total]) => ({
        code,
        total,
        cny: total * currencyRateToCny(currencies, code),
      }))
      .sort((a, b) => b.cny - a.cny)
  }, [familyByCurrency, ownerFilter, currencies])

  const memberBalanceCount = ownerFilter === 'family'
    ? activeAccountsList.length
    : activeAccountsList.filter((a) => (ownerFilter === 'unassigned' ? !a.ownerId || a.ownerId === 'unassigned' : a.ownerId === ownerFilter)).length

  const cnyDef = currencyByCode(currencies, 'CNY') || { code: 'CNY', symbol: '¥', decimals: 2 }
  const grandTotalCny = Math.round(displayCurrencyList.reduce((s, x) => s + x.cny, 0) * 100) / 100
  const missingRateCodes = displayCurrencyList.filter((x) => currencyRateToCny(currencies, x.code) <= 0).map((x) => x.code)

  const positiveCnySum = displayCurrencyList.filter((x) => x.cny > 0).reduce((s, x) => s + x.cny, 0)
  const pieData = displayCurrencyList
    .filter((x) => x.cny > 0)
    .map((x) => ({
      name: x.code,
      value: Math.round(x.cny),
      pct: positiveCnySum > 0 ? (x.cny / positiveCnySum) * 100 : 0,
      color: (CURRENCY_TINTS[x.code] || {}).hex || '#9ca3af',
    }))

  return (
    <div className="space-y-4">
      <Card>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
          <div className="w-full sm:w-64">
            <SegmentedControl
              options={OWNER_OPTIONS}
              value={ownerFilter}
              onChange={setOwnerFilter}
              className="w-full"
            />
          </div>
          {memberBalanceCount > 0 && (
            <div className="text-xs text-slate-400 dark:text-slate-500">
              {memberBalanceCount} 个活跃账户
              {allocateCurrencyList.length > 0 && ownerFilter === 'family' && <> · {activePoolsCount} 个资产池</>}
            </div>
          )}
        </div>

        {displayCurrencyList.length === 0 ? (
          <div className="py-6 text-center">
            <Wallet className="w-6 h-6 text-slate-300 dark:text-slate-600 mx-auto mb-1" />
            <p className="text-sm text-slate-500">暂无资产</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            <div className="lg:col-span-5 rounded-2xl border border-stone-200/80 dark:border-slate-700 bg-stone-50/70 dark:bg-slate-800/50 px-5 py-4 flex flex-col justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-stone-500 dark:text-slate-400 mb-1">
                  总资产
                  {ownerFilter !== 'family' && ownerFilter !== 'unassigned' && (
                    <span className="ml-1 text-stone-400 dark:text-slate-500">（{ownerFilter.toUpperCase()}）</span>
                  )}
                </p>
                <p className="text-xl sm:text-[23px] leading-tight font-semibold tabular-nums tracking-tight text-stone-900 dark:text-white">
                  {maskAmount(formatCurrencyValue(grandTotalCny, cnyDef), hidden)}
                </p>
                {missingRateCodes.length > 0 && (
                  <p className="text-[11px] text-amber-600 dark:text-amber-400 mt-1">
                    {missingRateCodes.join('、')} 汇率未设置，未计入总额
                  </p>
                )}
              </div>
              {pieData.length > 1 && (
                <div className="pt-3 border-t border-stone-200/70 dark:border-slate-700/70 flex-1 flex flex-col sm:flex-row items-center gap-4">
                  <div className="w-32 h-32 sm:w-36 sm:h-36 shrink-0">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie data={pieData} innerRadius={38} outerRadius={60} dataKey="value" paddingAngle={2} stroke="none">
                          {pieData.map((entry) => (
                            <Cell key={entry.name} fill={entry.color} />
                          ))}
                        </Pie>
                        <Tooltip
                          formatter={(v, name, props) => [
                            `${props?.payload?.pct?.toFixed(1) || '0.0'}%`,
                            name,
                          ]}
                          contentStyle={{ borderRadius: '10px', border: '1px solid #e7e5e4', fontSize: '12px' }}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="w-full flex-1 min-w-0 space-y-2 text-xs">
                    {pieData.map((entry) => (
                      <div key={entry.name} className="space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 min-w-0">
                            <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: entry.color }} />
                            <span className="text-stone-700 dark:text-slate-200 font-medium truncate">{entry.name}</span>
                          </span>
                          <span className="tabular-nums font-semibold text-stone-700 dark:text-slate-200 shrink-0">
                            {entry.pct.toFixed(1)}%
                          </span>
                        </div>
                        <div className="h-1.5 rounded-full bg-stone-200/70 dark:bg-slate-700/70 overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all duration-500"
                            style={{ width: `${Math.max(entry.pct, 1.5)}%`, backgroundColor: entry.color }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="lg:col-span-7 flex flex-col justify-center">
              <div className="grid gap-2 grid-cols-2">
                {displayCurrencyList.map(({ code, total, cny }) => {
                  const cur = currencyByCode(currencies, code)
                  const rate = currencyRateToCny(currencies, code)
                  const tint = CURRENCY_TINTS[code]?.cls || 'bg-stone-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300'
                  return (
                    <div
                      key={code}
                      className="flex items-center gap-2 sm:gap-2.5 rounded-xl border border-stone-200/70 dark:border-slate-800 bg-stone-50/70 dark:bg-slate-800/40 px-2.5 sm:px-3 py-2 min-w-0"
                    >
                      <span className={`w-8 h-8 sm:w-9 sm:h-9 shrink-0 rounded-lg flex items-center justify-center text-[10px] sm:text-xs font-bold ${tint}`}>
                        {code}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-[10px] sm:text-[11px] text-slate-400 dark:text-slate-500 truncate">
                          {cur?.name || code}
                        </p>
                        <div className="flex flex-col">
                          <p className="text-xs sm:text-sm font-semibold tabular-nums truncate">
                            {maskAmount(formatCurrencyInteger(total, cur), hidden)}
                          </p>
                          {rate > 0 && (
                            <span className="text-[10px] sm:text-[11px] font-medium text-slate-400 tabular-nums truncate">
                              ≈ {maskAmount(formatCurrencyInteger(cny, cnyDef), hidden)}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>
        )}
      </Card>

      <div className="max-w-md">
        <SegmentedControl
          options={VIEW_OPTIONS}
          value={view}
          onChange={setView}
          className="w-full"
        />
      </div>

      {view === 'accounts' ? (
        <AssetManager ownerFilter={ownerFilter} />
      ) : view === 'pools' ? (
        <PoolManager embedded />
      ) : (
        <AssetAllocationSummary ownerFilter={ownerFilter} />
      )}
    </div>
  )
}

export default Assets
