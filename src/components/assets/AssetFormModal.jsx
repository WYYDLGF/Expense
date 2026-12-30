import { useState, useEffect } from 'react'
import useAssetStore from '@/store/useAssetStore'
import useSnapshotStore from '@/store/useSnapshotStore'
import useCurrencyStore from '@/store/useCurrencyStore'
import useAssetAccountTypeStore from '@/store/useAssetAccountTypeStore'
import useAssetChangeStore from '@/store/useAssetChangeStore'
import { latestSnapshotFor, getAccountCurrentBalance } from '@/lib/assets'
import { USERS, USER_LABEL } from '@/lib/users'
import { activeCurrencies, currencyByCode, formatCurrencyValue } from '@/lib/currencies'
import { activeTypes, typeById } from '@/lib/assetAccountTypes'
import { RISK_LEVELS } from '@/lib/riskLevels'
import Modal from '@/components/ui/Modal'
import Button from '@/components/ui/Button'
import Input from '@/components/ui/Input'
import Select from '@/components/ui/Select'

/**
 * 新增 / 编辑资产账户。
 * currencyLocked = true 时禁用币种变更（账户已有余额、分配或快照）。
 */
const symbolPadClass = (symbol) => {
  const len = String(symbol || '').trim().length
  if (len <= 1) return '!pl-8'
  if (len === 2) return '!pl-12'
  if (len === 3) return '!pl-14'
  return '!pl-16'
}

