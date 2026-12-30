import { useMemo } from 'react'
import useBudgetStore from '@/store/useBudgetStore'
import useSettingsStore from '@/store/useSettingsStore'
import { useCategoryTotals, useMonthlyStats } from '@/hooks/useMonthlyStats'
import dayjs from '@/lib/date'

export const useBudgetProgress = (ym) => {
  const budgets = useBudgetStore((s) => s.budgets)
  const { expense } = useMonthlyStats(ym)
  const categoryTotals = useCategoryTotals(ym, 'expense')
  const totalBudget = useSettingsStore((s) => s.totalBudget)

  return useMemo(() => {
    const totalAmount = budgets.find((b) => b.scope === 'total')?.amount ?? totalBudget ?? 0

    const days = dayjs(ym + '-01').daysInMonth()
    const today = dayjs()
    const dayOfMonth = dayjs(ym + '-01').isSame(today, 'month') ? today.date() : days
    const daysLeft = dayjs(ym + '-01').isSame(today, 'month')
      ? Math.max(0, days - dayOfMonth)
      : 0

    const totalRatio = totalAmount > 0 ? expense / totalAmount : 0
    const total = {
      scope: 'total',
      amount: totalAmount,
      spent: expense,
      ratio: totalRatio,
      remaining: totalAmount - expense,
      daysLeft,
      dailyAvg: dayOfMonth > 0 ? expense / dayOfMonth : 0,
      overBudget: totalAmount > 0 && expense > totalAmount,
    }

    const categoryBudgets = budgets
      .filter((b) => b.scope === 'category')
      .map((b) => {
        const found = categoryTotals.find((c) => c.categoryId === b.categoryId)
        const spent = found?.amount || 0
        return {
          ...b,
          spent,
          remaining: b.amount - spent,
          ratio: b.amount > 0 ? spent / b.amount : 0,
          overBudget: b.amount > 0 && spent > b.amount,
          category: found?.category,
        }
      })

    return { total, categoryBudgets, dayOfMonth, days }
  }, [budgets, totalBudget, expense, categoryTotals, ym])
}

export default useBudgetProgress
