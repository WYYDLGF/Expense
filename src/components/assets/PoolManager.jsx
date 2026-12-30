import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft, Plus, Target, FolderKanban } from 'lucide-react'
import { Card, CardHeader } from '@/components/ui/Card'
import Button from '@/components/ui/Button'
import Modal from '@/components/ui/Modal'
import Input from '@/components/ui/Input'
import Select from '@/components/ui/Select'
import ConfirmDialog from '@/components/ui/ConfirmDialog'
import MoreMenu from '@/components/ui/MoreMenu'
import ProgressBar from '@/components/ui/ProgressBar'
import { Empty } from '@/components/ui/Empty'
import { PoolDetailModal } from './PoolDetailModal'
import { poolIconOf } from './icons'
import usePoolStore from '@/store/usePoolStore'
import useAllocationStore from '@/store/useAllocationStore'
import useAssetStore from '@/store/useAssetStore'
import useSnapshotStore from '@/store/useSnapshotStore'
import useAssetChangeStore from '@/store/useAssetChangeStore'
import useCurrencyStore from '@/store/useCurrencyStore'
import {
  POOL_OWNER_MODES,
  POOL_OWNER_MODE_LABEL,
  sortedPools,
  poolSummaries,
} from '@/lib/pools'
import { currencyByCode, formatCurrencyValue, activeCurrencies } from '@/lib/currencies'
import useAssetAccountTypeStore from '@/store/useAssetAccountTypeStore'

const POOL_FORM_EMPTY = { name: '', description: '', ownerMode: 'family', currency: 'CNY', targetAmount: '' }

const ACCOUNT_BAR_COLORS = [
  'bg-brand-500',
  'bg-teal-500',
  'bg-amber-500',
  'bg-violet-500',
  'bg-sky-500',
  'bg-rose-500',
  'bg-emerald-500',
  'bg-slate-400',
]

