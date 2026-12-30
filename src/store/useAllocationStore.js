import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'
import { STORAGE_KEYS } from '@/lib/storage'

/**
 * 资金分配（Asset Allocation）：
 * “某个资产账户中的多少钱，被划分到某一个资产池”。
 * 一个账户可以有 0..N 条分配，分属多个池；一个池也可以由多个账户共同组成。
 */
const useAllocationStore = create(
  persist(
    (set, get) => ({
      // { id, accountId, poolId, amount, currency, note, createdAt, updatedAt }
      allocations: [],

      /**
       * 重新设置某账户的完整资金分配。
       * entries: [{ poolId, amount, note }]；金额为 0/空的条目被丢弃。
       * 使用确定性的 id（accountId-poolId），同一账户+池始终保持唯一一条。
       */
      replaceForAccount: (accountId, entries, currency) => {
        const now = Date.now()
        const kept = (entries || [])
          .map((e) => ({
            poolId: e.poolId,
            amount: Number.isFinite(Number(e.amount)) ? Number(e.amount) : 0,
            note: String(e.note || '').trim(),
          }))
          .filter((e) => e.poolId && e.amount > 0)
        const others = get().allocations.filter((al) => al.accountId !== accountId)
        const fresh = kept.map((e, idx) => ({
          id: `${accountId}-${e.poolId}`,
          accountId,
          poolId: e.poolId,
          amount: e.amount,
          currency: currency || 'CNY',
          note: e.note,
          createdAt: now + idx,
          updatedAt: now + idx,
        }))
        set({ allocations: [...others, ...fresh] })
      },

      /**
       * 调整某账户某池的分配金额（delta 可正可负，资产变动联动使用）。
       * 目标金额 <= 0 时删除该条分配。返回 { ok, message? }。
       */
      adjustForAccount: (accountId, poolId, delta, currency = 'CNY') => {
        console.log('[AllocationStore] adjustForAccount called:', { accountId, poolId, delta, currency })
        const list = get().allocations
        const existing = list.find((al) => al.accountId === accountId && al.poolId === poolId)
        const target = Math.round(((existing?.amount || 0) + (Number(delta) || 0)) * 100) / 100
        if (target < -0.005) {
          return { ok: false, message: '该资产池已分配金额不足，无法完成此调整' }
        }
        const now = Date.now()
        if (target <= 0.005) {
          set({ allocations: list.filter((al) => !(al.accountId === accountId && al.poolId === poolId)) })
        } else if (existing) {
          set({
            allocations: list.map((al) =>
              al.accountId === accountId && al.poolId === poolId
                ? { ...al, amount: target, updatedAt: now }
                : al
            ),
          })
        } else {
          set({
            allocations: [
              ...list,
              {
                id: `${accountId}-${poolId}`,
                accountId,
                poolId,
                amount: target,
                currency: currency || 'CNY',
                note: '',
                createdAt: now,
                updatedAt: now,
              },
            ],
          })
        }
        console.log('[AllocationStore] adjustForAccount result:', { target, newList: get().allocations.filter(a => a.accountId === accountId) })
        return { ok: true }
      },

      removeByAccount: (accountId) => {
        set({ allocations: get().allocations.filter((al) => al.accountId !== accountId) })
      },

      removeByPool: (poolId) => {
        set({ allocations: get().allocations.filter((al) => al.poolId !== poolId) })
      },

      setAll: (list) => set({ allocations: list || [] }),
      clear: () => set({ allocations: [] }),
    }),
    {
      name: STORAGE_KEYS.ALLOCATIONS,
      storage: createJSONStorage(() => localStorage),
      version: 1,
      migrate: (persistedState) => persistedState,
    }
  )
)

export default useAllocationStore