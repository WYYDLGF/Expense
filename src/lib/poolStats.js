import { currencyRateToCny } from '@/lib/currencies'
import { activeAccounts } from '@/lib/assets'
import { sortedPools, poolSummaries, allocationWeights } from '@/lib/pools'
import { USER_LABEL } from '@/lib/users'

export const POOL_COLORS = ['#5d9b67', '#d17a62', '#5c9489', '#d09446', '#7b8fa1', '#8ab890', '#a97b6d', '#6d8f72', '#c28c6e', '#93a89a']
export const UNLINKED_COLOR = '#9ca3af'

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100

/** 资产变动记录是否落在所选期间（date 优先，回退 month 字段） */
export const inPeriod = (r, range, ym, year) => {
  const m = (r.date ? String(r.date).slice(0, 7) : r.month ? `${r.month}-01`.slice(0, 7) : '').slice(0, 7)
  if (range === 'month') return !!m && m === ym
  if (range === 'year') return !!m && m.slice(0, 4) === year
  return true
}

/**
 * 资产池期间净变动统计（纯函数，无副作用）。
 *
 * 归属规则：
 *  1. 变动记录上显式指定的资产池优先，按各池金额占本笔的比例分摊；
 *  2. 未显式挂池的余额部分，按该账户「资金分配」的现有占比自动摊入各池；
 *  3. 账户确实没有任何资金分配时，才计入「未关联资产池」。
 * 同时按来源账户汇总净变动，并记录每个池的净变动分别来自哪些账户。
 */
