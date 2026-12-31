import { useState } from 'react'
import { Plus, Wallet, ArrowLeftRight } from 'lucide-react'
import useAssetStore from '@/store/useAssetStore'
import useSnapshotStore from '@/store/useSnapshotStore'
import useAllocationStore from '@/store/useAllocationStore'
import usePoolStore from '@/store/usePoolStore'
import useCurrencyStore from '@/store/useCurrencyStore'
import useAssetChangeStore from '@/store/useAssetChangeStore'
import useAssetAccountTypeStore from '@/store/useAssetAccountTypeStore'
import { getAccountCurrentBalance, accountBaseDate } from '@/lib/assets'
import {
  allocationsForAccount,
  allocatedForAccount,
  unallocatedForAccount,
  allocationStatus,
  poolSummaries,
} from '@/lib/pools'
import { currencyByCode, formatCurrencyValue } from '@/lib/currencies'
import { typeLabel } from '@/lib/assetAccountTypes'
import { riskTintOf } from '@/lib/riskLevels'
import { USER_LABEL } from '@/lib/users'
import { ACCOUNT_TYPE_ICONS, ACCOUNT_TYPE_TINTS, OWNER_TINTS, poolIconOf, poolColorOf } from './icons'
import { Card } from '@/components/ui/Card'
import Button from '@/components/ui/Button'
import MoreMenu from '@/components/ui/MoreMenu'
import ConfirmDialog from '@/components/ui/ConfirmDialog'
import AssetFormModal from './AssetFormModal'
import AllocationModal from './AllocationModal'
import PoolDetailModal from './PoolDetailModal'
import TransferModal from './TransferModal'

function accountCurrencyDef(account, currencies) {
  return (
    currencyByCode(currencies, account.currency) || {
      code: account.currency || 'CNY',
      symbol: account.currency || 'CNY',
      decimals: 2,
    }
  )
}

const FILTER_BY_OWNER = {
  family: () => true,
  rll: (a) => a.ownerId === 'rll',
  wyy: (a) => a.ownerId === 'wyy',
}

