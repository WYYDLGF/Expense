import { activeAccounts, getAccountCurrentBalance } from './assets'
import { currencyRateToCny } from './currencies'
import { STORAGE_KEYS, safeGet, safeSet } from './storage'

/** 资产池归属模式：family 家庭共同 / rll / wyy 个人 */
export const POOL_OWNER_MODES = [
  { value: 'family', label: '家庭' },
  { value: 'rll', label: 'RLL' },
  { value: 'wyy', label: 'WYY' },
]

export const POOL_OWNER_MODE_LABEL = (mode) =>
  POOL_OWNER_MODES.find((m) => m.value === mode)?.label || '家庭'

/** 第一阶段预置资产池（不写入业务逻辑，仅作为首次初始化的建议值） */
export const DEFAULT_POOLS = [
  { name: '日常消费金', description: '日常吃喝、交通、水电等日常开销的准备金', ownerMode: 'family' },
  { name: '家庭安全金', description: '应对失业、医疗等意外情况的应急资金', ownerMode: 'family' },
  { name: '三年目标金', description: '三年内计划使用的大额资金目标', ownerMode: 'family' },
  { name: '长期财富', description: '长期持有、用于增值的财富', ownerMode: 'family' },
  { name: '旅游基金', description: '旅游专项资金', ownerMode: 'family' },
]

export const buildDefaultPools = () =>
  DEFAULT_POOLS.map((p, i) => ({
    id: `pool_${i + 1}`,
    name: p.name,
    description: p.description,
    currency: 'CNY',
    targetAmount: 0,
    ownerMode: p.ownerMode || 'family',
    archived: false,
    sortOrder: i,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  }))

/** 首次启动（storage 中尚无池数据）时写入默认资产池，只执行一次 */
export const seedDefaultPoolsIfNeeded = () => {
  if (safeGet(STORAGE_KEYS.POOLS, null) == null) {
    safeSet(STORAGE_KEYS.POOLS, { state: { pools: buildDefaultPools() }, version: 1 })
  }
}

/** 活跃（未归档）资产池 */
export const activePools = (pools) => (pools || []).filter((p) => !p.archived)

/** 按 sortOrder → 名称排序 */
export const sortedPools = (pools) =>
  [...(pools || [])].sort((a, b) => {
    const sa = Number(a.sortOrder) || 0
    const sb = Number(b.sortOrder) || 0
    if (sa !== sb) return sa - sb
    return String(a.name).localeCompare(String(b.name), 'zh')
  })

export const allocationsForPool = (poolId, allocations) =>
  (allocations || []).filter((al) => al.poolId === poolId)

export const allocationsForAccount = (accountId, allocations) =>
  (allocations || []).filter((al) => al.accountId === accountId)

/**
 * 某账户现有资金分配在各资产池的占比权重 [{ poolId, weight }]。
 * 仅统计允许的资产池（allowedPoolIds 为 null/空 set 时不限制）；无任何分配时返回 []。
 * 供「转账按池占比扣减/镜像」与「未挂池变动按账户构成归池」共用，保持逻辑单一来源。
 */
export const allocationWeights = (accountId, allocations, allowedPoolIds = null) => {
  const allowed = allowedPoolIds instanceof Set ? allowedPoolIds : new Set(allowedPoolIds || [])
  const rows = (allocations || []).filter(
    (al) =>
      al.accountId === accountId &&
      (allowed.size === 0 || allowed.has(al.poolId)) &&
      (Number(al.amount) || 0) > 0.005
  )
  const total = rows.reduce((s, al) => s + (Number(al.amount) || 0), 0)
  if (total <= 0.005) return []
  return rows.map((al) => ({ poolId: al.poolId, weight: (Number(al.amount) || 0) / total }))
}

/** 某资产池当前金额 = 所有属于该池的分配之和 */
export const poolBalance = (poolId, allocations) =>
  Math.round(
    allocationsForPool(poolId, allocations).reduce((s, al) => s + (Number(al.amount) || 0), 0) *
      100
  ) / 100

/** 某资产池中，匹配指定币种的分配金额之和 */
export const poolBalanceInCurrency = (poolId, allocations, currency) => {
  const cur = String(currency || 'CNY').toUpperCase()
  return Math.round(
    allocationsForPool(poolId, allocations)
      .filter((al) => String(al.currency || 'CNY').toUpperCase() === cur)
      .reduce((s, al) => s + (Number(al.amount) || 0), 0) * 100
  ) / 100
}

/** 某账户已分配总额 */
export const allocatedForAccount = (accountId, allocations) =>
  Math.round(
    allocationsForAccount(accountId, allocations).reduce((s, al) => s + (Number(al.amount) || 0), 0) *
      100
  ) / 100

