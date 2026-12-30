import { useMemo } from 'react'
import { ShieldCheck, Folders } from 'lucide-react'
import { Card, CardHeader } from '@/components/ui/Card'
import ProgressBar from '@/components/ui/ProgressBar'
import { Empty } from '@/components/ui/Empty'
import useAssetStore from '@/store/useAssetStore'
import useSnapshotStore from '@/store/useSnapshotStore'
import useAssetChangeStore from '@/store/useAssetChangeStore'
import usePoolStore from '@/store/usePoolStore'
import useAllocationStore from '@/store/useAllocationStore'
import useCurrencyStore from '@/store/useCurrencyStore'
import { activeAccounts } from '@/lib/assets'
import { poolSummaries } from '@/lib/pools'
import { currencyByCode, formatCurrencyValue } from '@/lib/currencies'
import { RISK_LEVELS, riskTotalsByOwner } from '@/lib/riskLevels'

/** 风险等级进度条色（tailwind bg 类） */
const RISK_BAR_COLORS = {
  R0: 'bg-emerald-500',
  R1: 'bg-teal-500',
  R2: 'bg-sky-500',
  R3: 'bg-amber-500',
  R4: 'bg-orange-500',
  R5: 'bg-red-500',
}

/** 当前归属范围内的活跃账户 id（资产配置统计的过滤基础） */
const scopeIdsOf = (accounts, scope) => {
  const ids = new Set()
  activeAccounts(accounts || []).forEach((a) => {
    if (scope === 'family') {
      if (a.ownerId === 'rll' || a.ownerId === 'wyy') ids.add(a.id)
    } else if (a.ownerId === scope) {
      ids.add(a.id)
    }
  })
  return ids
}

