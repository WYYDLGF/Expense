import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'
import { STORAGE_KEYS } from '@/lib/storage'
import newId from '@/lib/id'
import { CURRENT_MONTH, MONTH } from '@/lib/date'

/**
 * 旧版本数据迁移：
 * - v1 的 date 字段（YYYY-MM-DD）→ v2 的 month 字段（YYYY-MM）
 */
const migrate = (persistedState, version) => {
  if (!persistedState) return persistedState
  if (version < 2 && Array.isArray(persistedState.transactions)) {
    persistedState.transactions = persistedState.transactions.map((t) => {
      if (t.month) return t
      const { date, ...rest } = t
      return { ...rest, month: MONTH(date) || CURRENT_MONTH() }
    })
  }
  return persistedState
}

const useTransactionStore = create(
  persist(
    (set, get) => ({
      transactions: [],

      addTransaction: (data) => {
        const now = Date.now()
        const tx = {
          id: newId(),
          type: data.type,
          amount: Number(data.amount),
          categoryId: data.categoryId,
          month: data.month,
          note: data.note?.trim() || '',
          date: data.date || undefined,
          accountId: data.accountId || undefined,
          fromAccountId: data.fromAccountId || undefined,
          toAccountId: data.toAccountId || undefined,
          currency: data.currency || 'CNY',
          sourceId: data.sourceId || undefined,
          relatedSourceId: data.relatedSourceId || undefined,
          createdAt: now,
          updatedAt: now,
        }
        set({ transactions: [tx, ...get().transactions] })
        return tx
      },

      addTransactions: (list) => {
        // 批量导入（Excel/JSON），生成新 id，避免与现有冲突
        const now = Date.now()
        const txs = list.map((data, idx) => ({
          id: newId(),
          type: data.type,
          amount: Number(data.amount),
          categoryId: data.categoryId,
          month: data.month,
          note: data.note?.trim() || '',
          date: data.date || undefined,
          accountId: data.accountId || undefined,
          fromAccountId: data.fromAccountId || undefined,
          toAccountId: data.toAccountId || undefined,
          currency: data.currency || 'CNY',
          sourceId: data.sourceId || undefined,
          relatedSourceId: data.relatedSourceId || undefined,
          createdAt: now + idx,
          updatedAt: now + idx,
        }))
        set({ transactions: [...txs, ...get().transactions] })
        return txs
      },

      updateTransaction: (id, patch) => {
        set({
          transactions: get().transactions.map((t) =>
            t.id === id
              ? { ...t, ...patch, amount: Number(patch.amount ?? t.amount), updatedAt: Date.now() }
              : t
          ),
        })
      },

      removeTransaction: (id) => {
        set({ transactions: get().transactions.filter((t) => t.id !== id) })
      },

      removeByCategory: (categoryId, fallbackCategoryId) => {
        set({
          transactions: get().transactions.map((t) =>
            t.categoryId === categoryId ? { ...t, categoryId: fallbackCategoryId } : t
          ),
        })
      },

      setAll: (list) => set({ transactions: list }),
      clear: () => set({ transactions: [] }),
    }),
    {
      name: STORAGE_KEYS.TRANSACTIONS,
      storage: createJSONStorage(() => localStorage),
      version: 2,
      migrate,
    }
  )
)

export default useTransactionStore