export default function AssetManager({ ownerFilter = 'family' }) {
  const { assets, removeAsset, archiveAsset } = useAssetStore()
  const snapshots = useSnapshotStore((s) => s.snapshots)
  const assetChanges = useAssetChangeStore((s) => s.records)
  const allocations = useAllocationStore((s) => s.allocations)
  const removeAllocationsByAccount = useAllocationStore((s) => s.removeByAccount)
  const pools = usePoolStore((s) => s.pools)
  const currencies = useCurrencyStore((s) => s.currencies)
  const types = useAssetAccountTypeStore((s) => s.types)

  const [showCreate, setShowCreate] = useState(false)
  const [editingAsset, setEditingAsset] = useState(null)
  const [allocationAsset, setAllocationAsset] = useState(null)
  const [detailPool, setDetailPool] = useState(null)
  const [transferModal, setTransferModal] = useState(null)
  const [showArchived, setShowArchived] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState(null)

  const poolById = new Map((pools || []).map((p) => [p.id, p]))
  const summaryByPool = new Map(
    poolSummaries(pools, allocations, assets, snapshots, assetChanges, currencies).map((s) => [s.pool.id, s])
  )

  const matchOwner = FILTER_BY_OWNER[ownerFilter] || (() => true)
  const list = (assets || []).filter(
    (a) => (showArchived ? true : !a.archived) && matchOwner(a)
  )
  const archivedCount = (assets || []).filter((a) => a.archived).length

  // 排序：账户类型字典 → 所属人 → 余额（降序）→ 币种，已归档靠后
  const balanceByAccount = new Map(
    list.map((a) => [a.id, getAccountCurrentBalance(a, snapshots, assetChanges)])
  )
  const typeOrderById = new Map((types || []).map((t, i) => [t.id, t.sortOrder ?? i]))
  const ownerOrder = { rll: 0, wyy: 1, unassigned: 2 }
  const orderedList = [...list].sort((x, y) => {
    if (x.archived !== y.archived) return x.archived ? 1 : -1
    const tx = typeOrderById.get(x.type || 'other') ?? 999
    const ty = typeOrderById.get(y.type || 'other') ?? 999
    if (tx !== ty) return tx - ty
    const ox = ownerOrder[x.ownerId || 'unassigned'] ?? 2
    const oy = ownerOrder[y.ownerId || 'unassigned'] ?? 2
    if (ox !== oy) return ox - oy
    const bd = (balanceByAccount.get(y.id) || 0) - (balanceByAccount.get(x.id) || 0)
    if (bd !== 0) return bd
    const cx = (x.currency || 'CNY').toUpperCase()
    const cy = (y.currency || 'CNY').toUpperCase()
    return cx.localeCompare(cy)
  })

  // 用 Canvas 精确测量账户名实际渲染宽度（不截断中英文/大写字母），让所属人列紧贴最长名称且整列对齐
  const measureNameWidth = (name, archived) => {
    const text = String(name || '')
    let px = 0
    if (typeof document !== 'undefined') {
      const ctx = measureNameWidth._ctx || (measureNameWidth._ctx = document.createElement('canvas').getContext('2d'))
      if (ctx) {
        ctx.font = '600 14px ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif'
        px = ctx.measureText(text).width
      }
    }
    if (!px) {
      for (const ch of text) {
        if (/[^\x00-\xff]/.test(ch)) px += 15
        else if (/[MW]/.test(ch)) px += 13
        else if (/[A-Z]/.test(ch)) px += 10.5
        else px += 8.5
      }
    }
    return Math.ceil(px + (archived ? 52 : 12))
  }
  const nameColWidth = orderedList.length
    ? Math.max(64, Math.min(280, ...orderedList.map((a) => measureNameWidth(a.name, a.archived))))
    : 88

  return (
    <div className="space-y-2">
      {/* 列表标题栏 */}
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-slate-700 dark:text-slate-200">资产账户</h2>
        <div className="flex items-center gap-1.5">
          {archivedCount > 0 && (
            <button
              type="button"
              onClick={() => setShowArchived((v) => !v)}
              className="text-xs text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-300 transition"
            >
              {showArchived ? '隐藏已归档' : `已归档 ${archivedCount}`}
            </button>
          )}
          <Button size="sm" leftIcon={<Plus className="w-4 h-4" />} onClick={() => setShowCreate(true)}>
            新增账户
          </Button>
        </div>
      </div>

      {list.length === 0 ? (
        <Card>
          <div className="py-8 text-center">
            <Wallet className="w-7 h-7 text-slate-300 dark:text-slate-600 mx-auto mb-1.5" />
            <p className="text-sm font-medium text-slate-600 dark:text-slate-300">还没有资产账户</p>
            <p className="text-xs text-slate-400 mt-0.5 mb-3">添加你的第一个资产账户，开始管理家庭财富</p>
            <Button size="sm" leftIcon={<Plus className="w-4 h-4" />} onClick={() => setShowCreate(true)}>
              新增账户
            </Button>
          </div>
        </Card>
      ) : (
        <div className="space-y-4">
          {(() => {
            const groups = []
            const byKey = new Map()
            for (const a of orderedList) {
              const key = a.archived ? '__archived__' : (a.type || 'other')
              if (!byKey.has(key)) {
                const g = {
                  key,
                  label: a.archived ? '已归档账户' : typeLabel(types, a.type || 'other'),
                  items: [],
                }
                byKey.set(key, g)
                groups.push(g)
              }
              byKey.get(key).items.push(a)
            }
            return groups.map((group) => (
              <div key={group.key} className="space-y-2">
                <div className="flex items-center justify-between px-1">
                  <span className="text-xs font-semibold text-stone-600 dark:text-slate-300">
                    {group.label}
                  </span>
                  <span className="text-[11px] text-stone-400 dark:text-slate-500 tabular-nums">
                    {group.items.length} 个账户
                  </span>
                </div>
                <div className="space-y-2">
                  {group.items.map((a) => {
            const aType = a.type || 'other'
            const balance = balanceByAccount.get(a.id) || 0
            const alloc = allocatedForAccount(a.id, allocations)
            const unalloc = unallocatedForAccount(a, snapshots, assetChanges, allocations)
            const allocList = allocationsForAccount(a.id, allocations)
            const status = allocationStatus(a, snapshots, assetChanges, allocations)
            const curDef = accountCurrencyDef(a, currencies)
            const base = accountBaseDate(a, snapshots)
            const over = status.overAllocated
            const TypeIcon = ACCOUNT_TYPE_ICONS[aType] || Wallet
            const typeTint = ACCOUNT_TYPE_TINTS[aType] || 'bg-slate-100 text-slate-500'

            return (
              <div
                key={a.id}
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2.5 space-y-1.5"
              >
                {/* 主行：icon + 固定宽度名称列 + 紧邻固定归属列 + 右对齐余额 */}
                <div className="flex items-center gap-1.5 sm:gap-2">
                  <span className={`w-7 h-7 shrink-0 rounded-lg flex items-center justify-center ${typeTint}`}>
                    <TypeIcon className="w-[18px] h-[18px]" />
                  </span>
                  <div className="shrink-0 min-w-0" style={{ width: `${nameColWidth}px` }}>
                    <p className="flex items-center gap-1 text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                      <span className="truncate">{a.name}</span>
                      {a.archived && (
                        <span className="text-[10px] px-1.5 py-px rounded bg-slate-100 dark:bg-slate-700 text-slate-400 shrink-0">
                          已归档
                        </span>
                      )}
                    </p>
                  </div>
                  <span className="w-10 shrink-0 flex justify-start">
                    {a.ownerId && a.ownerId !== 'unassigned' ? (
                      <span className={`text-[10px] font-semibold px-1.5 py-px rounded-md leading-4 tracking-wide whitespace-nowrap ${OWNER_TINTS[a.ownerId] || 'bg-slate-100 text-slate-500'}`}>
                        {USER_LABEL(a.ownerId)}
                      </span>
                    ) : null}
                  </span>
                  <p className={`flex-1 min-w-0 text-right text-sm sm:text-base font-semibold tabular-nums leading-tight ${over ? 'text-expense' : 'text-slate-900 dark:text-white'}`}>
                    {formatCurrencyValue(balance, curDef)}
                  </p>
                  <MoreMenu
                    className="shrink-0"
                    items={[
                      { key: 'edit', label: '编辑账户', onClick: () => setEditingAsset(a) },
                      { key: 'change', label: '记一笔变动', onClick: () => setChangeModal({ accountId: a.id }) },
                      { key: 'transfer-out', label: '转出', onClick: () => setTransferModal({ accountId: a.id }) },
                      {
                        key: 'archive',
                        label: a.archived ? '取消归档' : '归档账户',
                        onClick: () => archiveAsset(a.id),
                      },
                      {
                        key: 'delete',
                        label: '删除账户',
                        danger: true,
                        onClick: () => setDeleteTarget(a),
                      },
                    ]}
                  />
                </div>

                {/* 元信息 + 分配 */}
                <div className="flex items-center justify-between gap-2">
                  <p className="flex items-center gap-1.5 text-xs text-slate-400 dark:text-slate-500 truncate">
                    <span className="truncate">
                      {typeLabel(types, aType)} · {a.currency || 'CNY'}
                      {base ? ` · 基准日 ${base}` : ''}
                    </span>
                    {a.riskLevel && (
                      <span className={`shrink-0 text-[10px] px-1.5 py-px rounded ${riskTintOf(a.riskLevel)}`}>
                        {a.riskLevel}
                      </span>
                    )}
                  </p>
                  <Button size="xs" variant="secondary" onClick={() => setAllocationAsset(a)}>
                    资金分配
                  </Button>
                </div>

                {/* 分配 chips */}
                {(allocList.length > 0 || unalloc !== 0) && (
                  <div className="flex flex-wrap gap-1">
                    {allocList.map((al) => {
                      const pool = poolById.get(al.poolId)
                      const PoolIcon = poolIconOf(pool)
                      const pColor = poolColorOf(pool || al.poolId, pools)
                      const poolCurrency = currencyByCode(currencies, al.currency) || curDef
                      return (
                        <button
                          key={al.id}
                          type="button"
                          onClick={() => pool && setDetailPool(pool)}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] hover:opacity-85 transition truncate max-w-full"
                          style={{
                            backgroundColor: `${pColor}16`,
                            borderColor: `${pColor}40`,
                            color: pColor,
                          }}
                        >
                          {pool && <PoolIcon className="w-3.5 h-3.5 shrink-0" style={{ color: pColor }} />}
                          <span className="truncate font-medium">{al.poolName || pool?.name || '资产池'}</span>
                          <span className="font-semibold tabular-nums shrink-0 text-stone-700 dark:text-slate-200">
                            {formatCurrencyValue(al.amount, poolCurrency)}
                          </span>
                        </button>
                      )
                    })}
                    {unalloc !== 0 && (
                      <span className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-slate-50 dark:bg-slate-700/40 text-[11px] text-slate-500 dark:text-slate-400">
                        未分配 {formatCurrencyValue(unalloc, curDef)}
                      </span>
                    )}
                  </div>
                )}

                {over && (
                  <p className="text-[11px] text-amber-700 dark:text-amber-400">
                    ⚠ 分配 {formatCurrencyValue(alloc, curDef)} 超过余额 {formatCurrencyValue(balance, curDef)}
                  </p>
                )}
              </div>
            )
                  })}
                </div>
              </div>
            ))
          })()}
        </div>
      )}

      {/* Modals */}
      <AssetFormModal open={showCreate} onClose={() => setShowCreate(false)} />
      <AssetFormModal
        open={!!editingAsset}
        onClose={() => setEditingAsset(null)}
        asset={editingAsset}
        currencyLocked={
          !!editingAsset &&
          (Number(getAccountCurrentBalance(editingAsset, snapshots, assetChanges)) !== 0 ||
            allocationsForAccount(editingAsset.id, allocations).length > 0 ||
            snapshots?.some((s) => s.accountId === editingAsset.id))
        }
      />
      <AllocationModal
        open={!!allocationAsset}
        onClose={() => setAllocationAsset(null)}
        account={allocationAsset}
      />
      <PoolDetailModal
        open={!!detailPool}
        onClose={() => setDetailPool(null)}
        pool={detailPool}
        allocations={allocations}
        accounts={assets}
        targetInfo={detailPool ? summaryByPool.get(detailPool.id) : undefined}
      />
      <TransferModal
        open={!!transferModal}
        onClose={() => setTransferModal(null)}
        transferId={transferModal?.transferId}
        defaultFromAccountId={transferModal?.accountId}
      />
      <ConfirmDialog
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        title="删除账户"
        message={`确定删除账户「${deleteTarget?.name}」？该账户下的资金分配、余额快照、资产变动将被同步删除，此操作不可恢复。`}
        confirmText="删除"
        onConfirm={() => {
          removeAllocationsByAccount(deleteTarget.id)
          useSnapshotStore.getState().removeByAccount(deleteTarget.id)
          useAssetChangeStore.getState().removeByAccount(deleteTarget.id)
          removeAsset(deleteTarget.id)
          setDeleteTarget(null)
        }}
      />
    </div>
  )
}
