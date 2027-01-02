import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'
import { STORAGE_KEYS } from '@/lib/storage'
import newId from '@/lib/id'
import { buildDefaultCategories } from '@/constants/defaultCategories'

/**
 * 分类数据迁移：
 * - v2 → v3：为旧分类补上手动排序用的 order 字段
 */
const migrate = (persistedState, version) => {
  if (!persistedState) return persistedState
  if (version < 3 && Array.isArray(persistedState.categories)) {
    persistedState.categories = persistedState.categories.map((c, i) => ({
      ...c,
      order: typeof c.order === 'number' ? c.order : i,
    }))
  }
  if (version < 4 && Array.isArray(persistedState.categories)) {
    const hasTax = persistedState.categories.some((c) => c.type === 'expense' && (c.id === 'cat_tax' || c.name === '税务'))
    if (!hasTax) {
      const maxOrder = persistedState.categories.reduce(
        (m, c) => Math.max(m, typeof c.order === 'number' ? c.order : -1),
        -1
      )
      persistedState.categories = [
        ...persistedState.categories,
        {
          id: 'cat_tax',
          name: '税务',
          icon: 'Receipt',
          color: '#64748B',
          type: 'expense',
          isDefault: true,
          order: maxOrder + 1,
        },
      ]
    }
  }
  return persistedState
}

const useCategoryStore = create(
  persist(
    (set, get) => ({
      categories: buildDefaultCategories(),
      // 分类展示排序方式：manual(手动) / amount(按金额) / frequency(按使用频率)
      sortMode: 'manual',

      addCategory: ({ name, icon, color, type }) => {
        const maxOrder = get().categories.reduce(
          (m, c) => Math.max(m, typeof c.order === 'number' ? c.order : -1),
          -1
        )
        const cat = {
          id: newId(),
          name: name.trim(),
          icon: icon || 'CircleDot',
          color: color || '#64748B',
          type,
          isDefault: false,
          order: maxOrder + 1,
        }
        set({ categories: [...get().categories, cat] })
        return cat
      },

      updateCategory: (id, patch) => {
        set({
          categories: get().categories.map((c) =>
            c.id === id ? { ...c, ...patch } : c
          ),
        })
      },

      removeCategory: (id) => {
        set({ categories: get().categories.filter((c) => c.id !== id) })
      },

      // direction: -1 上移，1 下移；仅在手动排序模式下使用
      moveCategory: (id, direction) => {
        const categories = get().categories
        const cat = categories.find((c) => c.id === id)
        if (!cat) return
        const sameType = categories
          .filter((c) => c.type === cat.type)
          .sort((a, b) => (a.order ?? Number.MAX_SAFE_INTEGER) - (b.order ?? Number.MAX_SAFE_INTEGER))
        const idx = sameType.findIndex((c) => c.id === id)
        const target = idx + direction
        if (idx < 0 || target < 0 || target >= sameType.length) return
        const reordered = [...sameType]
        ;[reordered[idx], reordered[target]] = [reordered[target], reordered[idx]]
        const orderById = new Map(reordered.map((c, i) => [c.id, i]))
        set({
          categories: categories.map((c) =>
            orderById.has(c.id) ? { ...c, order: orderById.get(c.id) } : c
          ),
        })
      },

      setSortMode: (mode) => set({ sortMode: mode }),
      setAll: (list) =>
        set({
          categories: list.map((c, i) => ({
            ...c,
            order: typeof c.order === 'number' ? c.order : i,
          })),
        }),
      resetDefaults: () => set({ categories: buildDefaultCategories() }),
    }),
    {
      name: STORAGE_KEYS.CATEGORIES,
      storage: createJSONStorage(() => localStorage),
      version: 4,
      migrate,
    }
  )
)

export default useCategoryStore