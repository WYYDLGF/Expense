import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'
import { STORAGE_KEYS } from '@/lib/storage'
import newId from '@/lib/id'

const INITIAL_2027_BUDGET = {
  total: 390000,
  categories: {
    housing: 140000,
    travel: 85000,
    food: 38000,
    transport: 20000,
    gifts: 22000,
    clothes: 15000,
    home: 20000,
    learning: 12000,
    health: 8000,
    other: 5000,
    flexible: 25000,
  },
}

const useBudgetStore = create(
  persist(
    (set, get) => ({
      budgets: [], // legacy
      annualBudgets: {}, // { [year]: { total, categories: { [budgetKey]: amount } } }

      setAnnualBudget: (year, data) => {
        const current = get().annualBudgets[year] || {}
        const categories = data.categories || current.categories || {}
        const total = Object.values(categories).reduce((sum, value) => sum + (Number(value) || 0), 0)
        set({ annualBudgets: { ...get().annualBudgets, [year]: { ...current, ...data, categories, total } } })
      },
      setAnnualTotal: (year, total) => {
        const current = get().annualBudgets[year] || { categories: {} }
        const categories = { ...(current.categories || {}) }
        const fixed = Object.entries(categories).filter(([key]) => key !== 'flexible').reduce((sum, [, value]) => sum + (Number(value) || 0), 0)
        categories.flexible = Math.max(0, (Number(total) || 0) - fixed)
        const actualTotal = Object.values(categories).reduce((sum, value) => sum + (Number(value) || 0), 0)
        set({ annualBudgets: { ...get().annualBudgets, [year]: { ...current, total: actualTotal, categories } } })
      },
      setAnnualCategory: (year, key, amount) => {
        const current = get().annualBudgets[year] || { total: 0, categories: {} }
        const previousAmount = Number(current.categories?.[key]) || 0
        const nextAmount = Math.max(0, Number(amount) || 0)
        const categories = { ...current.categories, [key]: nextAmount }
        // 所有年份总预算均等于分类预算合计（弹性预算作为独立分类计入）。
        const total = Object.values(categories).reduce((sum, value) => sum + (Number(value) || 0), 0)
        set({ annualBudgets: { ...get().annualBudgets, [year]: { ...current, total, categories } } })
      },

      setTotalBudget: (amount) => {
        const cur = get().budgets.find((b) => b.scope === 'total')
        if (cur) {
          set({
            budgets: get().budgets.map((b) =>
              b.scope === 'total' ? { ...b, amount: Number(amount) } : b
            ),
          })
        } else {
          set({
            budgets: [
              ...get().budgets,
              { id: newId(), scope: 'total', amount: Number(amount) },
            ],
          })
        }
      },

      setCategoryBudget: (categoryId, amount) => {
        const list = get().budgets.filter((b) => !(b.scope === 'category' && b.categoryId === categoryId))
        if (Number(amount) > 0) {
          list.push({ id: newId(), scope: 'category', categoryId, amount: Number(amount) })
        }
        set({ budgets: list })
      },

      removeCategoryBudget: (categoryId) => {
        set({
          budgets: get().budgets.filter(
            (b) => !(b.scope === 'category' && b.categoryId === categoryId)
          ),
        })
      },

      clear: () => set({ budgets: [] }),
      setBackupData: (data) => set({ budgets: data?.budgets || [], annualBudgets: data?.annualBudgets || {} }),
    }),
    {
      name: STORAGE_KEYS.BUDGETS,
      storage: createJSONStorage(() => localStorage),
      version: 4,
      migrate: (state) => {
        const annualBudgets = Object.fromEntries(Object.entries(state?.annualBudgets || {}).map(([year, budget]) => {
          const categories = { ...(budget?.categories || {}) }
          const assigned = Object.values(categories).reduce((sum, value) => sum + (Number(value) || 0), 0)
          categories.flexible = Math.max(0, (Number(budget?.total) || 0) - assigned)
          return [year, { ...budget, categories, total: Object.values(categories).reduce((sum, value) => sum + (Number(value) || 0), 0) }]
        }))
        annualBudgets[2027] = INITIAL_2027_BUDGET
        return { ...(state || {}), budgets: state?.budgets || [], annualBudgets }
      },
    }
  )
)

export default useBudgetStore
