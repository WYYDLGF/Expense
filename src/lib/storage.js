const PREFIX = 'expense-app'

export const STORAGE_KEYS = {
  TRANSACTIONS: `${PREFIX}:transactions`,
  CATEGORIES: `${PREFIX}:categories`,
  BUDGETS: `${PREFIX}:budgets`,
  SETTINGS: `${PREFIX}:settings`,
  ASSETS: `${PREFIX}:assets`,
  SNAPSHOTS: `${PREFIX}:snapshots`,
  POOLS: `${PREFIX}:asset-pools`,
  ALLOCATIONS: `${PREFIX}:asset-allocations`,
  CURRENCIES: `${PREFIX}:currencies`,
  ACCOUNT_TYPES: `${PREFIX}:asset-account-types`,
  ASSET_CHANGES: `${PREFIX}:asset-changes`,
  VERSION: `${PREFIX}:version`,
}

// 自动备份单独存放，清空数据时不删除（作为最后的安全网）
export const BACKUPS_KEY = `${PREFIX}:backups`

export const safeGet = (key, fallback) => {
  try {
    const raw = localStorage.getItem(key)
    if (raw == null) return fallback
    return JSON.parse(raw)
  } catch (e) {
    console.warn('[storage] read failed:', key, e)
    return fallback
  }
}

export const safeSet = (key, value) => {
  try {
    localStorage.setItem(key, JSON.stringify(value))
    return true
  } catch (e) {
    console.error('[storage] write failed:', key, e)
    return false
  }
}

export const safeRemove = (key) => {
  try {
    localStorage.removeItem(key)
  } catch (e) {
    console.warn('[storage] remove failed:', key, e)
  }
}

export const clearAll = () => {
  Object.values(STORAGE_KEYS).forEach(safeRemove)
}
