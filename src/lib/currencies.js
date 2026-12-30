import { STORAGE_KEYS, safeGet, safeSet } from './storage'

/**
 * 标准币种基准数据（起始建议值）。
 * 实际币种以 Currency Dictionary 为准，用户在设置中可以新增/编辑/归档。
 * 账户只保存稳定 code（如 'CNY'），显示时通过字典 lookup。
 * rateToCny = 1 单位该币种折合多少人民币（可编辑，CNY 恒为 1）。
 */
export const DEFAULT_CURRENCIES = [
  { code: 'CNY', name: '人民币', symbol: '¥', decimals: 2, rateToCny: 1 },
  { code: 'HKD', name: '港币', symbol: 'HK$', decimals: 2, rateToCny: 0.92 },
  { code: 'USD', name: '美元', symbol: '$', decimals: 2, rateToCny: 7.1 },
  { code: 'EUR', name: '欧元', symbol: '€', decimals: 2, rateToCny: 7.7 },
  { code: 'JPY', name: '日元', symbol: '¥', decimals: 0, rateToCny: 0.048 },
]

/** 常用币种默认汇率回退表（字典缺失 rateToCny 时兜底） */
export const DEFAULT_RATE_MAP = Object.fromEntries(
  DEFAULT_CURRENCIES.map((c) => [c.code.toUpperCase(), c.rateToCny])
)

export const buildDefaultCurrencies = () =>
  DEFAULT_CURRENCIES.map((c, i) => ({
    id: c.code,
    code: c.code,
    name: c.name,
    symbol: c.symbol,
    decimals: c.decimals,
    rateToCny: c.rateToCny,
    archived: false,
    sortOrder: i,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  }))

/** 首次启动（storage 中尚无币种数据）时写入默认字典，只执行一次 */
export const seedDefaultCurrenciesIfNeeded = () => {
  if (safeGet(STORAGE_KEYS.CURRENCIES, null) == null) {
    safeSet(STORAGE_KEYS.CURRENCIES, { state: { currencies: buildDefaultCurrencies() }, version: 1 })
  }
}

/** 活跃（未归档）币种，按 sortOrder 排序 */
export const activeCurrencies = (currencies) =>
  (currencies || [])
    .filter((c) => !c.archived)
    .sort((a, b) => (Number(a.sortOrder) || 0) - (Number(b.sortOrder) || 0))

/** 全部币种按 sortOrder → code 排序（归档的排在后面） */
export const sortedCurrencies = (currencies) =>
  [...(currencies || [])].sort((a, b) => {
    const diff = (Number(a.sortOrder) || 0) - (Number(b.sortOrder) || 0)
    if (diff !== 0) return diff
    return String(a.archived ? 1 : 0) - String(b.archived ? 1 : 0) || String(a.code).localeCompare(b.code)
  })

export const currencyById = (currencies, id) =>
  (currencies || []).find((c) => c.id === id) || null

export const currencyByCode = (currencies, code) => {
  const c = code == null ? '' : String(code)
  return (currencies || []).find((cur) => String(cur.code).toUpperCase() === c.toUpperCase()) || null
}

/** 显示名：人民币（CNY）；字典缺失时回退 code 或空 */
export const currencyLabel = (currencies, code) => {
  const c = currencyByCode(currencies, code)
  if (!c) return code || ''
  return c.code === c.name || !c.name ? String(c.code) : `${c.name}（${c.code}）`
}

/** 1 单位该币种折合多少人民币：字典 rateToCny 优先，缺省回退 DEFAULT_RATE_MAP，再缺省为 0（未设置） */
export const currencyRateToCny = (currencies, code) => {
  const key = String(code || '').toUpperCase()
  if (key === 'CNY') return 1
  const c = currencyByCode(currencies, code)
  if (c) {
    const n = Number(c.rateToCny)
    if (Number.isFinite(n) && n > 0) return n
  }
  return DEFAULT_RATE_MAP[key] || 0
}

/** 金额显示按整数四舍五入；原始金额及币种精度设置不变 */
export const formatCurrencyValue = (value, currency) => {
  const n = Math.round(Number(value) || 0)
  const symbol = currency?.symbol ? String(currency.symbol) : currency?.code || ''
  const formatted = Math.abs(n).toLocaleString('zh-CN', { maximumFractionDigits: 0 })
  const sign = n < 0 ? '-' : ''
  return `${sign}${symbol}${formatted}`
}

/** 资产总览中按整数展示金额，不修改实际金额或币种精度 */
export const formatCurrencyInteger = (value, currency) => {
  const n = Math.round(Number(value) || 0)
  const symbol = currency?.symbol ? String(currency.symbol) : currency?.code || ''
  return `${symbol}${n.toLocaleString('zh-CN', { maximumFractionDigits: 0 })}`
}

/** 精确金额提示使用两位小数，适用于变动差额等需核对的数值 */
export const formatCurrencyPrecise = (value, currency) => {
  const n = Number(value) || 0
  const symbol = currency?.symbol ? String(currency.symbol) : currency?.code || ''
  return `${n < 0 ? '-' : ''}${symbol}${Math.abs(n).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

/** 完整金额展示：CNY ¥123.45；无字典回退为 code + 两位小数 */
export const formatCurrencyAmount = (value, currencies, code) => {
  const cur = currencyByCode(currencies, code)
  const codeText = cur?.code || code || ''
  return `${codeText} ${formatCurrencyValue(value, cur)}`.trim()
}

/** 校验币种条目：code 非空且唯一、name 非空、decimals 为非负整数 */
export const validateCurrencyEntry = (data, currencies, { ignoreId } = {}) => {
  const code = String(data.code || '').trim()
  const name = String(data.name || '').trim()
  const decimals = Number(data.decimals)
  if (!code) return { ok: false, message: '代码不能为空' }
  if (!/^[A-Za-z]{2,4}$/.test(code)) return { ok: false, message: '代码应为 2-4 位字母，如 CNY' }
  if (!name) return { ok: false, message: '名称不能为空' }
  if (!Number.isInteger(decimals) || decimals < 0) return { ok: false, message: '小数位必须是非负整数' }
  const dupe = (currencies || []).find(
    (c) => c.id !== ignoreId && String(c.code).toUpperCase() === code.toUpperCase()
  )
  if (dupe) return { ok: false, message: `代码 ${code} 已存在` }
  return { ok: true, message: '' }
}
