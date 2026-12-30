import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'
import { STORAGE_KEYS } from '@/lib/storage'
import newId from '@/lib/id'

const useAssetStore = create(
  persist(
    (set, get) => ({
      // { id, name, type, currency, ownerId, balance, note, archived, createdAt, updatedAt }
      assets: [],

      addAsset: (data) => {
        const now = Date.now()
        const asset = {
          id: newId(),
          name: String(data.name || '').trim(),
          type: data.type || 'other',
          currency: data.currency || 'CNY',
          ownerId: data.ownerId || null,
          balance: Number.isFinite(Number(data.balance)) ? Number(data.balance) : 0,
          note: String(data.note || '').trim(),
          riskLevel: data.riskLevel || null,
          archived: false,
          createdAt: now,
          updatedAt: now,
        }
        set({ assets: [...get().assets, asset] })
        return asset
      },

      updateAsset: (id, patch) => {
        const now = Date.now()
        set({
          assets: get().assets.map((a) => {
            if (a.id !== id) return a
            const balanceChanged =
              patch.balance !== undefined &&
              Number.isFinite(Number(patch.balance)) &&
              Number(patch.balance) !== Number(a.balance)
            const meta = {
              ...(a.meta || {}),
              ...(patch.meta || {}),
              // 手动改动余额 = 该时点之前的资产变动已包含在余额内，不再重复累加
              ...(balanceChanged ? { balanceSyncedAt: now } : {}),
            }
            return {
              ...a,
              ...patch,
              name: patch.name !== undefined ? String(patch.name).trim() : a.name,
              type: patch.type !== undefined ? patch.type : a.type,
              currency: patch.currency !== undefined ? patch.currency : a.currency,
              ownerId: patch.ownerId !== undefined ? patch.ownerId : a.ownerId,
              note: patch.note !== undefined ? String(patch.note).trim() : a.note,
              balance:
                patch.balance !== undefined && Number.isFinite(Number(patch.balance))
                  ? Number(patch.balance)
                  : a.balance,
              meta,
              updatedAt: now,
            }
          }),
        })
      },

      adjustBalance: (id, balance) => {
        const value = Number.isFinite(Number(balance)) ? Number(balance) : null
        if (value === null) return
        const now = Date.now()
        set({
          assets: get().assets.map((a) =>
            a.id === id
              ? {
                  ...a,
                  balance: value,
                  meta: { ...(a.meta || {}), balanceSyncedAt: now },
                  updatedAt: now,
                }
              : a
          ),
        })
      },

      archiveAsset: (id) => {
        const now = Date.now()
        set({
          assets: get().assets.map((a) =>
            a.id === id ? { ...a, archived: !a.archived, updatedAt: now } : a
          ),
        })
      },

      removeAsset: (id) => {
        set({ assets: get().assets.filter((a) => a.id !== id) })
      },

      setAll: (list) => set({ assets: list || [] }),
      clear: () => set({ assets: [] }),
    }),
    {
      name: STORAGE_KEYS.ASSETS,
      storage: createJSONStorage(() => localStorage),
      version: 2,
      // 升级时为所有账户打上「余额已同步」时间戳：
      // 迁移前已有的资产变动视为早已包含在手动余额中，不重复累加，避免余额跳变。
      migrate: (persistedState) => {
        const now = Date.now()
        const assets = (persistedState?.assets || []).map((a) => ({
          ...a,
          meta: { ...(a?.meta || {}), balanceSyncedAt: a?.meta?.balanceSyncedAt || now },
        }))
        return { ...(persistedState || {}), assets }
      },
    }
  )
)

export default useAssetStore