export const PoolManager = ({ embedded = false }) => {
  const navigate = useNavigate()
  const pools = usePoolStore((s) => s.pools)
  const addPool = usePoolStore((s) => s.addPool)
  const updatePool = usePoolStore((s) => s.updatePool)
  const archivePool = usePoolStore((s) => s.archivePool)
  const removePool = usePoolStore((s) => s.removePool)

  const allocations = useAllocationStore((s) => s.allocations)
  const removeAllocationsByPool = useAllocationStore((s) => s.removeByPool)

  const accounts = useAssetStore((s) => s.assets)
  const accountTypes = useAssetAccountTypeStore((s) => s.types)
  const snapshots = useSnapshotStore((s) => s.snapshots)
  const assetChanges = useAssetChangeStore((s) => s.records)
  const currencies = useCurrencyStore((s) => s.currencies)
  const cnyDef = currencyByCode(currencies, 'CNY') || { code: 'CNY', symbol: '¥', decimals: 2 }

  const [form, setForm] = useState(null) // { mode: 'create'|'edit', pool }
  const [detail, setDetail] = useState(null)
  const [confirmArch, setConfirmArch] = useState(null)
  const [confirmDel, setConfirmDel] = useState(null)
  const [f, setF] = useState(POOL_FORM_EMPTY)
  const [err, setErr] = useState('')

  useEffect(() => {
    if (!form) return
    setErr('')
    if (form.mode === 'edit' && form.pool) {
      setF({
        name: form.pool.name,
        description: form.pool.description || '',
        ownerMode: form.pool.ownerMode || 'family',
        currency: form.pool.currency || 'CNY',
        targetAmount: form.pool.targetAmount > 0 ? String(form.pool.targetAmount) : '',
      })
    } else {
      const defaultCur = activeCurrencies(currencies)[0]?.code || 'CNY'
      setF({ ...POOL_FORM_EMPTY, currency: defaultCur })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form])

  const summaries = useMemo(
    () => poolSummaries(pools, allocations, accounts, snapshots, assetChanges, currencies),
    [pools, allocations, accounts, snapshots, assetChanges, currencies]
  )
  const summaryByPool = useMemo(() => {
    const map = new Map()
    summaries.forEach((s) => map.set(s.pool.id, s))
    return map
  }, [summaries])

  const list = useMemo(
    () => sortedPools(pools).sort((a, b) => (summaryByPool.get(b.id)?.totalCny || 0) - (summaryByPool.get(a.id)?.totalCny || 0)),
    [pools, summaryByPool]
  )

  const submit = () => {
    const name = f.name.trim()
    if (!name) return setErr('名称不能为空')
    const target = f.targetAmount === '' ? 0 : Number(f.targetAmount)
    if (!Number.isFinite(target) || target < 0) return setErr('目标金额必须是非负数字')
    const payload = {
      name,
      description: f.description,
      ownerMode: f.ownerMode,
      currency: (f.currency || 'CNY').toUpperCase(),
      targetAmount: target,
    }
    if (form.mode === 'edit') {
      updatePool(form.pool.id, payload)
    } else {
      addPool(payload)
    }
    setForm(null)
  }

  return (
    <div className="space-y-3">
      {!embedded && (
        <button
          onClick={() => navigate('/assets')}
          className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-700 dark:hover:text-slate-200"
        >
          <ArrowLeft className="w-4 h-4" /> 返回资产
        </button>
      )}

      <Card>
        <CardHeader
          title="资产池"
          action={
            <Button size="sm" leftIcon={<Plus className="w-4 h-4" />} onClick={() => setForm({ mode: 'create', pool: null })}>新增</Button>
          }
        />
        <p className="text-xs text-slate-400 mb-2 leading-relaxed">
          资产池回答“钱是干什么的”。所有下方金额 = 各账户的资金分配之和（AssetAllocation），不会进入收入/支出统计。
        </p>

        <div className="grid grid-cols-1 gap-2">
          {list.map((pool) => {
            const s = summaryByPool.get(pool.id)
            const PoolIcon = poolIconOf(pool)
            return (
              <div
                key={pool.id}
                className={`rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 space-y-1.5 ${
                  pool.archived ? 'opacity-60' : ''
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <span className="w-7 h-7 shrink-0 rounded-lg bg-brand-50 text-brand-600 flex items-center justify-center">
                    <PoolIcon className="w-[18px] h-[18px]" />
                  </span>
                  <button
                    className="flex-1 min-w-0 text-left"
                    onClick={() => setDetail(pool)}
                  >
                    <p className="text-sm font-medium truncate">
                      {pool.name}
                      {pool.archived && <span className="ml-1.5 text-[10px] px-1.5 py-px rounded bg-slate-100 dark:bg-slate-700 text-slate-400">已归档</span>}
                    </p>
                    <p className="text-xs text-slate-400 truncate">
                      {POOL_OWNER_MODE_LABEL(pool.ownerMode)}
                      {pool.description && ` · ${pool.description}`}
                      {s ? ` · ${s.accountCount} 个账户` : ''}
                    </p>
                  </button>
                  <span className="shrink-0 text-sm font-semibold tabular-nums">
                    {formatCurrencyValue(s?.totalCny ?? 0, cnyDef)}
                  </span>
                  <MoreMenu
                    className="shrink-0"
                    items={[
                      { key: 'view', label: '查看资金构成', onClick: () => setDetail(pool) },
                      { key: 'edit', label: '编辑资产池', onClick: () => setForm({ mode: 'edit', pool }) },
                      {
                        key: 'archive',
                        label: pool.archived ? '取消归档' : '归档资产池',
                        onClick: () => setConfirmArch(pool),
                      },
                      { key: 'delete', label: '删除资产池', danger: true, onClick: () => setConfirmDel(pool) },
                    ]}
                  />
                </div>
                {s && (s.totalCny > 0 || s.target > 0) && (
                  <div className="space-y-1.5">
                    {/* 分账户占比进度条：有目标时按 max(目标, 当前) 缩放，无目标时按池内 100% 展示 */}
                    {s.accountShares?.length > 0 ? (() => {
                      const barDenom = s.target > 0 ? Math.max(s.target, s.totalCny) : (s.totalCny || 1)
                      return (
                        <div className="space-y-1.5">
                          <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-2">
                            <div className="flex-1 h-2 rounded-full bg-slate-100 dark:bg-slate-700 overflow-hidden flex gap-px">
                              {s.accountShares.map((item, idx) => {
                                const widthPct = (item.amountCny / barDenom) * 100
                                const sharePct = (item.shareOfPool * 100).toFixed(1)
                                const ownerSuffix = item.ownerId ? ` (${item.ownerId.toUpperCase()})` : ''
                                const color = ACCOUNT_BAR_COLORS[idx % ACCOUNT_BAR_COLORS.length]
                                return (
                                  <div
                                    key={item.accountId}
                                    className={`h-full ${color} first:rounded-l-full last:rounded-r-full transition-all duration-300`}
                                    style={{ width: `${Math.max(widthPct, 0.5)}%` }}
                                    title={`${item.name}${ownerSuffix}：${sharePct}% · ${formatCurrencyValue(item.amountCny, cnyDef)}`}
                                  />
                                )
                              })}
                            </div>
                            {s.target > 0 && (
                              <span className="text-[11px] text-slate-400 tabular-nums shrink-0 flex items-center gap-1">
                                <Target className="w-3 h-3" />
                                目标 {formatCurrencyValue(s.target, cnyDef)} · {Math.round((s.totalCny / s.target) * 100)}%
                              </span>
                            )}
                          </div>
                          {/* 各账户金额与占比图例 */}
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                            {s.accountShares.map((item, idx) => {
                              const color = ACCOUNT_BAR_COLORS[idx % ACCOUNT_BAR_COLORS.length]
                              const ownerText = item.ownerId ? `·${item.ownerId.toUpperCase()}` : ''
                              return (
                                <span key={item.accountId} className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                                  <span className={`w-2 h-2 rounded-sm shrink-0 ${color}`} />
                                  <span>{item.name}{ownerText}</span>
                                  <span className="font-medium text-slate-600 dark:text-slate-300">
                                    {(item.shareOfPool * 100).toFixed(1)}%
                                  </span>
                                </span>
                              )
                            })}
                          </div>
                        </div>
                      )
                    })() : s.target > 0 && (
                      <div className="flex items-center gap-2">
                        <div className="flex-1">
                          <ProgressBar value={s.totalCny} max={s.target} />
                        </div>
                        <span className="text-[11px] text-slate-400 tabular-nums shrink-0 flex items-center gap-1">
                          <Target className="w-3 h-3" />
                          目标 {formatCurrencyValue(s.target, cnyDef)} · {Math.round((s.totalCny / s.target) * 100)}%
                        </span>
                      </div>
                    )}
                    {/* 各币种明细 */}
                    {s.byCurrency.length > 0 && (
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
                        {s.byCurrency.map((c) => (
                          <span key={c.code} className="text-xs text-slate-400 dark:text-slate-500 tabular-nums">
                            {c.code} {formatCurrencyValue(c.amount, currencyByCode(currencies, c.code))}
                          </span>
                        ))}
                      </div>
                    )}
                    {s.missingRates.length > 0 && (
                      <p className="text-[11px] text-amber-600 dark:text-amber-400">
                        {s.missingRates.join('、')} 汇率未设置，未计入人民币总额
                      </p>
                    )}
                  </div>
                )}
              </div>
            )
          })}
        </div>

        {list.length === 0 && (
          <Empty
            icon={<FolderKanban className="w-8 h-8" />}
            title="还没有资产池"
            description="为家庭财富建立“目的”，之后在账户的「资金分配」里把余额划到对应资产池。"
            action={
              <Button size="sm" leftIcon={<Plus className="w-4 h-4" />} onClick={() => setForm({ mode: 'create', pool: null })}>
                新增资产池
              </Button>
            }
          />
        )}
      </Card>

      {/* 新增 / 编辑 */}
      <Modal
        open={!!form}
        onClose={() => setForm(null)}
        title={form?.mode === 'edit' ? '编辑资产池' : '新增资产池'}
        footer={
          <>
            <Button variant="secondary" onClick={() => setForm(null)}>取消</Button>
            <Button onClick={submit}>{form?.mode === 'edit' ? '保存' : '创建'}</Button>
          </>
        }
      >
        <div className="space-y-4">
          <div>
            <label className="text-xs text-slate-500 mb-1 block">名称</label>
            <Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="如：家庭安全金" maxLength={20} autoFocus />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-xs text-slate-500 mb-1 block">归属模式</label>
              <Select value={f.ownerMode} onChange={(v) => setF({ ...f, ownerMode: v })} options={POOL_OWNER_MODES} />
            </div>
            <div>
              <label className="text-xs text-slate-500 mb-1 block">目标金额（人民币，可选）</label>
              <Input type="number" inputMode="decimal" value={f.targetAmount} onChange={(e) => setF({ ...f, targetAmount: e.target.value })} placeholder="0" />
            </div>
          </div>
          <div>
            <label className="text-xs text-slate-500 mb-1 block">币种</label>
            <Select
              value={f.currency}
              onChange={(v) => setF({ ...f, currency: v })}
              options={activeCurrencies(currencies).map((c) => ({
                value: c.code,
                label: `${c.name}（${c.code}）`,
              }))}
              disabled={form?.mode === 'edit'}
            />
            {form?.mode === 'edit' && (
              <p className="text-[11px] text-slate-400 mt-0.5">资产池创建后币种不可修改，避免已分配记录币种不一致</p>
            )}
          </div>
          <div>
            <label className="text-xs text-slate-500 mb-1 block">用途说明</label>
            <Input value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} placeholder="可选，最多 100 字" maxLength={100} />
          </div>
          <p className="text-[11px] text-slate-400">总额按各币种汇率折合人民币，与目标对比看进度；目标不参与余额计算，也不限制可分配的总额。</p>
          {err && <p className="text-xs text-expense">{err}</p>}
        </div>
      </Modal>

      <PoolDetailModal
        open={!!detail}
        onClose={() => setDetail(null)}
        pool={detail}
        allocations={allocations}
        accounts={accounts}
        targetInfo={detail ? summaryByPool.get(detail.id) : undefined}
      />

      <ConfirmDialog
        open={!!confirmArch}
        onClose={() => setConfirmArch(null)}
        onConfirm={() => { archivePool(confirmArch.id); setConfirmArch(null) }}
        title={confirmArch?.archived ? '取消归档资产池' : '归档资产池'}
        message={`归档后该资产池不再显示在汇总与分配选项中（已有分配保留，可随时取消归档）。是否继续？`}
        confirmText="确定"
      />

      <ConfirmDialog
        open={!!confirmDel}
        onClose={() => setConfirmDel(null)}
        onConfirm={() => {
          removePool(confirmDel.id)
          removeAllocationsByPool(confirmDel.id)
          setConfirmDel(null)
        }}
        title="删除资产池"
        message={`确定删除「${confirmDel?.name}」？会同时删除各账户中分配到该资产池的资金（不影响账户余额与任何记账）。`}
        confirmText="删除"
      />
    </div>
  )
}

export default PoolManager
