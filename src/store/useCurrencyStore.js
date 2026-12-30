import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'
import { STORAGE_KEYS } from '@/lib/storage'
import newId from '@/lib/id'
import { buildDefaultCurrencies } from '@/lib/currencies'

/**
 * 币种字典（Currency Dictionary）：
 * 原来硬编码在 assets.js 的 CURRENCIES 改为用户可维护。
 * 只支持归档/恢复，不物理删除，避免历史数据失效。
 */
const useCurrencyStore = create(
  persist(
    (set, get) => ({
      // { id, code, name, symbol, decimals, rateToCny, archived, sortOrder, createdAt, updatedAt }
      currencies: buildDefaultCurrencies(),

      addCurrency: (data) => {
        const now = Date.now()
        const code = String(data.code || '').trim().toUpperCase()
        const entry = {
          id: newId(),
          code,
          name: String(data.name || '').trim(),
          symbol: data.symbol ? String(data.symbol).trim() : '',
          decimals: Number.isFinite(Number(data.decimals)) ? Number(data.decimals) : 2,
          rateToCny: code === 'CNY' ? 1 : Number.isFinite(Number(data.rateToCny)) && Number(data.rateToCny) > 0 ? Number(data.rateToCny) : 0,
          archived: false,
          sortOrder: Number(data.sortOrder) || get().currencies.length,
          createdAt: now,
          updatedAt: now,
        }
        set({ currencies: [...get().currencies, entry] })
        return entry
      },

      updateCurrency: (id, patch) => {
        const now = Date.now()
        set({
          currencies: get().currencies.map((c) =>
            c.id === id
              ? {
                  ...c,
                  name: patch.name !== undefined ? String(patch.name).trim() : c.name,
                  symbol: patch.symbol !== undefined ? String(patch.symbol).trim() : c.symbol,
                  decimals:
                    patch.decimals !== undefined && Number.isFinite(Number(patch.decimals))
                      ? Number(patch.decimals)
                      : c.decimals,
                  rateToCny:
                    patch.rateToCny !== undefined
                      ? String(c.code).toUpperCase() === 'CNY'
                        ? 1
                        : Number.isFinite(Number(patch.rateToCny)) && Number(patch.rateToCny) > 0
                        ? Number(patch.rateToCny)
                        : 0
                      : c.rateToCny,
                  sortOrder: patch.sortOrder !== undefined ? Number(patch.sortOrder) : c.sortOrder,
                  updatedAt: now,
                }
              : c
          ),
        })
      },

      archiveCurrency: (id) => {
        set({
          currencies: get().currencies.map((c) =>
            c.id === id ? { ...c, archived: true, updatedAt: Date.now() } : c
          ),
        })
      },

      restoreCurrency: (id) => {
        set({
          currencies: get().currencies.map((c) =>
            c.id === id ? { ...c, archived: false, updatedAt: Date.now() } : c
          ),
        })
      },

      /** 按给定 id 数组重新设置 sortOrder */
      reorderCurrencies: (ids) => {
        const now = Date.now()
        const map = new Map(get().currencies.map((c) => [c.id, c]))
        set({
          currencies: ids.map((id, i) => ({ ...map.get(id), sortOrder: i, updatedAt: now })).filter(Boolean),
        })
      },

      getCurrencyByCode: (code) =>
        (get().currencies || []).find(
          (c) => String(c.code).toUpperCase() === String(code).toUpperCase()
        ) || null,

      getCurrencyById: (id) =>
        (get().currencies || []).find((c) => c.id === id) || null,

      setAll: (list) => set({ currencies: list || [] }),
      clear: () => set({ currencies: [] }),
    }),
    {
      name: STORAGE_KEYS.CURRENCIES,
      storage: createJSONStorage(() => localStorage),
      version: 1,
      migrate: (persistedState) => persistedState,
    }
  )
)

export default useCurrencyStore