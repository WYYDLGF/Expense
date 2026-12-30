import { useMemo } from 'react'
import useCategoryStore from '@/store/useCategoryStore'
import useTransactionStore from '@/store/useTransactionStore'

/**
 * 获取某类型（expense/income）的分类，并按当前排序方式排列：
 * - manual    手动排序（order 字段）
 * - amount    按该分类累计金额降序
 * - frequency 按使用次数降序
 * 非手动模式下，金额/频率相同仍以手动 order 为序，切回手动即恢复原顺序。
 */
export const useSortedCategories = (type) => {
  const categories = useCategoryStore((s) => s.categories)
  const sortMode = useCategoryStore((s) => s.sortMode)
  const transactions = useTransactionStore((s) => s.transactions)

  return useMemo(() => {
    const list = categories.filter((c) => c.type === type)

    const amountMap = new Map()
    const freqMap = new Map()
    transactions.forEach((t) => {
      if (t.type !== type) return
      amountMap.set(t.categoryId, (amountMap.get(t.categoryId) || 0) + t.amount)
      freqMap.set(t.categoryId, (freqMap.get(t.categoryId) || 0) + 1)
    })

    const byOrder = (a, b) => (a.order ?? 0) - (b.order ?? 0)

    if (sortMode === 'amount') {
      return [...list].sort((a, b) => {
        const d = (amountMap.get(b.id) || 0) - (amountMap.get(a.id) || 0)
        return d !== 0 ? d : byOrder(a, b)
      })
    }
    if (sortMode === 'frequency') {
      return [...list].sort((a, b) => {
        const d = (freqMap.get(b.id) || 0) - (freqMap.get(a.id) || 0)
        return d !== 0 ? d : byOrder(a, b)
      })
    }
    return [...list].sort(byOrder)
  }, [categories, transactions, sortMode, type])
}

export default useSortedCategories