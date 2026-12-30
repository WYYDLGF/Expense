import dayjs from 'dayjs'
import 'dayjs/locale/zh-cn'

dayjs.locale('zh-cn')

/** 当天 YYYY-MM-DD（保留供模板等少数场景使用） */
export const TODAY = () => dayjs().format('YYYY-MM-DD')

/** 当月 YYYY-MM */
export const CURRENT_MONTH = () => dayjs().format('YYYY-MM')

/** 取任意值的 YYYY-MM（兼容 YYYY-MM-DD） */
export const MONTH = (input) => {
  if (!input) return ''
  const s = String(input)
  return /^\d{4}-\d{2}$/.test(s) ? s : dayjs(s).format('YYYY-MM')
}

/** 友好月份标签：2026 年 6 月 */
export const MONTH_LABEL = (ym) => {
  if (!ym) return ''
  return dayjs(ym + '-01').format('YYYY 年 M 月')
}

/** 月份简写：6月 */
export const MONTH_SHORT = (ym) => dayjs(ym + '-01').format('M月')

/** 取年份 */
export const YEAR = (ym) => String(ym || '').slice(0, 4)

/** 月份所有 12 个月标签 */
export const MONTH_NAMES = Array.from({ length: 12 }, (_, i) => `${i + 1}月`)

/** 月份加减 */
export const addMonth = (ym, n) => dayjs(ym + '-01').add(n, 'month').format('YYYY-MM')
export const prevMonth = (ym) => addMonth(ym, -1)
export const nextMonth = (ym) => addMonth(ym, 1)

/** 当月天数 */
export const daysInMonth = (ym) => dayjs(ym + '-01').daysInMonth()

/** 最近 n 个月（含当月），倒序 */
export const lastNMonths = (n) => {
  const arr = []
  for (let i = n - 1; i >= 0; i--) {
    arr.push(dayjs().subtract(i, 'month').format('YYYY-MM'))
  }
  return arr
}

/** 数据中所有出现过的月份（去重，倒序） */
export const monthSetFromData = (transactions) => {
  const set = new Set(transactions.map((t) => MONTH(t.month || t.date)).filter(Boolean))
  set.add(CURRENT_MONTH())
  return Array.from(set).sort((a, b) => b.localeCompare(a))
}

/** 数据中所有出现过的年份（去重，倒序） */
export const yearSetFromData = (transactions) => {
  const set = new Set(transactions.map((t) => YEAR(MONTH(t.month || t.date))).filter(Boolean))
  const cur = String(dayjs().year())
  set.add(cur)
  return Array.from(set).sort((a, b) => b.localeCompare(a))
}

/** 兼容旧字段：date: YYYY-MM-DD → month: YYYY-MM */
export const toMonth = (input) => MONTH(input)

/** 格式化日期（备用） */
export const formatDate = (date, fmt = 'YYYY-MM-DD') => dayjs(date).format(fmt)
export const formatDateTime = (date) => dayjs(date).format('YYYY-MM-DD HH:mm')

/** 年内每月一条占位（确保 12 个月都有数据） */
export const fillYearMonths = (year) => {
  return Array.from({ length: 12 }, (_, i) => ({
    ym: `${year}-${String(i + 1).padStart(2, '0')}`,
    label: `${i + 1}月`,
    income: 0,
    expense: 0,
    balance: 0,
  }))
}

export default dayjs
