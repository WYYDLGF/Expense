import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'
import { STORAGE_KEYS } from '@/lib/storage'
import newId from '@/lib/id'
import { buildDefaultPools } from '@/lib/pools'

/** 目标合计（用于同步旧 targetAmount 字段） */
const totalTarget = (targets) =>
  Math.round(Object.values(targets || {}).reduce((s, n) => s + (Number(n) || 0), 0) * 100) / 100

/** 把输入（对象 map 或 [{ currency, amount }] 数组）规整为 { [currencyCode]: amount }，空或无效返回 null */
const normalizeTargets = (data) => {
  const map = {}
  const src = data?.targets
  if (src && typeof src === 'object') {
    const entries = Array.isArray(src) ? src.map((t) => [String(t?.currency || 'CNY'), t?.amount]) : Object.entries(src)
    for (const [code, raw] of entries) {
      const n = Number(raw)
      if (Number.isFinite(n) && n > 0) map[String(code).toUpperCase()] = Math.round(n * 100) / 100
    }
  }
  return Object.keys(map).length > 0 ? map : null
}

/**
 * 资产池（Asset Pool）：“这笔家庭财富是为了什么目的而存在”。
 * targetAmount = 单一人民币目标；历史 saving targets（分币种）仍可读取。
 */
const usePoolStore = create(
  persist(
    (set, get) => ({
      // { id, name, description, currency, targetAmount, targets, ownerMode, archived, sortOrder, createdAt, updatedAt }
      pools: buildDefaultPools(),

      addPool: (data) => {
        const now = Date.now()
        const targets = normalizeTargets(data)
        const pool = {
          id: newId(),
          name: String(data.name || '').trim(),
          description: String(data.description || '').trim(),
          currency: data.currency || 'CNY',
          targetAmount: targets
            ? totalTarget(targets)
            : Number.isFinite(Number(data.targetAmount))
            ? Number(data.targetAmount)
            : 0,
          ownerMode: data.ownerMode || 'family',
          archived: false,
          sortOrder: Number(data.sortOrder) || get().pools.length,
          createdAt: now,
          updatedAt: now,
        }
        if (targets) pool.targets = targets
        set({ pools: [...get().pools, pool] })
        return pool
      },

      updatePool: (id, patch) => {
        const now = Date.now()
        set({
          pools: get().pools.map((p) => {
            if (p.id !== id) return p
            const hasTargets = patch.targets !== undefined
            let targetAmount = p.targetAmount
            let targets = p.targets
            if (hasTargets) {
              const normalized = normalizeTargets({ targets: patch.targets })
              targetAmount = normalized ? totalTarget(normalized) : 0
              targets = normalized || undefined
            } else {
              targetAmount =
                patch.targetAmount !== undefined && Number.isFinite(Number(patch.targetAmount))
                  ? Number(patch.targetAmount)
                  : p.targetAmount
            }
            return {
              ...p,
              ...patch,
              name: patch.name !== undefined ? String(patch.name).trim() : p.name,
              description:
                patch.description !== undefined ? String(patch.description).trim() : p.description,
              targetAmount,
              targets,
              ownerMode: patch.ownerMode !== undefined ? patch.ownerMode : p.ownerMode,
              currency: patch.currency !== undefined ? patch.currency : p.currency,
              sortOrder: patch.sortOrder !== undefined ? Number(patch.sortOrder) : p.sortOrder,
              updatedAt: now,
            }
          }),
        })
      },

      archivePool: (id) => {
        const now = Date.now()
        set({
          pools: get().pools.map((p) =>
            p.id === id ? { ...p, archived: !p.archived, updatedAt: now } : p
          ),
        })
      },

      removePool: (id) => {
        set({ pools: get().pools.filter((p) => p.id !== id) })
      },

      setAll: (list) => set({ pools: list || [] }),
      clear: () => set({ pools: [] }),
    }),
    {
      name: STORAGE_KEYS.POOLS,
      storage: createJSONStorage(() => localStorage),
      version: 1,
      migrate: (persistedState) => persistedState,
    }
  )
)

export default usePoolStore