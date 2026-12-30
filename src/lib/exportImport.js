import { STORAGE_KEYS } from './storage'

const VERSION = 1

export const exportAll = () => {
  const data = {
    version: VERSION,
    exportedAt: new Date().toISOString(),
    transactions: safeReadArray(STORAGE_KEYS.TRANSACTIONS),
    categories: safeReadArray(STORAGE_KEYS.CATEGORIES),
    budgets: safeReadJson(STORAGE_KEYS.BUDGETS, { budgets: [], annualBudgets: {} }),
    settings: safeReadJson(STORAGE_KEYS.SETTINGS, {}),
    assets: safeReadArray(STORAGE_KEYS.ASSETS),
    snapshots: safeReadArray(STORAGE_KEYS.SNAPSHOTS),
    pools: safeReadArray(STORAGE_KEYS.POOLS),
    allocations: safeReadArray(STORAGE_KEYS.ALLOCATIONS),
    currencies: safeReadArray(STORAGE_KEYS.CURRENCIES),
    assetAccountTypes: safeReadArray(STORAGE_KEYS.ACCOUNT_TYPES),
    assetChanges: safeReadArray(STORAGE_KEYS.ASSET_CHANGES),
  }
  downloadJson(data, `expense-backup-${new Date().toISOString().slice(0, 10)}.json`)
}

export const downloadJson = (data, filename) => {
  const blob = new Blob([JSON.stringify(data, null, 2)], {
    type: 'application/json',
  })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

const parseArrayText = (raw) => {
  try {
    if (!raw) return []
    const parsed = JSON.parse(raw)
    // Zustand persist: { state: { [field]: [...] }, version: N }
    if (parsed && typeof parsed === 'object' && 'state' in parsed && parsed.state) {
      for (const val of Object.values(parsed.state)) {
        if (Array.isArray(val)) return val
      }
    }
    if (Array.isArray(parsed)) return parsed
    return []
  } catch {
    return []
  }
}
const parseStateText = (raw, fb = {}) => {
  try {
    if (!raw) return fb
    const parsed = JSON.parse(raw)
    // Zustand persist: { state: { ... }, version: N }
    if (parsed && typeof parsed === 'object' && 'state' in parsed && parsed.state) {
      return parsed.state
    }
    return parsed
  } catch {
    return fb
  }
}

export const safeReadArray = (key) => parseArrayText(localStorage.getItem(key))
export const safeReadJson = (key, fb = {}) => parseStateText(localStorage.getItem(key), fb)
export { parseArrayText, parseStateText }

function unwrap(value) {
  // Zustand persist wrapper: { state: { [field]: [...] }, version: N }
  if (value && typeof value === 'object' && 'state' in value && 'version' in value) {
    const state = value.state
    if (state && typeof state === 'object') {
      for (const val of Object.values(state)) {
        if (Array.isArray(val)) return val
      }
      return state
    }
  }
  return value
}

export const importAll = (file) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = (e) => {
      try {
        const data = JSON.parse(e.target.result)
        if (typeof data !== 'object' || data == null) {
          reject(new Error('文件格式错误'))
          return
        }
        if (data.transactions) localStorage.setItem(STORAGE_KEYS.TRANSACTIONS, JSON.stringify(unwrap(data.transactions)))
        if (data.categories) localStorage.setItem(STORAGE_KEYS.CATEGORIES, JSON.stringify(unwrap(data.categories)))
        if (data.budgets) localStorage.setItem(STORAGE_KEYS.BUDGETS, JSON.stringify(unwrap(data.budgets)))
        if (data.settings) localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(unwrap(data.settings)))
        if (data.assets) localStorage.setItem(STORAGE_KEYS.ASSETS, JSON.stringify(unwrap(data.assets)))
        if (data.snapshots) localStorage.setItem(STORAGE_KEYS.SNAPSHOTS, JSON.stringify(unwrap(data.snapshots)))
        if (data.pools) localStorage.setItem(STORAGE_KEYS.POOLS, JSON.stringify(unwrap(data.pools)))
        if (data.allocations) localStorage.setItem(STORAGE_KEYS.ALLOCATIONS, JSON.stringify(unwrap(data.allocations)))
        if (data.currencies) localStorage.setItem(STORAGE_KEYS.CURRENCIES, JSON.stringify(unwrap(data.currencies)))
        if (data.assetAccountTypes) localStorage.setItem(STORAGE_KEYS.ACCOUNT_TYPES, JSON.stringify(unwrap(data.assetAccountTypes)))
        if (data.assetChanges) localStorage.setItem(STORAGE_KEYS.ASSET_CHANGES, JSON.stringify(unwrap(data.assetChanges)))
        localStorage.setItem(STORAGE_KEYS.VERSION, String(data.version || VERSION))
        resolve(data)
      } catch (err) {
        reject(err)
      }
    }
    reader.onerror = () => reject(new Error('文件读取失败'))
    reader.readAsText(file)
  })
