import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'
import { STORAGE_KEYS } from '@/lib/storage'
import useAllocationStore from '@/store/useAllocationStore'
import useAssetStore from '@/store/useAssetStore'
import useSnapshotStore from '@/store/useSnapshotStore'
import usePoolStore from '@/store/usePoolStore'
import { getAccountCurrentBalance } from '@/lib/assets'
import { buildTransferProjection } from '@/lib/transfers'
import newId from '@/lib/id'

/**
 * 资产变动记录（独立于记账）：
 * 类型为 入金/出金/利息/市场盈亏/汇率变化/其他；amount 为带符号净额（+ 增加余额，- 减少余额）。
 * 账户余额 = 最近余额快照 + 快照基准日之后的变动记录。
 *
 * 每条记录可（可选）分配到多个资产池：pools = [{ poolId, amount }]，
 * amount 为该池分得的数额（方向与记录一致，由 magnitude × sign 推导）。
 * 保存/编辑/删除时自动同步这些池的分配金额（入金增加池分配、出金减少池分配），
 * 各池分配合计不得超过本笔变动金额，分配不足时拦截并返回错误信息。
 */
const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100

/**
 * 归一化 pools：合并同池条目、丢弃空值与 0，按记录方向取符号。
 * 入参 magnitude 一律按「绝对值」理解，符号由 amount 决定，避免出现方向矛盾的数据。
 */
const normalizePools = (pools, sign) => {
  const map = new Map()
  ;(pools || []).forEach((p) => {
    const poolId = p?.poolId
    if (!poolId) return
    const magnitude = Math.abs(Number(p.amount) || 0)
    if (magnitude <= 0.005) return
    map.set(poolId, round2((map.get(poolId) || 0) + magnitude))
  })
  const list = [...map.entries()].map(([poolId, magnitude]) => ({ poolId, amount: round2(sign * magnitude) }))
  return list.length ? list : undefined
}

/** 校验各池分配合计是否超出本笔变动金额 */
const validatePools = (amount, pools) => {
  const magnitude = Math.abs(Number(amount) || 0)
  const sum = (pools || []).reduce((s, p) => s + Math.abs(Number(p.amount) || 0), 0)
  if (round2(sum) > round2(magnitude) + 0.005) {
    return {
      ok: false,
      message: `分配到资产池的金额合计（${round2(sum).toFixed(2)}）不能超过本笔变动金额（${round2(magnitude).toFixed(2)}）`,
    }
  }
  return { ok: true }
}

const buildRecord = (data, now, extra = {}) => {
  const amount = round2(data.amount)
  const sign = amount < 0 ? -1 : 1
  const rec = {
    id: extra.id || newId(),
    accountId: data.accountId,
    date: data.date || undefined,
    type: data.type || 'other',
    amount,
    note: String(data.note ?? '').trim(),
    pools: normalizePools(data.pools, sign),
    currency: data.currency || 'CNY',
    sourceId: data.sourceId || undefined,
    createdAt: extra.createdAt || now,
    updatedAt: now,
  }
  if (!rec.pools) delete rec.pools
  return rec
}

/**
 * 分配调整校验（只读，不修改数据）：
 * 1. 逐个池：调整后不得为负；
 * 2. 账户级：分配合计不得超过账户余额。
 * 第 2 条与「资金分配」保存时的校验保持一致——缺了它，给已通过「资金分配」手工划入
 * 资产池的账户再补挂资产池，会造成同一笔钱被分配两次。
 * prospectiveRecords 用于精确算出「本次写入后」的余额（无快照账户余额 = 手动余额 + 变动累计）。
 */
