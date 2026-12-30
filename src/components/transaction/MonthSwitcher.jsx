import { useState } from 'react'
import { ChevronLeft, ChevronRight, Calendar } from 'lucide-react'
import { Modal } from '@/components/ui/Modal'
import Button from '@/components/ui/Button'
import dayjs, { CURRENT_MONTH, MONTH_LABEL, addMonth, YEAR } from '@/lib/date'

/**
 * 月份切换器：上/下月箭头 + 当前月份标签（点击打开月份选择器）
 */
export const MonthSwitcher = ({ value, onChange, allowFuture = true, label = '月份' }) => {
  const [pickerOpen, setPickerOpen] = useState(false)
  const isCurrent = value === CURRENT_MONTH()
  const canNext = allowFuture || !isCurrent || value < CURRENT_MONTH()

  return (
    <div className="flex items-center justify-between gap-1.5 bg-white dark:bg-slate-800 border border-stone-200/75 dark:border-slate-700/80 rounded-xl shadow-soft px-2.5 py-1.5">
      <Button
        size="sm" variant="ghost" onClick={() => onChange(addMonth(value, -1))}
        className="!h-8 !w-8 !p-0 shrink-0"
        aria-label="上一月"
      >
        <ChevronLeft className="w-4 h-4" />
      </Button>

      <button
        onClick={() => setPickerOpen(true)}
        className="flex-1 min-w-0 flex items-center justify-center gap-1.5 text-sm font-semibold whitespace-nowrap px-1"
      >
        <Calendar className="w-4 h-4 text-stone-400 shrink-0" />
        <span className="whitespace-nowrap">{MONTH_LABEL(value)}</span>
        {isCurrent && (
          <span className="text-[10px] text-brand-700 dark:text-brand-100 font-medium bg-brand-50 dark:bg-brand-500/20 px-1.5 py-0.5 rounded whitespace-nowrap shrink-0">
            本月
          </span>
        )}
      </button>

      <Button
        size="sm" variant="ghost" onClick={() => canNext && onChange(addMonth(value, 1))}
        className="!h-8 !w-8 !p-0 shrink-0"
        aria-label="下一月"
        disabled={!canNext}
      >
        <ChevronRight className="w-4 h-4" />
      </Button>

      <MonthPicker
        open={pickerOpen}
        value={value}
        onClose={() => setPickerOpen(false)}
        onPick={(ym) => { onChange(ym); setPickerOpen(false) }}
      />
    </div>
  )
}

export const MonthPicker = ({ open, value, onClose, onPick, yearsBack = 5, yearsForward = 1 }) => {
  const initialYear = value ? Number(YEAR(value)) : Number(YEAR(CURRENT_MONTH()))
  const [year, setYear] = useState(initialYear)
  const selectedYm = value || ''

  return (
    <Modal open={open} onClose={onClose} title="选择月份" footer={null}>
      <div className="flex items-center justify-between mb-4">
        <Button size="sm" variant="ghost" onClick={() => setYear(year - 1)}>
          <ChevronLeft className="w-4 h-4" />
        </Button>
        <span className="text-lg font-semibold tabular-nums">{year} 年</span>
        <Button size="sm" variant="ghost" onClick={() => setYear(year + 1)}>
          <ChevronRight className="w-4 h-4" />
        </Button>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {Array.from({ length: 12 }, (_, i) => {
          const m = i + 1
          const ym = `${year}-${String(m).padStart(2, '0')}`
          const selected = ym === selectedYm
          return (
            <button
              key={ym}
              onClick={() => onPick?.(ym)}
              className={`h-12 rounded-xl text-sm font-medium transition ${
                selected
                  ? 'bg-brand-500 text-white shadow-soft'
                  : 'bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200'
              }`}
            >
              {m} 月
            </button>
          )
        })}
      </div>
      <div className="mt-4 flex items-center justify-between text-xs">
        <button
          onClick={() => { onPick?.(CURRENT_MONTH()); }}
          className="text-brand-500"
        >
          回到本月
        </button>
        <span className="text-slate-400">
          可选范围 {dayjs().subtract(yearsBack, 'year').format('YYYY')} ~
          {dayjs().add(yearsForward, 'year').format('YYYY')}
        </span>
      </div>
    </Modal>
  )
}

export default MonthSwitcher
