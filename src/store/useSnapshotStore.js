import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'
import { STORAGE_KEYS } from '@/lib/storage'
import newId from '@/lib/id'

/**
 * 余额快照（Balance Snapshot）：
 * 用户在现实世界实际盘点的账户余额，作为余额计算的现实基准点。
 * 独立 storage key，保证备份/导出能被 parseArrayText 正确解析。
 */
const useSnapshotStore = create(
  persist(
    (set, get) => ({
      // { id, accountId, date: YYYY-MM-DD, balance, note, createdAt, updatedAt }
      snapshots: [],

      addSnapshot: (accountId, data) => {
        const now = Date.now()
        const snapshot = {
          id: newId(),
          accountId,
          date: data.date || '',
          balance: Number.isFinite(Number(data.balance)) ? Number(data.balance) : 0,
          note: String(data.note || '').trim(),
          createdAt: now,
          updatedAt: now,
        }
        set({ snapshots: [...get().snapshots, snapshot] })
        return snapshot
      },

      removeByAccount: (accountId) => {
        set({ snapshots: get().snapshots.filter((s) => s.accountId !== accountId) })
      },

      setAll: (list) => set({ snapshots: list || [] }),
      clear: () => set({ snapshots: [] }),
    }),
    {
      name: STORAGE_KEYS.SNAPSHOTS,
      storage: createJSONStorage(() => localStorage),
      version: 1,
      migrate: (persistedState) => persistedState,
    }
  )
)

export default useSnapshotStore