const canApplyAllocOps = (accountId, ops, prospectiveRecords) => {
  if (!ops.length) return { ok: true }
  const allocs = useAllocationStore.getState().allocations
  for (const [poolId, delta] of ops) {
    const existing = allocs.find((al) => al.accountId === accountId && al.poolId === poolId)
    if (((existing?.amount || 0) + delta) < -0.005) {
      return { ok: false, message: '该资产池已分配金额不足，无法完成资产变动联动' }
    }
  }
  const account = useAssetStore.getState().assets.find((a) => a.id === accountId)
  if (!account) return { ok: true }
  const records = prospectiveRecords || useAssetChangeStore.getState().records
  const balance = round2(getAccountCurrentBalance(account, useSnapshotStore.getState().snapshots, records))
  const deltaTotal = ops.reduce((s, [, d]) => s + (Number(d) || 0), 0)
  // 净出金只会减少账户已分配总额；逐池余额已在上方校验，不应被既有的
  // 账户级超额状态拦截，否则用户无法通过出金逐步纠正历史分配不一致。
  if (deltaTotal <= 0.005) return { ok: true }
  const allocatedAfter = round2(
    allocs.filter((al) => al.accountId === accountId).reduce((s, al) => s + (Number(al.amount) || 0), 0) + deltaTotal
  )
  if (allocatedAfter > balance + 0.005) {
    return {
      ok: false,
      message: `分配合计将达 ${allocatedAfter.toFixed(2)}，超过账户余额 ${balance.toFixed(2)}。该账户可能已在「资金分配」中手工划入资产池，请先在「资金分配」中调整，避免重复分配。`,
    }
  }
  return { ok: true }
}

/** 依次校验并执行一组分配调整，任一失败则整体返回错误（不执行任何调整）。 */
const applyAllocOps = (accountId, ops, currency, prospectiveRecords) => {
  const check = canApplyAllocOps(accountId, ops, prospectiveRecords)
  if (!check.ok) return check
  for (const [poolId, delta] of ops) {
    useAllocationStore.getState().adjustForAccount(accountId, poolId, delta, currency)
  }
  return { ok: true }
}

/** 已通过校验后的纯应用（转账两侧各自校验通过后一并落账，保持原子性）。 */
const applyRaw = (accountId, ops, currency) => {
  ;(ops || []).forEach(([poolId, delta]) => {
    useAllocationStore.getState().adjustForAccount(accountId, poolId, delta, currency)
  })
}

/** 一条记录的池分配调整（单位：元）：直接取 pools 的带符号金额。 */
const allocOpsOf = (rec) =>
  (rec?.pools || [])
    .filter((p) => p.poolId && Math.abs(Number(p.amount) || 0) > 0.005)
    .map((p) => [p.poolId, Number(p.amount) || 0])

/** 同账户下旧记录 -> 新记录的净调整：按池合并（移除的池回滚，新增/改额的池应用）。 */
const allocOpsBetween = (oldRec, newRec) => {
  const map = new Map()
  allocOpsOf(oldRec).forEach(([poolId, amt]) => map.set(poolId, (map.get(poolId) || 0) - amt))
  allocOpsOf(newRec).forEach(([poolId, amt]) => map.set(poolId, (map.get(poolId) || 0) + amt))
  return [...map.entries()]
    .map(([poolId, delta]) => [poolId, round2(delta)])
    .filter(([, delta]) => Math.abs(delta) > 0.005)
}

/** 按账户合并一组“移除旧腿 + 加上新腿”的池调整：accountId -> [[poolId, delta], ...] */
const accountNetOps = (removals, additions) => {
  const map = new Map()
  const add = (accountId, poolId, delta) => {
    if (Math.abs(Number(delta) || 0) <= 0.005) return
    const m = map.get(accountId) || new Map()
    m.set(poolId, round2((m.get(poolId) || 0) + (Number(delta) || 0)))
    map.set(accountId, m)
  }
  ;(removals || []).forEach((rec) =>
    allocOpsOf(rec).forEach(([poolId, amt]) => add(rec.accountId, poolId, -amt))
  )
  ;(additions || []).forEach((rec) =>
    allocOpsOf(rec).forEach(([poolId, amt]) => add(rec.accountId, poolId, amt))
  )
  return [...map.entries()].map(([accountId, m]) => [accountId, [...m.entries()]])
}

