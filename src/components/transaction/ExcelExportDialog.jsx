import { useState, useMemo } from 'react'
import { Modal } from '@/components/ui/Modal'
import Button from '@/components/ui/Button'
import Select from '@/components/ui/Select'
import { Download, FileSpreadsheet } from 'lucide-react'
import { exportToExcel } from '@/lib/excel'
import { yearSetFromData, monthSetFromData, MONTH_LABEL } from '@/lib/date'
import useTransactionStore from '@/store/useTransactionStore'
import useCategoryStore from '@/store/useCategoryStore'

export const ExcelExportDialog = ({ open, onClose }) => {
  const transactions = useTransactionStore((s) => s.transactions)
  const categories = useCategoryStore((s) => s.categories)

  const [mode, setMode] = useState('all')
  const [year, setYear] = useState(String(new Date().getFullYear()))
  const [month, setMonth] = useState('')

  const years = useMemo(() => yearSetFromData(transactions), [transactions])
  const months = useMemo(() => monthSetFromData(transactions), [transactions])

  const handleExport = () => {
    let scope, filename
    if (mode === 'all') {
      scope = { mode: 'all' }
      filename = `记账记录-全部-${new Date().toISOString().slice(0, 10)}.xlsx`
    } else if (mode === 'year') {
      scope = { mode: 'year', year }
      filename = `记账记录-${year}年.xlsx`
    } else {
      scope = { mode: 'month', month }
      filename = `记账记录-${month}.xlsx`
    }
    exportToExcel(transactions, categories, scope, filename)
    onClose?.()
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="导出 Excel"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>取消</Button>
          <Button
            leftIcon={<Download className="w-4 h-4" />}
            onClick={handleExport}
            disabled={mode === 'month' && !month}
          >
            导出
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div>
          <label className="text-xs text-slate-500 mb-1 block">导出范围</label>
          <div className="grid grid-cols-3 gap-2">
            {[
              { value: 'all', label: '全部记录' },
              { value: 'year', label: '指定年份' },
              { value: 'month', label: '指定月份' },
            ].map((o) => (
              <button
                key={o.value}
                onClick={() => setMode(o.value)}
                className={`h-10 rounded-xl text-sm font-medium transition border ${
                  mode === o.value
                    ? 'border-brand-500 bg-brand-50 dark:bg-brand-500/10 text-brand-600 dark:text-brand-100'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                {o.label}
              </button>
            ))}
          </div>
        </div>

        {mode === 'year' && (
          <div>
            <label className="text-xs text-slate-500 mb-1 block">年份</label>
            <Select
              value={year}
              onChange={setYear}
              options={years.map((y) => ({ value: y, label: `${y} 年` }))}
            />
          </div>
        )}

        {mode === 'month' && (
          <div>
            <label className="text-xs text-slate-500 mb-1 block">月份</label>
            <Select
              value={month}
              onChange={setMonth}
              placeholder="选择月份"
              options={months.map((m) => ({ value: m, label: MONTH_LABEL(m) }))}
            />
          </div>
        )}

        <div className="flex items-start gap-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-700/40 text-xs text-slate-500">
          <FileSpreadsheet className="w-4 h-4 shrink-0 mt-0.5" />
          <span>导出为 .xlsx 格式，包含月份、类型、分类、金额、备注 5 列。</span>
        </div>
      </div>
    </Modal>
  )
}

export default ExcelExportDialog