/** 某账户未分配金额 = 当前余额 - 已分配 */
export const unallocatedForAccount = (account, snapshots, assetChanges, allocations) =>
  Math.round(
    (getAccountCurrentBalance(account, snapshots, assetChanges) -
      allocatedForAccount(account?.id, allocations)) *
      100
  ) / 100

/** 账户的分配状态：{ balance, allocated, unallocated, overAllocated } */
export const allocationStatus = (account, snapshots, assetChanges, allocations) => {
  const balance = getAccountCurrentBalance(account, snapshots, assetChanges)
  const allocated = allocatedForAccount(account?.id, allocations)
  return {
    balance,
    allocated,
    unallocated: Math.round((balance - allocated) * 100) / 100,
    overAllocated: allocated > balance + 0.005,
  }
}

/** 全部已分配总额（含未设置归属账户） */
export const totalAllocated = (allocations) =>
  Math.round(
    (allocations || []).reduce((s, al) => s + (Number(al.amount) || 0), 0) * 100
  ) / 100

/** 按币种汇总已分配金额 */
export const totalAllocatedByCurrency = (allocations) => {
  const map = new Map()
  ;(allocations || []).forEach((al) => {
    const code = String(al.currency || 'CNY').toUpperCase()
    map.set(code, Math.round(((map.get(code) || 0) + (Number(al.amount) || 0)) * 100) / 100)
  })
  return Array.from(map.entries()).map(([code, total]) => ({ code, total }))
}

/** 历史遗留的池目标（分币种，已不推荐直接使用）：读取 { [currencyCode]: amount } */
export const poolTargetMap = (pool) => {
  if (!pool?.targets || typeof pool.targets !== 'object') return {}
  const map = {}
  for (const [code, amt] of Object.entries(pool.targets)) {
    const n = Number(amt)
    if (Number.isFinite(n) && n > 0) map[String(code).toUpperCase()] = Math.round(n * 100) / 100
  }
  return map
}

/** 池的人民币目标：旧分币种 targets 按汇率折算汇总，否则取单一 targetAmount */
export const poolTargetCny = (pool, currencies = []) => {
  const perCur = poolTargetMap(pool)
  if (Object.keys(perCur).length > 0) {
    const total = Object.entries(perCur).reduce(
      (s, [code, amt]) => s + Number(amt) * currencyRateToCny(currencies, code),
      0
    )
    return Math.round(total * 100) / 100
  }
  const legacy = Number(pool?.targetAmount)
  return Number.isFinite(legacy) && legacy > 0 ? Math.round(legacy * 100) / 100 : 0
}

/**
 * 资产池汇总（仅活跃账户的分配）：
 * { pool, amount, target, progress, totalCny, byCurrency, missingRates,
 *   accountCount, hasUnallocated, mismatch, mismatchAmount }
 * amount = 与 pool.currency 一致的分配之和（兼容保留）。
 * totalCny = 全部分配按汇率折合人民币；byCurrency = [{ code, amount, rate, amountCny }]。
 * target = 人民币目标（poolTargetCny）；progress = totalCny / target。
 * mismatch = 存在币种不一致的分配；missingRates = 汇率未设置、未计入总额的币种。
 */