export const AssetAllocationSummary = ({ ownerFilter = 'family' }) => {
  const { assets } = useAssetStore()
  const snapshots = useSnapshotStore((s) => s.snapshots)
  const assetChanges = useAssetChangeStore((s) => s.records)
  const pools = usePoolStore((s) => s.pools)
  const allocations = useAllocationStore((s) => s.allocations)
  const currencies = useCurrencyStore((s) => s.currencies)

  const view = 'risk'

  const scope = ownerFilter === 'unassigned' ? 'family' : ownerFilter
  const cnyDef = currencyByCode(currencies, 'CNY') || { code: 'CNY', symbol: '¥', decimals: 2 }

  const scopeIds = useMemo(() => scopeIdsOf(assets, scope), [assets, scope])
  const scopedAllocations = useMemo(
    () => (allocations || []).filter((al) => scopeIds.has(al.accountId)),
    [allocations, scopeIds]
  )

  /** 资产池汇总：仅复用现有 poolSummaries 逻辑，不修改其实现 */
  const poolRows = useMemo(() => {
    return poolSummaries(pools, scopedAllocations, assets, snapshots, assetChanges, currencies)
      .map((s) => ({ pool: s.pool, totalCny: s.totalCny, target: s.target, missingRates: s.missingRates }))
      .filter((r) => r.totalCny > 0 || r.target > 0)
      .sort((a, b) => b.totalCny - a.totalCny)
  }, [pools, scopedAllocations, assets, snapshots, assetChanges, currencies])
  const allocatedTotal = poolRows.reduce((s, r) => s + r.totalCny, 0)

  /** 风险等级汇总：scope 与家庭两个口径 */
  const risk = useMemo(
    () => riskTotalsByOwner(assets, snapshots, assetChanges, currencies, scope),
    [assets, snapshots, assetChanges, currencies, scope]
  )
  const family = useMemo(
    () => riskTotalsByOwner(assets, snapshots, assetChanges, currencies, 'family'),
    [assets, snapshots, assetChanges, currencies]
  )
  const riskRows = RISK_LEVELS.map((r) => ({ level: r, amount: risk.byRisk.get(r.value) || 0 }))
    .filter((r) => r.amount > 0)
  const unclassified = risk.byRisk.get(null) || 0
  const hasRiskData = risk.totalCny > 0 && (riskRows.length > 0 || unclassified > 0)

  return (
    <Card className="!p-4">
      <CardHeader
        title="风险等级配置分析"
      />

      {view === 'pools' ? (
        <>
          {poolRows.length === 0 ? (
            <Empty
              icon={<Folders className="w-8 h-8" />}
              title="暂无资产池分配"
              description="可在账户的「资金分配」中将余额划入资产池。"
            />
          ) : (
            <>
              <div className="text-[11px] text-slate-400 mb-2">
                共 {poolRows.length} 个资产池 · 已分配 {formatCurrencyValue(allocatedTotal, cnyDef)}
              </div>
              <div className="space-y-2.5">
                {poolRows.map(({ pool, totalCny, target }) => (
                  <div key={pool.id} className="flex items-center gap-3">
                    <span className="w-20 shrink-0 text-xs leading-tight text-slate-600 dark:text-slate-300">
                      {pool.name}
                    </span>
                    <div className="flex-1 min-w-0">
                      <ProgressBar
                        value={totalCny}
                        max={allocatedTotal > 0 ? allocatedTotal : 1}
                        color="bg-brand-500"
                      />
                      {target > 0 && (
                        <p className="text-[10px] text-slate-400 mt-0.5">
                          目标 {formatCurrencyValue(target, cnyDef)}
                        </p>
                      )}
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="text-xs font-semibold tabular-nums">
                        {formatCurrencyValue(totalCny, cnyDef)}
                      </p>
                      <p className="text-[10px] text-slate-400 tabular-nums">
                        {allocatedTotal > 0 ? ((totalCny / allocatedTotal) * 100).toFixed(1) : '0'}%
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </>
      ) : (
        <>
          <div className="text-[11px] text-slate-400 mb-2 flex items-center gap-1">
            <ShieldCheck className="w-3 h-3" />
            共 {scopeIds.size} 个账户 · 风险配置 {formatCurrencyValue(risk.totalCny, cnyDef)}
          </div>

          {!hasRiskData ? (
            <Empty
              icon={<ShieldCheck className="w-8 h-8" />}
              title="暂未设置风险等级"
              description="可在「账户编辑」中为账户设置风险等级，即可查看资产配置分析。"
            />
          ) : (
            <>
              <div className="space-y-2.5">
                {riskRows.map(({ level, amount }) => {
                  const share = family.totalCny > 0 ? (amount / family.totalCny) * 100 : 0
                  return (
                    <div key={level.value} className="flex items-center gap-3">
                      <span
                        className="w-9 shrink-0 text-[10px] font-bold px-1.5 py-1 rounded-md text-center"
                        style={{
                          backgroundColor: level.color ? `${level.color}22` : undefined,
                          color: level.color,
                        }}
                      >
                        {level.short}
                      </span>
                      <span className="w-20 shrink-0 text-xs leading-tight text-slate-600 dark:text-slate-300">
                        {level.name}
                      </span>
                      <div className="flex-1 min-w-0">
                        <ProgressBar
                          value={amount}
                          max={risk.totalCny > 0 ? risk.totalCny : 1}
                          color={RISK_BAR_COLORS[level.value]}
                        />
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="text-xs font-semibold tabular-nums">
                          {formatCurrencyValue(amount, cnyDef)}
                        </p>
                        <p className="text-[10px] text-slate-400 tabular-nums">
                          {share.toFixed(1)}%<span className="hidden sm:inline"> · 家庭</span>
                        </p>
                      </div>
                    </div>
                  )
                })}
                {unclassified > 0 && (
                  <div className="flex items-center gap-3">
                    <span className="w-9 shrink-0 text-[10px] font-bold px-1.5 py-1 rounded-md text-center bg-slate-100 text-slate-500 dark:bg-slate-700 dark:text-slate-300">
                      未
                    </span>
                    <span className="w-16 shrink-0 text-xs text-slate-500 dark:text-slate-400">
                      未分类
                    </span>
                    <div className="flex-1 min-w-0">
                      <ProgressBar
                        value={unclassified}
                        max={risk.totalCny > 0 ? risk.totalCny : 1}
                        color="bg-slate-400"
                      />
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="text-xs font-semibold tabular-nums">
                        {formatCurrencyValue(unclassified, cnyDef)}
                      </p>
                      <p className="text-[10px] text-slate-400 tabular-nums">
                        {family.totalCny > 0 ? ((unclassified / family.totalCny) * 100).toFixed(1) : '0'}%
                      </p>
                    </div>
                  </div>
                )}
              </div>
              {risk.missingRates.length > 0 && (
                <p className="text-[11px] text-amber-600 dark:text-amber-400 mt-2">
                  {risk.missingRates.join('、')} 汇率未设置，未计入风险等级统计
                </p>
              )}
              <p className="text-[11px] text-slate-400 mt-2">
                金额均按当前汇率折合人民币；占比 = 该等级金额 ÷ 家庭总资产。
              </p>
            </>
          )}
        </>
      )}
    </Card>
  )
}

export default AssetAllocationSummary
