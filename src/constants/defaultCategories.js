import newId from '@/lib/id'

/**
 * 22 个固定支出分类 + 5 个固定收入分类
 * 用户可在「设置 → 分类管理」中追加自定义分类
 */
export const DEFAULT_CATEGORIES = [
  // ============ 支出（22 个）============
  { key: 'rent',         name: '房租',       icon: 'Home',           color: '#8B5CF6', type: 'expense' },
  { key: 'utility',      name: '水电煤',     icon: 'Zap',            color: '#F59E0B', type: 'expense' },
  { key: 'travel',       name: '旅游',       icon: 'Plane',          color: '#06B6D4', type: 'expense' },
  { key: 'health',       name: '健康',       icon: 'HeartPulse',     color: '#EF4444', type: 'expense' },
  { key: 'meals',        name: '三餐',       icon: 'Utensils',       color: '#F97316', type: 'expense' },
  { key: 'snack',        name: '零食',       icon: 'Cookie',         color: '#FB7185', type: 'expense' },
  { key: 'clothing',     name: '服饰',       icon: 'Shirt',          color: '#EC4899', type: 'expense' },
  { key: 'transit',      name: '交通费',     icon: 'Bus',            color: '#3B82F6', type: 'expense' },
  { key: 'telecom',      name: '话费网费',   icon: 'Phone',          color: '#0EA5E9', type: 'expense' },
  { key: 'daily',        name: '日用品',     icon: 'ShoppingCart',   color: '#10B981', type: 'expense' },
  { key: 'study',        name: '学习用品',   icon: 'BookOpen',       color: '#6366F1', type: 'expense' },
  { key: 'skincare',     name: '护肤护理',   icon: 'Sparkles',       color: '#D946EF', type: 'expense' },
  { key: 'electronics',  name: '电器数码',   icon: 'Smartphone',     color: '#14B8A6', type: 'expense' },
  { key: 'fun',          name: '娱乐',       icon: 'Gamepad2',       color: '#F59E0B', type: 'expense' },
  { key: 'sports',       name: '运动',       icon: 'Dumbbell',       color: '#22C55E', type: 'expense' },
  { key: 'gift',         name: '请客送礼',   icon: 'Gift',           color: '#F472B6', type: 'expense' },
  { key: 'charity',      name: '慈善捐赠',   icon: 'HandHeart',      color: '#10B981', type: 'expense' },
  { key: 'redpacket',    name: '发红包',     icon: 'Package',        color: '#DC2626', type: 'expense' },
  { key: 'octopus',      name: '八达通',     icon: 'CreditCard',     color: '#0EA5E9', type: 'expense' },
  { key: 'property',     name: '物业费',     icon: 'Building2',      color: '#64748B', type: 'expense' },
  { key: 'furniture',    name: '家居家具',   icon: 'Armchair',       color: '#A855F7', type: 'expense' },
  { key: 'tax',          name: '税务',       icon: 'Receipt',        color: '#64748B', type: 'expense' },
  { key: 'other_exp',    name: '其他',       icon: 'CircleDot',      color: '#94A3B8', type: 'expense' },

  // ============ 收入（5 个）============
  { key: 'wyy_salary',   name: 'WYY工资收入',   icon: 'Briefcase',     color: '#10B981', type: 'income' },
  { key: 'rll_salary',   name: 'RLL工资收入',   icon: 'BriefcaseBusiness', color: '#0EA5E9', type: 'income' },
  { key: 'rent_income',  name: '房租收入',       icon: 'Home',          color: '#8B5CF6', type: 'income' },
  { key: 'fund',         name: '公积金强积金',   icon: 'PiggyBank',     color: '#F59E0B', type: 'income' },
  { key: 'interest',     name: '利息等其他收入', icon: 'TrendingUp',    color: '#06B6D4', type: 'income' },
]

/** 分类 id 命名：固定分类以 `cat_` + key，方便跨设备稳定引用 */
const buildId = (key) => `cat_${key}`

/** 兜底分类（删除时把记录归入这里） */
export const FALLBACK_EXPENSE_ID = buildId('other_exp')
export const FALLBACK_INCOME_ID  = buildId('interest')

/** 初始化时构造分类列表（带 id、isDefault 标记与手动排序 order） */
export const buildDefaultCategories = () =>
  DEFAULT_CATEGORIES.map((c, i) => ({
    id: buildId(c.key),
    name: c.name,
    icon: c.icon,
    color: c.color,
    type: c.type,
    isDefault: true,
    order: i,
  }))

/** 全部固定分类名称集合（用于 Excel 校验/提示） */
export const FIXED_EXPENSE_NAMES = DEFAULT_CATEGORIES
  .filter((c) => c.type === 'expense').map((c) => c.name)
export const FIXED_INCOME_NAMES = DEFAULT_CATEGORIES
  .filter((c) => c.type === 'income').map((c) => c.name)