export default function AssetFormModal({ open, onClose, asset, currencyLocked = false }) {
  const { addAsset, updateAsset } = useAssetStore()
  const snapshots = useSnapshotStore((s) => s.snapshots)
  const assetChanges = useAssetChangeStore((s) => s.records)
  const addSnapshot = useSnapshotStore((s) => s.addSnapshot)
  const currencies = useCurrencyStore((s) => s.currencies)
  const types = useAssetAccountTypeStore((s) => s.types)
  const existing = asset || null

  const [form, setForm] = useState({
    name: '',
    type: 'bank',
    balance: '',
    currency: 'CNY',
    ownerId: USERS.UNASSIGNED,
    riskLevel: '',
    note: '',
    snapshotBalance: '',
    snapshotDate: '',
  })

  useEffect(() => {
    if (!open) return
    if (existing) {
      const snap = latestSnapshotFor(existing.id, snapshots)
      const meta = existing.meta || {}
      setForm({
        name: existing.name || '',
        type: existing.type || 'bank',
        balance: existing.balance != null ? String(existing.balance) : '',
        currency: existing.currency || 'CNY',
        ownerId: existing.ownerId || USERS.UNASSIGNED,
        riskLevel: existing.riskLevel || '',
        note: existing.note || existing.description || '',
        snapshotBalance: snap != null ? String(snap.balance) : (meta.snapshotBalance != null ? String(meta.snapshotBalance) : ''),
        snapshotDate: snap?.date || meta.snapshotDate || '',
      })
    } else {
      const firstActiveType = activeTypes(types)[0]
      const firstActiveCurrency = activeCurrencies(currencies)[0]
      setForm({
        name: '',
        type: firstActiveType?.id || 'bank',
        balance: '',
        currency: firstActiveCurrency?.code || 'CNY',
        ownerId: USERS.UNASSIGNED,
        riskLevel: '',
        note: '',
        snapshotBalance: '',
        snapshotDate: '',
      })
    }
  }, [open, existing, types, currencies, snapshots])

  if (!open) return null

  const updateField = (key, value) => setForm((prev) => ({ ...prev, [key]: value }))

  const activeTypeList = activeTypes(types)
  const archivedType =
    existing && !activeTypeList.some((t) => t.id === existing.type)
      ? typeById(types, existing.type)
      : null
  const typeOptions = [
    ...activeTypeList.map((t) => ({ value: t.id, label: t.name })),
    ...(archivedType ? [{ value: archivedType.id, label: `${archivedType.name}（已归档）` }] : []),
  ]

  const activeCurrencyList = activeCurrencies(currencies)
  const archivedCurrency =
    existing && !activeCurrencyList.some((c) => c.code === existing.currency)
      ? currencyByCode(currencies, existing.currency)
      : null
  const currencyOptions = [
    ...activeCurrencyList.map((c) => ({ value: c.code, label: `${c.name}（${c.code}）` })),
    ...(archivedCurrency
      ? [{ value: archivedCurrency.code, label: `${archivedCurrency.name}（${archivedCurrency.code}）已归档` }]
      : []),
  ]
  const userOptions = USERS.map((u) => ({ value: u.id, label: USER_LABEL(u.id) }))
  const riskOptions = [
    { value: '', label: '未设置' },
    ...RISK_LEVELS.map((r) => ({ value: r.value, label: `${r.short} · ${r.name}` })),
  ]

  const currentCurrencyObj = currencyByCode(currencies, form.currency) || null
  const currentSymbol = currentCurrencyObj?.symbol || form.currency || ''

  /** 基准日余额：显式填了用填写值，否则用当前余额 */
  const snapshotBalanceNumber = () =>
    form.snapshotDate
      ? Math.round((Number(form.snapshotBalance) || 0) * 100) / 100
      : 0

  /** 把表单里的基准日同步成真实的余额快照（与账户卡片展示同源） */
  const syncSnapshot = (assetId, date, balance) => {
    const latest = latestSnapshotFor(assetId, snapshots)
    if (latest && latest.date === date && Number(latest.balance) === balance) return
    addSnapshot(assetId, { date, balance })
  }

  const handleCreate = () => {
    const balance = Math.round((Number(form.balance) || 0) * 100) / 100
    const entry = {
      name: form.name.trim(),
      type: form.type,
      currency: (form.currency || 'CNY').toUpperCase(),
      balance,
      ownerId: form.ownerId || USERS.UNASSIGNED,
      riskLevel: form.riskLevel || null,
      note: form.note.trim(),
    }
    const created = addAsset(entry)
    if (form.snapshotDate && created?.id) {
      const snapBalance =
        form.snapshotBalance !== '' ? snapshotBalanceNumber() : balance
      syncSnapshot(created.id, form.snapshotDate, snapBalance)
    }
    onClose()
  }

  const handleUpdate = () => {
    const baseSnap = latestSnapshotFor(existing.id, snapshots)
    const baseDate = baseSnap?.date || existing.meta?.snapshotDate || existing.createdAt
    const baseBalance =
      baseSnap != null ? baseSnap.balance : existing.meta?.snapshotBalance ?? existing.balance
    updateAsset(existing.id, {
      name: form.name.trim(),
      type: form.type,
      currency: (form.currency || 'CNY').toUpperCase(),
      balance: Math.round((Number(form.balance) || 0) * 100) / 100,
      ownerId: form.ownerId || USERS.UNASSIGNED,
      riskLevel: form.riskLevel || null,
      note: form.note.trim(),
      meta: {
        ...(existing.meta || {}),
        snapshotDate: form.snapshotDate || baseDate,
        snapshotBalance:
          form.snapshotDate && form.snapshotBalance !== '' ? Number(form.snapshotBalance) : baseBalance,
      },
    })
    if (form.snapshotDate) {
      const snapBalance =
        form.snapshotBalance !== '' ? snapshotBalanceNumber() : existing.balance
      syncSnapshot(existing.id, form.snapshotDate, snapBalance)
    }
    onClose()
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={existing ? '编辑账户' : '新增账户'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            取消
          </Button>
          <Button onClick={existing ? handleUpdate : handleCreate} disabled={!form.name.trim()}>
            {existing ? '保存' : '新增'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div>
          <label className="text-xs text-slate-500 dark:text-slate-400 mb-1 block">账户名称</label>
          <Input
            value={form.name}
            onChange={(e) => updateField('name', e.target.value)}
            placeholder="如：招行储蓄卡"
            maxLength={30}
            autoFocus
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="text-xs text-slate-500 dark:text-slate-400 mb-1 block">账户类型</label>
            <Select value={form.type} options={typeOptions} onChange={(v) => updateField('type', v)} />
          </div>
          <div>
            <label className="text-xs text-slate-500 dark:text-slate-400 mb-1 block">归属</label>
            <Select value={form.ownerId} options={userOptions} onChange={(v) => updateField('ownerId', v)} />
          </div>
        </div>

        <div>
          <label className="text-xs text-slate-500 dark:text-slate-400 mb-1 block">币种</label>
          {currencyLocked ? (
            <div className="flex items-center gap-2">
              <span className="flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-700/40 text-sm text-slate-600 dark:text-slate-300">
                {currentCurrencyObj ? `${currentCurrencyObj.name}（${currentCurrencyObj.code}）` : form.currency}
              </span>
            </div>
          ) : (
            <Select
              value={form.currency}
              options={currencyOptions}
              onChange={(v) => updateField('currency', v)}
              placeholder="选择币种"
            />
          )}
          {currencyLocked && (
            <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-1">
              该账户已有余额、资金分配或快照，暂不可修改币种
            </p>
          )}
        </div>

        <div>
          <label className="text-xs text-slate-500 dark:text-slate-400 mb-1 block">风险等级（选填）</label>
          <Select
            value={form.riskLevel}
            options={riskOptions}
            onChange={(v) => updateField('riskLevel', v)}
            placeholder="未设置"
          />
          <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-1">
            用于资产配置风险分析；不设置将归入「未分类」。
          </p>
        </div>

        {existing && (
          <div className="rounded-xl bg-slate-50 dark:bg-slate-700/40 px-3 py-2 flex items-center justify-between">
            <span className="text-xs text-slate-500 dark:text-slate-400">当前实际余额（含资产变动）</span>
            <span className="text-sm font-semibold tabular-nums">
              {formatCurrencyValue(
                getAccountCurrentBalance(existing, snapshots, assetChanges),
                currentCurrencyObj || { code: form.currency, symbol: currentSymbol, decimals: 2 }
              )}
            </span>
          </div>
        )}

        <div>
          <label className="text-xs text-slate-500 dark:text-slate-400 mb-1 block">
            {existing ? '账户初始余额（快照起点）' : '当前余额'}
          </label>
          <div className="relative">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-sm pointer-events-none">
              {currentSymbol}
            </span>
            <Input
              type="number"
              inputMode="decimal"
              step="0.01"
              className={symbolPadClass(currentSymbol)}
              value={form.balance}
              onChange={(e) => updateField('balance', e.target.value)}
              placeholder="0"
            />
          </div>
        </div>

        <div>
          <label className="text-xs text-slate-500 dark:text-slate-400 mb-1 block">备注</label>
          <Input
            value={form.note}
            onChange={(e) => updateField('note', e.target.value)}
            placeholder="备注信息（可选）"
            maxLength={100}
          />
        </div>

        <div className="space-y-3">
          <div>
            <label className="text-xs text-slate-500 dark:text-slate-400 mb-1 block">
              余额基准日期
            </label>
            <Input
              type="date"
              value={form.snapshotDate}
              onChange={(e) => updateField('snapshotDate', e.target.value)}
            />
          </div>
          {form.snapshotDate && (
            <div>
              <label className="text-xs text-slate-500 dark:text-slate-400 mb-1 block">基准日期余额</label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-sm pointer-events-none">
                  {currentSymbol}
                </span>
                <Input
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  className={symbolPadClass(currentSymbol)}
                  value={form.snapshotBalance}
                  onChange={(e) => updateField('snapshotBalance', e.target.value)}
                  placeholder="0"
                />
              </div>
            </div>
          )}
          <p className="text-[11px] text-slate-400 dark:text-slate-500">
            设置基准日期后，余额将按该日的实际盘点值并结合其后的收支记录推算。
          </p>
        </div>
      </div>
    </Modal>
  )
}
