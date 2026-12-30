import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'

const usePrivacyStore = create(
  persist(
    (set) => ({
      hidden: false,
      toggle: () => set((s) => ({ hidden: !s.hidden })),
      setHidden: (hidden) => set({ hidden: Boolean(hidden) }),
    }),
    {
      name: 'expense-app:privacy',
      storage: createJSONStorage(() => localStorage),
    }
  )
)

export const maskAmount = (text, hidden) => (hidden ? '••••••' : text)

export default usePrivacyStore