export const poolSummaries = (pools, allocations, accounts, snapshots = [], assetChanges = [], currencies = []) => {
  const actives = activeAccounts(accounts)
  const liveIds = new Set(actives.map((a) => a.id))
  const relevant = (allocations || []).filter((al) => liveIds.has(al.accountId))
  const balById = new Map(actives.map((a) => [a.id, getAccountCurrentBalance(a, snapshots, assetChanges)]))
  const allocById = new Map(actives.map((a) => [a.id, allocatedForAccount(a.id, allocations)]))
  return activePools(pools).map((pool) => {
    const poolAllocs = relevant.filter((al) => al.poolId === pool.id)
    const poolCur = String(pool.currency || 'CNY').toUpperCase()
    const matching = poolAllocs.filter((al) => String(al.currency || 'CNY').toUpperCase() === poolCur)
    const mismatching = poolAllocs.filter((al) => String(al.currency || 'CNY').toUpperCase() !== poolCur)
    const accountIds = [...new Set(poolAllocs.map((al) => al.accountId))]
    const amount = matching.reduce((s, al) => s + (Number(al.amount) || 0), 0)
    const mismatchAmount = mismatching.reduce((s, al) => s + (Number(al.amount) || 0), 0)

    // 分币种金额明细（全部币种，不做折算外的取舍）
    const amountByCur = new Map()
    poolAllocs.forEach((al) => {
      const code = String(al.currency || 'CNY').toUpperCase()
      amountByCur.set(code, Math.round(((amountByCur.get(code) || 0) + (Number(al.amount) || 0)) * 100) / 100)
    })
    const byCurrency = [...amountByCur.keys()].sort().map((code) => {
      const amt = amountByCur.get(code)
      const rate = currencyRateToCny(currencies, code)
      return {
        code,
        amount: amt,
        rate,
        amountCny: Math.round(amt * rate * 100) / 100,
      }
    })
    const totalCny = Math.round(byCurrency.reduce((s, c) => s + c.amountCny, 0) * 100) / 100
    const missingRates = byCurrency.filter((c) => c.rate <= 0).map((c) => c.code)
    const target = poolTargetCny(pool, currencies)

    // 各账户在当前资产池中的金额与占比（按折合人民币降序）
    const accMap = new Map(actives.map((a) => [a.id, a]))
    const accountTotals = new Map()
    poolAllocs.forEach((al) => {
      const code = String(al.currency || 'CNY').toUpperCase()
      const rate = currencyRateToCny(currencies, code)
      const amt = Number(al.amount) || 0
      const amtCny = rate > 0 ? amt * rate : 0
      const acc = accMap.get(al.accountId)
      const key = al.accountId
      const prev = accountTotals.get(key) || {
        accountId: key,
        name: acc?.name || '未知账户',
        ownerId: acc?.ownerId || '',
        currency: code,
        amount: 0,
        amountCny: 0,
      }
      prev.amount = Math.round((prev.amount + amt) * 100) / 100
      prev.amountCny = Math.round((prev.amountCny + amtCny) * 100) / 100
      accountTotals.set(key, prev)
    })
    const accountShares = [...accountTotals.values()]
      .filter((x) => x.amountCny > 0)
      .sort((a, b) => b.amountCny - a.amountCny)
      .map((x) => ({
        ...x,
        shareOfPool: totalCny > 0 ? x.amountCny / totalCny : 0,
      }))

    return {
      pool,
      amount: Math.round(amount * 100) / 100,
      target,
      progress: target > 0 ? Math.round((totalCny / target) * 100) / 100 : null,
      totalCny,
      byCurrency,
      accountShares,
      missingRates,
      accountCount: accountIds.length,
      hasUnallocated: accountIds.some(
        (id) => (Number(balById.get(id)) || 0) - (Number(allocById.get(id)) || 0) > 0.005
      ),
      mismatch: mismatching.length > 0,
      mismatchAmount: Math.round(mismatchAmount * 100) / 100,
    }
  })
}

/**
 * 某资产池的资金构成：按账户归属分组。
 * poolCurrency 用于判断哪些分配计入总额；币种不一致的仍展示，但标记 mismatch。
 * 返回 { owners: [...], total, hasMismatch, mismatchSum }
 */
export const poolComposition = (poolId, allocations, accounts, poolCurrency = 'CNY') => {
  const liveMap = new Map(activeAccounts(accounts).map((a) => [a.id, a]))
  const poolCur = String(poolCurrency || 'CNY').toUpperCase()
  const allocs = allocationsForPool(poolId, allocations).filter((al) => liveMap.has(al.accountId))
  const groups = []
  const groupMap = new Map()
  let total = 0
  let mismatchSum = 0
  allocs.forEach((al) => {
    const account = liveMap.get(al.accountId)
    const owner = account.ownerId || ''
    if (!groupMap.has(owner)) {
      const g = {
        ownerId: owner,
        label: owner === 'rll' ? 'RLL' : owner === 'wyy' ? 'WYY' : '未设置归属',
        accounts: [],
      }
      groupMap.set(owner, g)
      groups.push(g)
    }
    const amt = Number(al.amount) || 0
    const cur = String(al.currency || 'CNY').toUpperCase()
    const matches = cur === poolCur
    groupMap.get(owner).accounts.push({ account, amount: amt, matchesCurrency: matches })
    if (matches) total += amt
    else mismatchSum += amt
  })
  return {
    owners: groups,
    total: Math.round(total * 100) / 100,
    hasMismatch: mismatchSum > 0.005,
    mismatchSum: Math.round(mismatchSum * 100) / 100,
  }
}

/** 账户的资金分配明细（按金额降序，过滤已被删除的池） */
export const accountAllocationBreakdown = (accountId, allocations, pools) => {
  const poolMap = new Map((pools || []).map((p) => [p.id, p]))
  return allocationsForAccount(accountId, allocations)
    .map((al) => ({ pool: poolMap.get(al.poolId), amount: Number(al.amount) || 0 }))
    .filter((x) => x.pool)
    .sort((a, b) => Number(b.amount) - Number(a.amount))
}

/** 分配保存校验：金额不能为负数、合计不能超过账户当前余额 */
export const validateAllocations = (balance, entries) => {
  let sum = 0
  for (const e of entries || []) {
    const n = Number(e.amount)
    if (!Number.isFinite(n) || n < 0) return { ok: false, message: '金额不能为负数' }
    sum += n
  }
  if (sum > Number(balance) + 0.005) {
    return { ok: false, message: '资产池分配金额不能超过账户当前余额' }
  }
  return { ok: true, message: '' }
}