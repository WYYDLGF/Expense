import dayjs from 'dayjs'
import { STORAGE_KEYS, BACKUPS_KEY, safeGet, safeSet } from './storage'
import { parseArrayText, parseStateText, downloadJson } from './exportImport'

export const VERSION = 1
export const MAX_BACKUPS = 6

// 参与备份的 localStorage key（保存原始字符串，恢复时可精确还原）
const SOURCE_KEYS = [
  STORAGE_KEYS.TRANSACTIONS,
  STORAGE_KEYS.CATEGORIES,
  STORAGE_KEYS.BUDGETS,
  STORAGE_KEYS.SETTINGS,
  STORAGE_KEYS.ASSETS,
  STORAGE_KEYS.SNAPSHOTS,
  STORAGE_KEYS.POOLS,
  STORAGE_KEYS.ALLOCATIONS,
  STORAGE_KEYS.CURRENCIES,
  STORAGE_KEYS.ACCOUNT_TYPES,
  STORAGE_KEYS.ASSET_CHANGES,
]

export const getBackups = () => {
  const list = safeGet(BACKUPS_KEY, [])
  return Array.isArray(list) ? list : []
}

/** 每月首次打开时自动创建快照；返回新备份，当月已有则返回 null */
export const maybeAutoBackup = () => {
  const month = dayjs().format('YYYY-MM')
  const transactionCount = parseArrayText(localStorage.getItem(STORAGE_KEYS.TRANSACTIONS)).length
  const currentMonthBackup = getBackups().find((backup) => backup.month === month)
  if (currentMonthBackup && !(currentMonthBackup.txCount === 0 && transactionCount > 0)) return null
  return createBackup(month)
}

export const createBackup = (month = dayjs().format('YYYY-MM')) => {
  const snapshot = {
    id: `bk-${Date.now()}`,
    month,
    createdAt: new Date().toISOString(),
    txCount: parseArrayText(localStorage.getItem(STORAGE_KEYS.TRANSACTIONS)).length,
    raw: Object.fromEntries(SOURCE_KEYS.map((k) => [k, localStorage.getItem(k)])),
  }
  const list = [snapshot, ...getBackups().filter((b) => b.month !== month)].slice(0, MAX_BACKUPS)
  safeSet(BACKUPS_KEY, list)
  // 尝试写入本机开发服务器的 backups/；Cloudflare Pages 上没有该接口
  saveToProject(snapshot)
  return snapshot
}

const backupFileName = (backup) => `expense-backup-${backup.month}.json`

const markSaved = (id) => {
  safeSet(
    BACKUPS_KEY,
    getBackups().map((b) => (b.id === id ? { ...b, savedToFolder: true } : b))
  )
}

const buildExportData = (backup) => ({
  version: VERSION,
  exportedAt: backup.createdAt,
  transactions: parseArrayText(backup.raw[STORAGE_KEYS.TRANSACTIONS]),
  categories: parseArrayText(backup.raw[STORAGE_KEYS.CATEGORIES]),
  budgets: parseStateText(backup.raw[STORAGE_KEYS.BUDGETS], {}),
  settings: parseStateText(backup.raw[STORAGE_KEYS.SETTINGS], {}),
  assets: parseArrayText(backup.raw[STORAGE_KEYS.ASSETS]),
  snapshots: parseArrayText(backup.raw[STORAGE_KEYS.SNAPSHOTS]),
  pools: parseArrayText(backup.raw[STORAGE_KEYS.POOLS]),
  allocations: parseArrayText(backup.raw[STORAGE_KEYS.ALLOCATIONS]),
  currencies: parseArrayText(backup.raw[STORAGE_KEYS.CURRENCIES]),
  assetAccountTypes: parseArrayText(backup.raw[STORAGE_KEYS.ACCOUNT_TYPES]),
  assetChanges: parseArrayText(backup.raw[STORAGE_KEYS.ASSET_CHANGES]),
})

/** 把快照写入项目文件夹，成功返回 true（开发/预览服务器未运行时返回 false） */
export const saveBackupToProject = async (id) => {
  const backup = getBackups().find((b) => b.id === id)
  if (!backup) return false
  return saveToProject(backup)
}

const saveToProject = async (backup) => {
  try {
    const res = await fetch('/__backup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        filename: backupFileName(backup),
        data: buildExportData(backup),
      }),
    })
    const ok = (await res.json())?.ok === true
    if (ok) markSaved(backup.id)
    return ok
  } catch {
    return false
  }
}

/** 启动时补写尚未保存到项目文件夹的快照（含旧版本创建的备份） */
export const syncUnsavedBackups = async () => {
  const unsaved = getBackups().filter((b) => !b.savedToFolder)
  for (const backup of unsaved) {
    await saveToProject(backup)
  }
  return unsaved.length
}

export const deleteBackup = (id) => {
  safeSet(BACKUPS_KEY, getBackups().filter((b) => b.id !== id))
}

/** 用快照覆盖当前数据并刷新页面（store 会重新从 localStorage 水合） */
export const restoreBackup = (id) => {
  const backup = getBackups().find((b) => b.id === id)
  if (!backup?.raw) return false
  SOURCE_KEYS.forEach((key) => {
    const val = backup.raw[key]
    try {
      if (val == null) localStorage.removeItem(key)
      else localStorage.setItem(key, val)
    } catch {
      /* ignore */
    }
  })
  window.location.reload()
  return true
}

/** 下载为标准 JSON 备份文件，与「导出数据 / 导入」格式互通 */
export const downloadBackup = (id) => {
  const backup = getBackups().find((b) => b.id === id)
  if (!backup) return
  downloadJson(buildExportData(backup), backupFileName(backup))
}
