import { useMemo } from 'react'
import useTransactionStore from '@/store/useTransactionStore'
import useCategoryStore from '@/store/useCategoryStore'
import useCurrencyStore from '@/store/useCurrencyStore'
import { currencyRateToCny } from '@/lib/currencies'
import { MONTH, CURRENT_MONTH, YEAR, fillYearMonths } from '@/lib/date'

/**
 * 通用筛选：month (YYYY-MM) / type / categoryId / keyword
 */
export const useTransactions = (filter = {}) => {
  const transactions = useTransactionStore((s) => s.transactions)
  const categories = useCategoryStore((s) => s.categories)

  return useMemo(() => {
    const { month, type, categoryId, keyword } = filter
    return transactions.filter((t) => {
      const tMonth = MONTH(t.month || t.date)
      if (type && t.type !== type) return false
      if (categoryId && t.categoryId !== categoryId) return false
      if (month && tMonth !== month) return false
      if (keyword) {
        const k = keyword.toLowerCase()
        const cat = categories.find((c) => c.id === t.categoryId)
        const hay = `${t.note || ''} ${cat?.name || ''} ${tMonth}`.toLowerCase()
        if (!hay.includes(k)) return false
      }
      return true
    })
  }, [transactions, categories, filter])
}

/**
 * 当月统计：income / expense / balance
 */
export const useMonthlyStats = (ym = CURRENT_MONTH()) => {
  const transactions = useTransactionStore((s) => s.transactions)
  const categories = useCategoryStore((s) => s.categories)
  const currencies = useCurrencyStore((s) => s.currencies)

  return useMemo(() => {
    const monthTx = transactions.filter((t) => MONTH(t.month || t.date) === ym)
    const fx = (t) => currencyRateToCny(currencies, t.currency || 'CNY') || 0
    const byCurrency = (type) => monthTx.filter(t=>t.type===type).reduce((o,t)=>{const c=t.currency||'CNY';o[c]=(o[c]||0)+Number(t.amount||0);return o},{})
    const incomeByCurrency=byCurrency('income'), expenseByCurrency=byCurrency('expense')
    const income = monthTx.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount * fx(t), 0)
    const expense = monthTx.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount * fx(t), 0)
    return {
      income,
      expense,
      balance: income - expense,
      count: monthTx.length,
      monthTx,
      categories,
      incomeByCurrency, expenseByCurrency,
    }
  }, [transactions, categories, currencies, ym])
}

/**
 * 当月各类别汇总
 */
export const useCategoryTotals = (ym = CURRENT_MONTH(), type = 'expense') => {
  const { monthTx, categories } = useMonthlyStats(ym)
  return useMemo(() => {
    const map = new Map()
    monthTx
      .filter((t) => t.type === type)
      .forEach((t) => map.set(t.categoryId, (map.get(t.categoryId) || 0) + t.amount * (currencyRateToCny(useCurrencyStore.getState().currencies,t.currency||'CNY')||0)))
    return Array.from(map.entries())
      .map(([categoryId, amount]) => ({
        categoryId,
        amount,
        category: categories.find((c) => c.id === categoryId),
      }))
      .filter((x) => x.category)
      .sort((a, b) => b.amount - a.amount)
  }, [monthTx, categories, type])
}

/**
 * 年度统计：12 个月、年度总收入/支出/结余、储蓄率
 */
