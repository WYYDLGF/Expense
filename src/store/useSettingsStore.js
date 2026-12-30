import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'
import { STORAGE_KEYS } from '@/lib/storage'

const useSettingsStore = create(
  persist(
    (set) => ({
      theme: 'system',     // 'light' | 'dark' | 'system'
      currency: '¥',
      language: 'zh-CN',
      totalBudget: 0,       // 便捷字段，与 budgetStore 中的 'total' 同步

      setTheme: (theme) => set({ theme }),
      setTotalBudget: (amount) => set({ totalBudget: Number(amount) || 0 }),
      setCurrency: (currency) => set({ currency }),
    }),
    {
      name: STORAGE_KEYS.SETTINGS,
      storage: createJSONStorage(() => localStorage),
      version: 1,
    }
  )
)

export default useSettingsStore
