import { activeAccounts, getAccountCurrentBalance } from './assets'
import { currencyRateToCny } from './currencies'

/**
 * 资产账户风险等级（资产账户属性，与资产池 / 币种相互独立）。
 * 值仅存于账户字段 riskLevel，空串/null 表示未分类。
 */
export const RISK_LEVELS = [
  { value: 'R0', name: '现金/极低风险', short: 'R0', description: '现金及类现金，几乎无波动', sortOrder: 0, color: '#10B981' },
  { value: 'R1', name: '低风险',         short: 'R1', description: '货币基金、短期存款等',   sortOrder: 1, color: '#14B8A6' },
  { value: 'R2', name: '中低风险',       short: 'R2', description: '债券类、稳健理财',       sortOrder: 2, color: '#0EA5E9' },
  { value: 'R3', name: '中风险',         short: 'R3', description: '混合型、平衡配置',       sortOrder: 3, color: '#F59E0B' },
  { value: 'R4', name: '高风险',         short: 'R4', description: '偏股型、成长类',         sortOrder: 4, color: '#F97316' },
  { value: 'R5', name: '极高风险',       short: 'R5', description: '股票、加密等高波动品种', sortOrder: 5, color: '#EF4444' },
]

/** 按 riskLevel 值快速查找 */
export const riskLevelByValue = (value) =>
  RISK_LEVELS.find((r) => r.value === value) || null

/** 展示名：R2 · 中低风险 */
export const riskLevelLabel = (value) => {
  const r = riskLevelByValue(value)
  return r ? `${r.short}·${r.name}` : '未分类'
}

/** 徽标主色调（tailwind 类），未分类回退灰色 */
export const RISK_LEVEL_TINTS = {
  R0: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300',
  R1: 'bg-teal-50 text-teal-600 dark:bg-teal-500/15 dark:text-teal-300',
  R2: 'bg-sky-50 text-sky-600 dark:bg-sky-500/15 dark:text-sky-300',
  R3: 'bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300',
  R4: 'bg-orange-50 text-orange-600 dark:bg-orange-500/15 dark:text-orange-300',
  R5: 'bg-red-50 text-red-600 dark:bg-red-500/15 dark:text-red-300',
}

export const riskTintOf = (value) => RISK_LEVEL_TINTS[value] || RISK_LEVEL_TINTS.R0

/**
 * 按风险等级汇总活跃账户当前余额（折合人民币，保持系统基准币种 CNY）。
 * scope: 'family'（rll + wyy）/ 'rll' / 'wyy'。
 * 返回 { byRisk: Map<'R0'..'R5'|null, amountCny>, totalCny, missingRates: string[] }
 * null 键代表「未分类」（未设置风险等级）。
 */
export const riskTotalsByOwner = (accounts, snapshots = [], assetChanges = [], currencies = [], scope = 'family') => {
  const accs = activeAccounts(accounts || []).filter((a) => {
    if (scope === 'family') return a.ownerId === 'rll' || a.ownerId === 'wyy'
    return a.ownerId === scope
  })
  const byRisk = new Map()
  const missingRates = new Set()
  let totalCny = 0
  accs.forEach((a) => {
    const bal = getAccountCurrentBalance(a, snapshots, assetChanges)
    if (bal === 0) return
    const code = String(a.currency || 'CNY').toUpperCase()
    const rate = currencyRateToCny(currencies, code)
    if (rate <= 0) {
      missingRates.add(code)
      return
    }
    const cny = Math.round(bal * rate * 100) / 100
    const key = a.riskLevel || null
    byRisk.set(key, Math.round(((byRisk.get(key) || 0) + cny) * 100) / 100)
    totalCny = Math.round((totalCny + cny) * 100) / 100
  })
  return { byRisk, totalCny, missingRates: [...missingRates] }
}