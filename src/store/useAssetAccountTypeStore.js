import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'
import { STORAGE_KEYS } from '@/lib/storage'
import newId from '@/lib/id'
import { buildDefaultAccountTypes } from '@/lib/assetAccountTypes'

/**
 * 资产账户类型字典（Asset Account Type Dictionary）：
 * 由硬编码改为用户可新增/编辑/归档。只允许 archive-first，不物理删除。
 * 保留原有 id（如 'bank'），确保已有资产账户数据兼容。
 */
const useAssetAccountTypeStore = create(
  persist(
    (set, get) => ({
      // { id, name, description, archived, sortOrder, createdAt, updatedAt }
      types: buildDefaultAccountTypes(),

      addType: (data) => {
        const now = Date.now()
        const entry = {
          id: newId(),
          name: String(data.name || '').trim(),
          description: String(data.description || '').trim(),
          archived: false,
          sortOrder: Number(data.sortOrder) || get().types.length,
          createdAt: now,
          updatedAt: now,
        }
        set({ types: [...get().types, entry] })
        return entry
      },

      updateType: (id, patch) => {
        const now = Date.now()
        set({
          types: get().types.map((t) =>
            t.id === id
              ? {
                  ...t,
                  name: patch.name !== undefined ? String(patch.name).trim() : t.name,
                  description:
                    patch.description !== undefined ? String(patch.description).trim() : t.description,
                  sortOrder: patch.sortOrder !== undefined ? Number(patch.sortOrder) : t.sortOrder,
                  updatedAt: now,
                }
              : t
          ),
        })
      },

      archiveType: (id) => {
        set({
          types: get().types.map((t) =>
            t.id === id ? { ...t, archived: true, updatedAt: Date.now() } : t
          ),
        })
      },

      restoreType: (id) => {
        set({
          types: get().types.map((t) =>
            t.id === id ? { ...t, archived: false, updatedAt: Date.now() } : t
          ),
        })
      },

      reorderTypes: (ids) => {
        const now = Date.now()
        const map = new Map(get().types.map((t) => [t.id, t]))
        set({
          types: ids.map((id, i) => ({ ...map.get(id), sortOrder: i, updatedAt: now })).filter(Boolean),
        })
      },

      getTypeById: (id) => (get().types || []).find((t) => t.id === id) || null,

      setAll: (list) => set({ types: list || [] }),
      clear: () => set({ types: [] }),
    }),
    {
      name: STORAGE_KEYS.ACCOUNT_TYPES,
      storage: createJSONStorage(() => localStorage),
      version: 1,
      migrate: (persistedState) => persistedState,
    }
  )
)

export default useAssetAccountTypeStore