export const computePoolStats = ({
  pools = [],
  allocations = [],
  accounts = [],
  snapshots = [],
  assetChanges = [],
  currencies = [],
  range = 'month',
  ym,
  year,
} = {}) => {
  const liveIds = new Set(activeAccounts(accounts).map((a) => a.id))
  const summaries = poolSummaries(pools, allocations, accounts, snapshots, assetChanges, currencies)
  const byPool = new Map(summaries.map((s) => [s.pool.id, s]))

  const nets = new Map()
  const acctNets = new Map()
  let unlinkedNet = 0
  let unlinkedCount = 0
  let missingCount = 0
  let changeCount = 0

  const assetById = new Map(accounts.map((a) => [a.id, a]))
  const accountNameOf = (accountId) => assetById.get(accountId)?.name || '已删除账户'

  /** 记录一笔归属：同时累计池净额与「该池净变动来自哪些账户」 */
  const addNet = (poolId, value, accountId) => {
    const cur = nets.get(poolId) || { net: 0, count: 0, byAccount: {} }
    cur.net = round2(cur.net + value)
    cur.count += 1
    if (accountId) cur.byAccount[accountId] = round2((cur.byAccount[accountId] || 0) + value)
    nets.set(poolId, cur)
  }

  const addAcctNet = (accountId, value) => {
    const cur = acctNets.get(accountId) || { net: 0, count: 0 }
    cur.net = round2(cur.net + value)
    cur.count += 1
    acctNets.set(accountId, cur)
  }

  /** 该账户现有资金分配在各池的占比（权重，仅限仍在统计内的资产池） */
  const allocWeightsOf = (accountId) =>
    allocationWeights(accountId, allocations, byPool.keys())

  /** 按账户分配构成摊入各池（末项吸收舍入误差）；无任何分配时才计入未关联 */
  const spreadByComposition = (accountId, cnyAmount) => {
    const weights = allocWeightsOf(accountId)
    if (!weights.length) {
      unlinkedNet += cnyAmount
      unlinkedCount += 1
      return
    }
    let assigned = 0
    weights.forEach((w, i) => {
      const value = i === weights.length - 1 ? round2(cnyAmount - assigned) : round2(cnyAmount * w.weight)
      assigned = round2(assigned + value)
      addNet(w.poolId, value, accountId)
    })
  }

  assetChanges.forEach((r) => {
    if (!inPeriod(r, range, ym, year)) return
    const code = String(r.currency || 'CNY').toUpperCase()
    const rate = currencyRateToCny(currencies, code)
    if (rate <= 0) {
      missingCount += 1
      return
    }
    const cny = round2((Number(r.amount) || 0) * rate)
    const recAbs = Math.abs(round2(Number(r.amount) || 0))
    if (recAbs <= 0.005) return
    addAcctNet(r.accountId, cny)
    if (!liveIds.has(r.accountId)) {
      unlinkedNet += cny
      unlinkedCount += 1
      return
    }
    changeCount += 1
    const sign = cny < 0 ? -1 : 1
    const splits = (r.pools || []).filter((p) => p.poolId && Math.abs(Number(p.amount) || 0) > 0.005)
    const linkedAbs = splits.reduce((s, p) => s + Math.abs(Number(p.amount) || 0), 0)
    splits.forEach((p) => {
      addNet(p.poolId, round2((Math.abs(Number(p.amount) || 0) / recAbs) * Math.abs(cny) * sign), r.accountId)
    })
    const restAbs = recAbs - linkedAbs
    if (restAbs > 0.005) {
      spreadByComposition(r.accountId, round2((restAbs / recAbs) * Math.abs(cny) * sign))
    }
  })

  const rows = sortedPools(pools)
    .filter((p) => !p.archived && byPool.has(p.id))
    .map((pool, idx) => {
      const s = byPool.get(pool.id)
      const { net = 0, count = 0, byAccount = {} } = nets.get(pool.id) || {}
      const end = s?.totalCny || 0
      const start = round2(end - net)
      const detail = Object.entries(byAccount)
        .map(([accountId, value]) => {
          const acct = assetById.get(accountId)
          return { id: accountId, name: accountNameOf(accountId), ownerId: acct?.ownerId, value }
        })
        .filter((d) => Math.abs(d.value) > 0.005)
        .sort((a, b) => Math.abs(b.value) - Math.abs(a.value))
      return { pool, name: pool.name, color: POOL_COLORS[idx % POOL_COLORS.length], net, count, start, end, detail }
    })
    .filter((x) => x.end > 0 || x.count > 0)
    .sort((a, b) => b.end - a.end)

  const totalEnd = round2(rows.reduce((sum, x) => sum + x.end, 0))
  const totalNet = round2(rows.reduce((sum, x) => sum + x.net, 0))
  const totalNetCny = round2(totalNet + unlinkedNet)

  const pie = rows
    .filter((x) => x.end > 0)
    .map((x) => ({
      name: x.name,
      value: Number(x.end.toFixed(2)),
      color: x.color,
      share: totalEnd > 0 ? ((x.end / totalEnd) * 100).toFixed(1) : 0,
    }))

  const netBar = rows.map((x) => ({
    name: x.name,
    value: x.net,
    color: x.net >= 0 ? '#5d9b67' : '#d17a62',
    count: x.count,
    detail: x.detail,
  }))
  if (unlinkedCount > 0) {
    netBar.push({ name: '未关联资产池', value: round2(unlinkedNet), color: UNLINKED_COLOR, count: unlinkedCount, detail: [] })
  }

  /** 各账户期间净变动：直接体现每笔变动的来源账户 */
  const acctBar = Array.from(acctNets.entries())
    .map(([accountId, a]) => {
      const acct = assetById.get(accountId)
      return {
        name: accountNameOf(accountId),
        ownerId: acct?.ownerId,
        value: a.net,
        count: a.count,
        color: a.net >= 0 ? '#5d9b67' : '#d17a62',
      }
    })
    .filter((x) => Math.abs(x.value) > 0.005 || x.count > 0)
    .sort((a, b) => Math.abs(b.value) - Math.abs(a.value))

  return {
    rows,
    pie,
    netBar,
    acctBar,
    totalEnd,
    totalNet,
    totalNetCny,
    unlinkedNet: round2(unlinkedNet),
    unlinkedCount,
    missingCount,
    changeCount,
    linkedCount: Math.max(changeCount - unlinkedCount, 0),
    hasAny: totalEnd > 0 || rows.length > 0 || changeCount > 0 || unlinkedCount > 0,
  }
}