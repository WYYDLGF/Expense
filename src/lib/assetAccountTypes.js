import { STORAGE_KEYS, safeGet, safeSet } from './storage'

/**
 * 资产账户类型字典。
 * 账户只保存稳定 id（如 'bank'），显示时通过字典 lookup。
 * 保留原有 id，确保历史账户兼容。
 */
export const DEFAULT_ACCOUNT_TYPES = [
  { id: 'payment', name: '支付账户', description: '支付宝、微信等' },
  { id: 'cash', name: '现金', description: '纸币、硬币' },
  { id: 'bank', name: '银行账户', description: '银行卡、储蓄账户等' },
  { id: 'credit', name: '信用账户', description: '信用卡、花呗等' },
  { id: 'investment', name: '投资账户', description: '股票、基金等' },
  { id: 'other', name: '其他', description: '公积金、数字钱包等' },
]

export const buildDefaultAccountTypes = () =>
  DEFAULT_ACCOUNT_TYPES.map((t, i) => ({
    id: t.id,
    name: t.name,
    description: t.description,
    archived: false,
    sortOrder: i,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  }))

export const seedDefaultAccountTypesIfNeeded = () => {
  if (safeGet(STORAGE_KEYS.ACCOUNT_TYPES, null) == null) {
    safeSet(STORAGE_KEYS.ACCOUNT_TYPES, { state: { types: buildDefaultAccountTypes() }, version: 1 })
  }
}

/** 活跃（未归档）类型 */
export const activeTypes = (types) =>
  (types || [])
    .filter((t) => !t.archived)
    .sort((a, b) => (Number(a.sortOrder) || 0) - (Number(b.sortOrder) || 0))

/** 全部类型按 sortOrder → id 排序 */
export const sortedTypes = (types) =>
  [...(types || [])].sort((a, b) => {
    const diff = (Number(a.sortOrder) || 0) - (Number(b.sortOrder) || 0)
    if (diff !== 0) return diff
    return String(a.archived ? 1 : 0) - String(b.archived ? 1 : 0) || String(a.id).localeCompare(b.id)
  })

export const typeById = (types, id) =>
  (types || []).find((t) => t.id === id) || null

export const typeLabel = (types, id) =>
  (types || []).find((t) => t.id === id)?.name || id || ''

export const validateAccountTypeEntry = (data, types, { ignoreId } = {}) => {
  const name = String(data.name || '').trim()
  if (!name) return { ok: false, message: '名称不能为空' }
  if (name.length > 10) return { ok: false, message: '名称最多 10 个字' }
  const dupe = (types || []).find((t) => t.id !== ignoreId && t.name === name)
  if (dupe) return { ok: false, message: `类型「${name}」已存在` }
  return { ok: true, message: '' }
}