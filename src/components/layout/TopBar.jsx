import { useLocation, useNavigate } from 'react-router-dom'
import { ArrowLeft, Eye, EyeOff } from 'lucide-react'
import usePrivacyStore from '@/store/usePrivacyStore'

const TITLES = {
  '/': '财务总览',
  '/records': '收支记录',
  '/stats': '统计分析',
  '/budget': '年度预算',
  '/assets': '资产与用途',
  '/assets/pools': '资产池',
  '/asset-changes': '资产变动',
  '/settings': '系统设置',
}

const SUBTITLES = {
  '/': '家庭资产、收支结余与核心目标进度',
  '/records': '按月份、分类、关键词快速筛选家庭流水',
  '/stats': '趋势、构成与资产池变动分析',
  '/budget': '年度生活预算执行与税务专项追踪',
  '/assets': '多币种账户余额、资产池分配与风险配置',
  '/asset-changes': '转账、入金、出金、市场盈亏与汇率记录',
  '/settings': '分类、币种、成员、备份与共享设置',
}

export const TopBar = () => {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const { hidden, toggle } = usePrivacyStore()

  if (pathname.startsWith('/add')) {
    const editing = pathname.startsWith('/add/')
    return (
      <header className="sticky top-[25px] z-30 bg-[#f6f5f2]/90 dark:bg-[#0b1211]/90 backdrop-blur-md border-b border-stone-200/70 dark:border-slate-800/80">
        <div className="max-w-7xl mx-auto px-4 lg:px-8 h-14 flex items-center">
          <button
            onClick={() => navigate(-1)}
            className="p-1.5 -ml-1.5 rounded-xl hover:bg-stone-200/60 dark:hover:bg-slate-800 transition"
            aria-label="返回"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <h1 className="ml-3 text-base font-semibold tracking-tight">
            {editing ? '编辑记录' : '记一笔'}
          </h1>
        </div>
      </header>
    )
  }

  return (
    <header className="sticky top-[25px] z-30 bg-[#f6f5f2]/90 dark:bg-[#0b1211]/90 backdrop-blur-md border-b border-stone-200/70 dark:border-slate-800/80">
      <div className="max-w-7xl mx-auto px-4 lg:px-8 h-14 lg:h-16 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-lg lg:text-xl font-bold tracking-tight text-slate-900 dark:text-white truncate">
            {TITLES[pathname] || '家庭理财'}
          </h1>
          {SUBTITLES[pathname] && (
            <p className="hidden lg:block text-xs text-slate-500 dark:text-slate-400">
              {SUBTITLES[pathname]}
            </p>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={toggle}
            className="p-2 rounded-xl border border-stone-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-stone-100 dark:hover:bg-slate-800 transition lg:hidden"
            aria-label={hidden ? '显示金额' : '隐藏金额'}
            title={hidden ? '显示金额' : '隐藏金额'}
          >
            {hidden ? <EyeOff className="w-4 h-4 text-amber-600" /> : <Eye className="w-4 h-4" />}
          </button>
        </div>
      </div>
    </header>
  )
}

export default TopBar