/**
 * 校验并应用多个账户的池调整（整体原子）：
 * 先对每个账户单独校验（复用 canApplyAllocOps 的余额/逐池规则），全通过后一并应用。
 */
const applyMultiAccountOps = (entries, prospectiveRecords) => {
  for (const [accountId, ops] of entries) {
    if (!ops.length) continue
    const check = canApplyAllocOps(accountId, ops, prospectiveRecords)
    if (!check.ok) return check
  }
  for (const [accountId, ops] of entries) {
    if (!ops.length) continue
    const currency = useAssetStore.getState().assets.find((a) => a.id === accountId)?.currency || 'CNY'
    applyRaw(accountId, ops, currency)
  }
  return { ok: true }
}

/**
 * 构建转账的两条记录（不写库）。
 * 源腿按源账户现有池占比扣减，目标腿镜像同一批池；金额按 rate 换算。
 */
const buildTransferPair = ({ fromAccountId, toAccountId, amount, rate, date, note, transferId, now, poolSpec, sourceId }) => {
  const accts = useAssetStore.getState().assets
  const from = accts.find((a) => a.id === fromAccountId)
  const to = accts.find((a) => a.id === toAccountId)
  if (!from || !to) return { ok: false, error: '账户不存在' }
  const x = Math.abs(Number(amount) || 0)
  if (!(x > 0)) return { ok: false, error: '请输入正确的转账金额' }
  const r = Number(rate || 1)
  if (!(r > 0)) return { ok: false, error: '请输入正确的汇率' }
  if (!date) return { ok: false, error: '请选择日期' }

  const allocations = useAllocationStore.getState().allocations
  const sourcePoolIds = usePoolStore
    .getState()
    .pools.filter((p) => !p.archived)
    .map((p) => p.id)

  const projection = buildTransferProjection({
    fromAccountId,
    toAccountId,
    amount: x,
    rate: r,
    allocations,
    sourcePoolIds,
    poolSpec,
  })

  const outRec = {
    ...buildRecord(
      {
        accountId: fromAccountId,
        date,
        type: 'transfer',
        amount: projection.outAmount,
        note,
        pools: projection.outPools,
        currency: from.currency || 'CNY',
      },
      now,
      { id: newId() }
    ),
    transferId,
    leg: 'out',
    sourceId,
  }
  const inRec = {
    ...buildRecord(
      {
        accountId: toAccountId,
        date,
        type: 'transfer',
        amount: projection.inAmount,
        note,
        pools: projection.inPools,
        currency: to.currency || 'CNY',
      },
      now + 1,
      { id: newId() }
    ),
    transferId,
    leg: 'in',
    sourceId,
  }
  return { ok: true, outRec, inRec }
}

const validateTransferData = ({ fromAccountId, toAccountId }) => {
  if (!fromAccountId || !toAccountId) return { ok: false, error: '请选择转出与转入账户' }
  if (fromAccountId === toAccountId) return { ok: false, error: '转出与转入账户不能相同' }
  return { ok: true }
}

/**
 * 编辑记录时的分配补偿。
 * 同账户：按池合并为净变化后整体校验并应用。
 * 换账户：旧池的补偿必须回滚到「旧账户」上，否则旧账户的分配会凭空残留（分配无法完整联动）。
 * 跨账户时先分别校验两边，再一并应用，避免只改了一边的不一致状态。
 * prospectiveOld / prospectiveNew 是两侧各自的「写入后记录集」，仅用于余额校验。
 */
