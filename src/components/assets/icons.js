import { Wallet, WalletCards, Landmark, Banknote, CreditCard, TrendingUp, Shield, ShoppingBag, Target, Plane } from 'lucide-react'

/** 账户类型 → icon（自定义类型回退 Wallet） */
export const ACCOUNT_TYPE_ICONS = {
  bank: Landmark,
  payment: Wallet,
  cash: Banknote,
  credit: CreditCard,
  investment: TrendingUp,
  other: WalletCards,
}

/** 账户类型 → 低饱和浅色 icon 背景 */
export const ACCOUNT_TYPE_TINTS = {
  bank: 'bg-brand-50 text-brand-600',
  payment: 'bg-emerald-50 text-emerald-600',
  cash: 'bg-lime-50 text-lime-600',
  credit: 'bg-amber-50 text-amber-600',
  investment: 'bg-violet-50 text-violet-600',
  other: 'bg-slate-100 text-slate-500',
}

/** 归属人 → 低强调度小标识 */
export const OWNER_TINTS = {
  rll: 'bg-[#e3efe5] text-[#2d6236] border border-[#b5d4ba] dark:bg-[#5d9b67]/25 dark:text-[#cde7d1] dark:border-[#5d9b67]/50',
  wyy: 'bg-[#f8eae6] text-[#9a4234] border border-[#e6bfb6] dark:bg-[#d17a62]/25 dark:text-[#f2cfc5] dark:border-[#d17a62]/50',
}

/** 资产池按用途推断 icon（按名称/说明关键词，自定义回退 Wallet） */
export function poolIconOf(pool) {
  const text = `${pool?.name || ''} ${pool?.description || ''}`
  if (/安全金|应急|备用/.test(text)) return Shield
  if (/日常|消费/.test(text)) return ShoppingBag
  if (/三年|目标/.test(text)) return Target
  if (/长期|财富|成长/.test(text)) return TrendingUp
  if (/旅游|出行|旅行/.test(text)) return Plane
  return Wallet
}

/** 资产池统一协调色盘（与统计图表保持一致） */
export const POOL_COLOR_PALETTE = [
  '#5d9b67', '#d17a62', '#5c9489', '#d09446', '#7b8fa1',
  '#8ab890', '#a97b6d', '#6d8f72', '#c28c6e', '#93a89a',
]

/** 根据资产池在列表中的排序位置返回稳定区分色 */
export function poolColorOf(poolOrId, allPools = []) {
  const id = typeof poolOrId === 'string' ? poolOrId : poolOrId?.id
  if (!id) return '#8ab890'
  const sorted = [...(allPools || [])].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
  const idx = sorted.findIndex((p) => p.id === id)
  if (idx >= 0) return POOL_COLOR_PALETTE[idx % POOL_COLOR_PALETTE.length]
  let hash = 0
  for (let i = 0; i < id.length; i += 1) hash = (hash * 31 + id.charCodeAt(i)) >>> 0
  return POOL_COLOR_PALETTE[hash % POOL_COLOR_PALETTE.length]
}