import { USER_LABEL } from './users'
import { currencyRateToCny } from './currencies'

export const ASSET_TYPES = [
  { value: 'cash', label: '现金' },
  { value: 'payment', label: '支付账户' },
  { value: 'bank', label: '银行卡' },
  { value: 'credit', label: '信用账户' },
  { value: 'investment', label: '投资账户' },
  { value: 'other', label: '其他' },
]

export const ASSET_TYPE_LABEL = (type) =>
  ASSET_TYPES.find((t) => t.value === type)?.label || type

export const CURRENCIES = [
  { value: 'CNY', label: 'CNY 人民币' },
  { value: 'USD', label: 'USD 美元' },
  { value: 'EUR', label: 'EUR 欧元' },
  { value: 'HKD', label: 'HKD 港元' },
  { value: 'JPY', label: 'JPY 日元' },
]

export const CURRENCY_LABEL = (currency) =>
  CURRENCIES.find((c) => c.value === currency)?.value || currency || 'CNY'

/** 活跃（未归档）账户 */
export const activeAccounts = (accounts) =>
  (accounts || []).filter((a) => !a.archived)

/** 账户当前余额的基准快照（最新一条，按日期 + createdAt 排序） */
export const latestSnapshotFor = (accountId, snapshots) =>
  (snapshots || [])
    .filter((s) => s.accountId === accountId)
    .sort(
      (a, b) =>
        String(b.date).localeCompare(String(a.date)) ||
        (b.createdAt || 0) - (a.createdAt || 0)
    )[0]

/** 资产变动记录类型：入金/出金/利息/市场盈亏/汇率变化/其他 */
export const ASSET_CHANGE_TYPES = [
  { value: 'deposit', label: '入金', defaultSign: 1 },
  { value: 'withdraw', label: '出金', defaultSign: -1 },
  { value: 'interest', label: '利息', defaultSign: 1 },
  { value: 'market', label: '市场盈亏', defaultSign: 1 },
  { value: 'fx', label: '汇率变化', defaultSign: 1 },
  { value: 'other', label: '其他', defaultSign: 1 },
]

export const ASSET_CHANGE_TYPE_LABEL = (type) =>
  ASSET_CHANGE_TYPES.find((t) => t.value === type)?.label || type

/** 记录的有效日期：有 date 用 date；只有 month 视为当月 1 日（与快照同日的不再重复计入）。 */
export const changeEffectiveDate = (ch) => ch?.date || (ch?.month ? `${ch.month}-01` : '')

/** 变动记录的写入时间戳（无快照账户据此判断该变动是否已被手动余额吸收）。 */
export const changeStamp = (ch) =>
  Math.max(Number(ch?.updatedAt) || 0, Number(ch?.createdAt) || 0)

/**
 * 账户当前余额：
 * - 有快照：以最新快照为基准，只累加基准日期「之后」的资产变动记录（amount 为带符号净额）；
 * - 无快照：以账户上的手动 balance 字段为基准，叠加「手动同步余额之后」新增的变动记录。
 *   手动改余额会写入 meta.balanceSyncedAt 时间戳，该时间点之前的变动视为已包含在余额里，
 *   不再重复累加，因此老数据不会因升级而跳变。
 * 资产变动与记账完全独立——账务记录不影响资产余额。
 */
export const getAccountCurrentBalance = (account, snapshots, assetChanges) => {
  const latest = latestSnapshotFor(account?.id, snapshots)
  const changes = (assetChanges || []).filter((ch) => ch?.accountId === account?.id)

  if (!latest) {
    const syncedAt = Number(account?.meta?.balanceSyncedAt) || 0
    const delta = changes.reduce(
      (sum, ch) => (changeStamp(ch) > syncedAt ? sum + (Number(ch.amount) || 0) : sum),
      0
    )
    return Math.round(((Number(account?.balance) || 0) + delta) * 100) / 100
  }

  const base = Number(latest.balance) || 0
  const baseDate = latest.date || ''
  const delta = changes.reduce(
    (sum, ch) => (changeEffectiveDate(ch) > baseDate ? sum + (Number(ch.amount) || 0) : sum),
    0
  )
  return Math.round((base + delta) * 100) / 100
}