const syncAllocOnUpdate = (oldRec, newRec, prospectiveOld, prospectiveNew) => {
  if (oldRec.accountId === newRec.accountId) {
    return applyAllocOps(newRec.accountId, allocOpsBetween(oldRec, newRec), newRec.currency, prospectiveNew)
  }
  const oldOps = allocOpsOf(oldRec).map(([poolId, amt]) => [poolId, round2(-amt)])
  const newOps = allocOpsOf(newRec)
  const oldCheck = canApplyAllocOps(oldRec.accountId, oldOps, prospectiveOld)
  if (!oldCheck.ok) return oldCheck
  const newCheck = canApplyAllocOps(newRec.accountId, newOps, prospectiveNew)
  if (!newCheck.ok) return newCheck
  oldOps.forEach(([poolId, delta]) =>
    useAllocationStore.getState().adjustForAccount(oldRec.accountId, poolId, delta, oldRec.currency)
  )
  newOps.forEach(([poolId, delta]) =>
    useAllocationStore.getState().adjustForAccount(newRec.accountId, poolId, delta, newRec.currency)
  )
  return { ok: true }
}

const useAssetChangeStore = create(
  persist(
    (set, get) => ({
      records: [],

      addRecord: (data) => {
        const now = Date.now()
        const rec = buildRecord(data, now)
        const check = validatePools(rec.amount, rec.pools)
        if (!check.ok) return { ok: false, error: check.message }
        const prospective = [rec, ...get().records]
        const res = applyAllocOps(rec.accountId, allocOpsOf(rec), rec.currency, prospective)
        if (!res.ok) return { ok: false, error: res.message }
        set({ records: prospective })
        return { ok: true, record: rec }
      },

      addRecords: (list) => {
        const now = Date.now()
        const recs = []
        const errors = []
        ;(list || []).forEach((d, idx) => {
          const rec = buildRecord(d, now + idx)
          const check = validatePools(rec.amount, rec.pools)
          if (!check.ok) {
            errors.push({ index: idx, message: check.message, accountId: d.accountId })
            return
          }
          // 余额校验必须包含本记录自身及其后添加的记录，否则第二条腿/后续记录会被少算
          const prospective = [rec, ...recs, ...get().records]
          const res = applyAllocOps(rec.accountId, allocOpsOf(rec), rec.currency, prospective)
          if (!res.ok) {
            errors.push({ index: idx, message: res.message, accountId: d.accountId })
            return
          }
          recs.push(rec)
        })
        set({ records: [...recs, ...get().records] })
        return { ok: errors.length === 0, records: recs, errors }
      },

      updateRecord: (id, patch) => {
        const now = Date.now()
        const current = get().records.find((r) => r.id === id)
        if (!current) return { ok: false, error: '记录不存在' }
        if (current.transferId) {
          return { ok: false, error: '该记录属于账户间转账，请在转账列表里编辑整个转账' }
        }
        const amount = patch.amount !== undefined ? round2(patch.amount) : current.amount
        const sign = amount < 0 ? -1 : 1
        const rec = {
          ...current,
          accountId: patch.accountId ?? current.accountId,
          date: patch.date !== undefined ? patch.date || undefined : current.date,
          type: patch.type ?? current.type,
          amount,
          note: patch.note !== undefined ? String(patch.note).trim() : current.note,
          // 未传 pools 时保留原有分配；传入时按新方向重新取符号
          pools: patch.pools !== undefined ? normalizePools(patch.pools, sign) : current.pools,
          currency: patch.currency ?? current.currency,
          updatedAt: now,
        }
        if (!rec.pools) delete rec.pools
        const check = validatePools(rec.amount, rec.pools)
        if (!check.ok) return { ok: false, error: check.message, record: current }
        const prospectiveNew = get().records.map((r) => (r.id === id ? rec : r))
        // 换账户时旧账户侧相当于「移除了本记录」
        const prospectiveOld = get().records.filter((r) => r.id !== id)
        const res = syncAllocOnUpdate(current, rec, prospectiveOld, prospectiveNew)
        if (!res.ok) return { ok: false, error: res.message, record: current }
        set({ records: prospectiveNew })
        return { ok: true, record: rec }
      },

      removeRecord: (id, { skipPoolSync = false } = {}) => {
        const current = get().records.find((r) => r.id === id)
        if (!current) return { ok: false, error: '记录不存在' }
        if (current.transferId) {
          return { ok: false, error: '该记录属于账户间转账，请在转账列表里删除整个转账' }
        }
        const remaining = get().records.filter((r) => r.id !== id)
        if (!skipPoolSync) {
          const ops = allocOpsOf(current).map(([poolId, amt]) => [poolId, round2(-amt)])
          const res = applyAllocOps(current.accountId, ops, current.currency, remaining)
          if (!res.ok) return { ok: false, error: res.message }
        }
        set({ records: remaining })
        return { ok: true }
      },

      addTransfer: (data) => {
        const v = validateTransferData(data)
        if (!v.ok) return v
        const now = Date.now()
        const built = buildTransferPair({ ...data, transferId: newId(), now, poolSpec: data.poolSpec })
        if (!built.ok) return built
        const prospective = [built.outRec, built.inRec, ...get().records]
        const entries = accountNetOps([], [built.outRec, built.inRec])
        const res = applyMultiAccountOps(entries, prospective)
        if (!res.ok) return { ok: false, error: res.message }
        set({ records: prospective })
        return { ok: true, record: built.outRec }
      },

      updateTransfer: (transferId, data) => {
        const legs = get().records.filter((r) => r.transferId === transferId)
        if (legs.length !== 2) return { ok: false, error: '转账记录不存在或不完整' }
        const v = validateTransferData(data)
        if (!v.ok) return v
        const now = Date.now()
        const built = buildTransferPair({ ...data, transferId, now, poolSpec: data.poolSpec })
        if (!built.ok) return built
        const prospective = get().records
          .filter((r) => r.transferId !== transferId)
          .concat([built.outRec, built.inRec])
        const res = applyMultiAccountOps(
          accountNetOps(legs, [built.outRec, built.inRec]),
          prospective
        )
        if (!res.ok) return { ok: false, error: res.message, record: built.outRec }
        set({ records: prospective })
        return { ok: true, record: built.outRec }
      },

      removeTransfer: (transferId, { skipPoolSync = false } = {}) => {
        const legs = get().records.filter((r) => r.transferId === transferId)
        if (!legs.length) return { ok: false, error: '转账记录不存在' }
        const remaining = get().records.filter((r) => r.transferId !== transferId)
        if (!skipPoolSync) {
          const res = applyMultiAccountOps(accountNetOps(legs, []), remaining)
          if (!res.ok) return { ok: false, error: res.message }
        }
        set({ records: remaining })
        return { ok: true }
      },

      removeByAccount: (accountId) => {
        const records = get().records
        const doomed = records.filter((r) => r.accountId === accountId)
        const transferIds = new Set(doomed.map((r) => r.transferId).filter(Boolean))
        set({
          records: records.filter(
            (r) => !doomed.includes(r) && !(r.transferId && transferIds.has(r.transferId))
          ),
        })
      },

      setAll: (list) => set({ records: list || [] }),
      clear: () => set({ records: [] }),
    }),
    {
      name: STORAGE_KEYS.ASSET_CHANGES,
      storage: createJSONStorage(() => localStorage),
      version: 3,
      // v1 的 poolId（单一资产池）升级为 pools 数组，整笔金额归入该池，行为与原来一致
      migrate: (persistedState) => {
        const usedIds = new Set()
        const records = (persistedState?.records || []).map((r) => {
          const candidateId = r.id || r.sourceId
          const id = candidateId && !usedIds.has(candidateId) ? candidateId : newId()
          usedIds.add(id)
          const withId = { ...r, id }
          if (Array.isArray(withId.pools)) return withId
          if (!withId.poolId) return withId
          const { poolId, ...rest } = withId
          return { ...rest, pools: [{ poolId, amount: round2(withId.amount) }] }
        })
        return { ...(persistedState || {}), records }
      },
    }
  )
)

export default useAssetChangeStore
