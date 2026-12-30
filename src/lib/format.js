export const formatMoney = (value, { sign = false, symbol = '¥' } = {}) => {
  const n = Math.round(Number(value) || 0)
  const formatted = Math.abs(n).toLocaleString('zh-CN', { maximumFractionDigits: 0 })
  if (sign && n > 0) return `+${symbol}${formatted}`
  if (n < 0) return `-${symbol}${formatted}`
  return `${symbol}${formatted}`
}

export const formatCompact = (value) => {
  const n = Number(value) || 0
  if (Math.abs(n) >= 10000) return (n / 10000).toFixed(1) + 'w'
  return n.toFixed(0)
}

export const parseAmount = (str) => {
  if (str === '' || str == null) return NaN
  const n = Number(String(str).replace(/,/g, ''))
  return n
}