/** 账户最近一次余额基准日期（无快照时回退 meta / 创建日，保证展示统一） */
const localDate = (ts) => {
  if (!ts) return ''
  const d = new Date(ts)
  if (Number.isNaN(d.getTime())) return ''
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export const accountBaseDate = (account, snapshots) =>
  latestSnapshotFor(account?.id, snapshots)?.date ||
  account?.meta?.snapshotDate ||
  localDate(account?.createdAt)

/**
 * 按归属人汇总活跃账户当前余额。
 * 返回：{ rll, wyy, family, unassigned }
 * family = rll + wyy；未设置归属的账户另计，不计入家庭总资产。
 */
export const totalsByOwner = (accounts, snapshots, assetChanges) => {
  const sum = { rll: 0, wyy: 0, unassigned: 0 }
  activeAccounts(accounts).forEach((a) => {
    const bal = getAccountCurrentBalance(a, snapshots, assetChanges)
    if (a.ownerId === 'rll') sum.rll += bal
    else if (a.ownerId === 'wyy') sum.wyy += bal
    else sum.unassigned += bal
  })
  const round = (n) => Math.round(n * 100) / 100
  return {
    rll: round(sum.rll),
    wyy: round(sum.wyy),
    unassigned: round(sum.unassigned),
    family: round(sum.rll + sum.wyy),
  }
}

/** 老 API 兼容：总资产 = 未归档账户手动余额合计 */
export const TOTAL_ASSETS = (accounts) =>
  activeAccounts(accounts).reduce((sum, a) => sum + (Number(a.balance) || 0), 0)

/**
 * 按币种分别统计活跃账户当前余额。
 * 返回 [{ code, total }]，只包含余额不为 0 的币种。
 */
export const currencyTotals = (accounts, snapshots, assetChanges) => {
  const map = new Map()
  activeAccounts(accounts).forEach((a) => {
    const bal = getAccountCurrentBalance(a, snapshots, assetChanges)
    if (bal === 0) return
    const code = String(a.currency || 'CNY').toUpperCase()
    map.set(code, Math.round(((map.get(code) || 0) + bal) * 100) / 100)
  })
  return Array.from(map.entries()).map(([code, total]) => ({ code, total }))
}

/**
 * 按归属人 × 币种汇总：
 * { rll: Map<code,total>, wyy: Map<code,total>, unassigned: Map<code,total> }
 * 以及 family（仅 rll + wyy）的汇总 Map。
 */
export const totalsByOwnerByCurrency = (accounts, snapshots, assetChanges) => {
  const res = { rll: new Map(), wyy: new Map(), unassigned: new Map(), family: new Map() }
  activeAccounts(accounts).forEach((a) => {
    const bal = getAccountCurrentBalance(a, snapshots, assetChanges)
    if (bal === 0) return
    const code = String(a.currency || 'CNY').toUpperCase()
    const owner = a.ownerId
    const target = owner === 'rll' ? res.rll : owner === 'wyy' ? res.wyy : res.unassigned
    target.set(code, Math.round(((target.get(code) || 0) + bal) * 100) / 100)
  })
  const allCodes = new Set([...res.rll.keys(), ...res.wyy.keys()])
  allCodes.forEach((code) => {
    res.family.set(code, Math.round(((res.rll.get(code) || 0) + (res.wyy.get(code) || 0)) * 100) / 100)
  })
  return res
}

export { USER_LABEL }

/**
 * 按归属人汇总活跃账户当前余额（折合人民币）。
 * 每个账户余额先按币种汇率折算为 CNY，再按归属人汇总。
 * 返回：{ rll, wyy, family, unassigned }，单位：CNY
 */
export const totalsByOwnerInCny = (accounts, snapshots, assetChanges, currencies) => {
  const sum = { rll: 0, wyy: 0, unassigned: 0 }
  activeAccounts(accounts).forEach((a) => {
    const bal = getAccountCurrentBalance(a, snapshots, assetChanges)
    const code = String(a.currency || 'CNY').toUpperCase()
    const rate = currencyRateToCny(currencies, code)
    const cny = bal * rate
    if (a.ownerId === 'rll') sum.rll += cny
    else if (a.ownerId === 'wyy') sum.wyy += cny
    else sum.unassigned += cny
  })
  const round = (n) => Math.round(n * 100) / 100
  return {
    rll: round(sum.rll),
    wyy: round(sum.wyy),
    unassigned: round(sum.unassigned),
    family: round(sum.rll + sum.wyy),
  }
}