export const useYearlyStats = (year) => {
  const transactions = useTransactionStore((s) => s.transactions)
  const categories = useCategoryStore((s) => s.categories)
  const currencies = useCurrencyStore((s) => s.currencies)

  return useMemo(() => {
    const base = fillYearMonths(year)
    const baseMap = new Map(base.map((m) => [m.ym, m]))

    let totalIncome = 0
    let totalExpense = 0
    const incomeByCurrency={}, expenseByCurrency={}
    transactions.forEach((t) => {
      const m = MONTH(t.month || t.date)
      if (!m.startsWith(String(year))) return
      const slot = baseMap.get(m)
      if (!slot) return
      const amount = Number(t.amount||0) * (currencyRateToCny(currencies,t.currency||'CNY')||0)
      const code=t.currency||'CNY'
      if (t.type === 'income') {
        slot.income += amount
        totalIncome += amount
        incomeByCurrency[code]=(incomeByCurrency[code]||0)+t.amount
      } else if (t.type === 'expense') {
        slot.expense += amount
        totalExpense += amount
        expenseByCurrency[code]=(expenseByCurrency[code]||0)+t.amount
      }
    })
    base.forEach((m) => {
      m.income = Number(m.income.toFixed(2))
      m.expense = Number(m.expense.toFixed(2))
      m.balance = Number((m.income - m.expense).toFixed(2))
    })
    const totalBalance = totalIncome - totalExpense
    const savingsRate = totalIncome > 0 ? (totalBalance / totalIncome) * 100 : 0

    // 年度分类汇总
    const catMap = new Map()
    transactions
      .filter((t) => MONTH(t.month || t.date).startsWith(String(year)))
      .forEach((t) => {
        if (!catMap.has(t.categoryId)) catMap.set(t.categoryId, 0)
        catMap.set(t.categoryId, catMap.get(t.categoryId) + t.amount * (currencyRateToCny(currencies,t.currency||'CNY')||0))
      })
    const categoryTotals = (type) =>
      Array.from(catMap.entries())
        .map(([categoryId, amount]) => ({
          categoryId,
          amount,
          category: categories.find((c) => c.id === categoryId),
        }))
        .filter((x) => x.category && x.category.type === type)
        .sort((a, b) => b.amount - a.amount)

    return {
      year,
      monthly: base,
      totalIncome,
      totalExpense,
      totalBalance,
      savingsRate,
      expenseCategories: categoryTotals('expense'),
      incomeCategories: categoryTotals('income'),
      incomeByCurrency, expenseByCurrency,
    }
  }, [transactions, categories, currencies, year])
}

/**
 * 全部时间统计
 */
export const useAllTimeStats = () => {
  const transactions = useTransactionStore((s) => s.transactions)
  const categories = useCategoryStore((s) => s.categories)
  const currencies = useCurrencyStore((s) => s.currencies)

  return useMemo(() => {
    const byYear = new Map()
    const catMap = new Map()
    let totalIncome = 0
    let totalExpense = 0
    const incomeByCurrency={}, expenseByCurrency={}

    transactions.forEach((t) => {
      const ym = MONTH(t.month || t.date)
      const y = YEAR(ym)
      if (!y) return
      if (!byYear.has(y)) byYear.set(y, { year: y, ym, income: 0, expense: 0, balance: 0 })
      const slot = byYear.get(y)
      const amount=Number(t.amount||0)*(currencyRateToCny(currencies,t.currency||'CNY')||0)
      const code=t.currency||'CNY'
      if (t.type === 'income') {
        slot.income += amount
        totalIncome += amount
        incomeByCurrency[code]=(incomeByCurrency[code]||0)+t.amount
      } else if (t.type === 'expense') {
        slot.expense += amount
        totalExpense += amount
        expenseByCurrency[code]=(expenseByCurrency[code]||0)+t.amount
      }
      if (!catMap.has(t.categoryId)) catMap.set(t.categoryId, 0)
      catMap.set(t.categoryId, catMap.get(t.categoryId) + amount)
    })

    const yearly = Array.from(byYear.values())
      .sort((a, b) => a.year.localeCompare(b.year))
      .map((y) => ({
        ...y,
        income: Number(y.income.toFixed(2)),
        expense: Number(y.expense.toFixed(2)),
        balance: Number((y.income - y.expense).toFixed(2)),
        label: `${y.year}年`,
      }))

    const categoryTotals = (type) =>
      Array.from(catMap.entries())
        .map(([categoryId, amount]) => ({
          categoryId,
          amount,
          category: categories.find((c) => c.id === categoryId),
        }))
        .filter((x) => x.category && x.category.type === type)
        .sort((a, b) => b.amount - a.amount)

    return {
      yearly,
      totalIncome,
      totalExpense,
      totalBalance: totalIncome - totalExpense,
      expenseCategories: categoryTotals('expense'),
      incomeCategories: categoryTotals('income'),
      incomeByCurrency, expenseByCurrency,
    }
  }, [transactions, categories, currencies])
}

/**
 * 历史月份集合（来自实际数据 + 当月）
 */
export const useAvailableMonths = () => {
  const transactions = useTransactionStore((s) => s.transactions)
  return useMemo(() => {
    const set = new Set(transactions.map((t) => MONTH(t.month || t.date)).filter(Boolean))
    set.add(CURRENT_MONTH())
    return Array.from(set).sort((a, b) => b.localeCompare(a))
  }, [transactions])
}
