import { useRef, useState } from 'react'
import { Upload, AlertCircle, FileSpreadsheet, CheckCircle2, ChevronDown, ChevronRight } from 'lucide-react'
import { Modal } from '@/components/ui/Modal'
import Button from '@/components/ui/Button'
import useCategoryStore from '@/store/useCategoryStore'
import useTransactionStore from '@/store/useTransactionStore'
import useAssetStore from '@/store/useAssetStore'
import useAssetChangeStore from '@/store/useAssetChangeStore'
import useCurrencyStore from '@/store/useCurrencyStore'
import { currencyRateToCny } from '@/lib/currencies'
import { readExcelFile, parseExcelRows, parseQianjiRows } from '@/lib/excel'
import { formatMoney } from '@/lib/format'
import { MONTH_LABEL } from '@/lib/date'

export const ExcelImportDialog = ({ open, onClose }) => {
  const categories = useCategoryStore((s) => s.categories)
  const addCategory = useCategoryStore((s) => s.addCategory)
  const addTransactions = useTransactionStore((s) => s.addTransactions)
  const accounts = useAssetStore((s) => s.assets)
  const addAsset = useAssetStore((s) => s.addAsset)
  const setAssetChangeRecords = useAssetChangeStore((s) => s.setAll)
  const addAssetTransfer = useAssetChangeStore((s) => s.addTransfer)
  const currencies = useCurrencyStore((s) => s.currencies)
  const fileRef = useRef(null)

  const [fileName, setFileName] = useState('')
  const [valid, setValid] = useState([])
  const [errors, setErrors] = useState([])
  const [showErrors, setShowErrors] = useState(false)
  const [done, setDone] = useState(false)
  const [sourceRows, setSourceRows] = useState(null)
  const [qianji, setQianji] = useState(null)
  const [mappings, setMappings] = useState(() => { try { return JSON.parse(localStorage.getItem('expense-app:qianji-mappings') || '{}') } catch { return {} } })

  const reset = () => {
    setFileName(''); setValid([]); setErrors([]); setShowErrors(false); setDone(false); setSourceRows(null); setQianji(null)
    if (fileRef.current) fileRef.current.value = ''
  }

  const handleClose = () => { reset(); onClose?.() }

  const pickFile = () => fileRef.current?.click()

  const handleFile = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setDone(false)
    setFileName(file.name)
    try {
      const rows = await readExcelFile(file)
      setSourceRows(rows)
      const parsedQianji = parseQianjiRows(rows, categories, accounts, mappings)
      if (parsedQianji) {
        setQianji(parsedQianji); setValid(parsedQianji.valid); setErrors(parsedQianji.errors)
        return
      }
      setQianji(null)
      const { valid: v, errors: errs } = parseExcelRows(rows, categories)
      setValid(v)
      setErrors(errs)
    } catch (err) {
      setValid([])
      setErrors([{ row: 0, reason: '文件读取失败：' + err.message }])
    }
  }

  const handleConfirm = () => {
    if (valid.length === 0) return
    if (qianji) {
      const known = new Set([...useTransactionStore.getState().transactions.map((t) => t.sourceId), ...useAssetChangeStore.getState().records.map((r) => r.sourceId)].filter(Boolean))
      const fresh = valid.filter((t) => !t.sourceId || !known.has(t.sourceId))
      const isReimburse = (t) => t.type === 'reimburse_out' || t.type === 'reimburse_in'
      const ordinary = fresh.filter((t) => t.type !== 'transfer' && !isReimburse(t)).map((t) => ({ ...t, amount:t.rawType === '退款' ? -Math.abs(t.amount) : t.amount }))
      addTransactions(ordinary)
      const allTransfers = valid.filter((t) => t.type === 'transfer' && t.accountId && t.toAccountId && (t.date || t.month))
      const transferSourceIds = new Set(allTransfers.map((t) => t.sourceId).filter(Boolean))
      const transferGroups = new Map()
      allTransfers.forEach((t) => {
        const month = String(t.date || t.month).slice(0, 7)
        const key = `${t.accountId}|${t.toAccountId}|${month}`
        const g = transferGroups.get(key) || { fromAccountId: t.accountId, toAccountId: t.toAccountId, month, amount: 0 }
        g.amount = Math.round((g.amount + Math.abs(Number(t.amount) || 0)) * 100) / 100
        transferGroups.set(key, g)
      })
      if (transferGroups.size) {
        const state = useAssetChangeStore.getState()
        const monthlySourceIds = new Set(
          [...transferGroups.values()].map((g) => `qianji-transfer:${g.fromAccountId}:${g.toAccountId}:${g.month}`)
        )
        const transferIdsToRemove = new Set()
        state.records.forEach((r) => {
          if (!r.transferId) return
          if (r.sourceId && (monthlySourceIds.has(r.sourceId) || transferSourceIds.has(r.sourceId))) {
            transferIdsToRemove.add(r.transferId)
          }
        })
        transferIdsToRemove.forEach((tid) => useAssetChangeStore.getState().removeTransfer(tid))
      }
      transferGroups.forEach((g) => {
        if (g.amount < 0.01) return
        const from = accounts.find((a) => a.id === g.fromAccountId)
        const to = accounts.find((a) => a.id === g.toAccountId)
        const fromRate = currencyRateToCny(currencies, from?.currency || 'CNY')
        const toRate = currencyRateToCny(currencies, to?.currency || 'CNY')
        const rate = fromRate > 0 && toRate > 0 ? fromRate / toRate : 1
        const lastDay = new Date(Number(g.month.slice(0, 4)), Number(g.month.slice(5, 7)), 0).getDate()
        const date = `${g.month}-${String(lastDay).padStart(2, '0')}`
        const sourceId = `qianji-transfer:${g.fromAccountId}:${g.toAccountId}:${g.month}`
        addAssetTransfer({
          fromAccountId: g.fromAccountId,
          toAccountId: g.toAccountId,
          amount: g.amount,
          rate,
          date,
          note: `钱迹月度转账汇总 · ${g.month}`,
          sourceId,
          poolSpec: [],
        })
      })
      const keyOf = (t) => `${t.accountId}|${String(t.date || t.month || '').slice(0, 7)}|${String(t.currency || accounts.find(a=>a.id===t.accountId)?.currency || 'CNY').toUpperCase()}`
      const touched = new Set(valid.filter(t=>t.type!=='transfer'&&!isReimburse(t)&&t.accountId&&(t.date||t.month)).map(keyOf))
      if (touched.size) {
        const allImported = useTransactionStore.getState().transactions.filter(t=>t.sourceId&&t.type!=='transfer'&&!isReimburse(t)&&t.accountId&&(t.date||t.month))
        const groups = new Map()
        allImported.forEach(t=>{
          const key=keyOf(t);if(!touched.has(key))return
          const month=String(t.date||t.month).slice(0,7),currency=String(t.currency||accounts.find(a=>a.id===t.accountId)?.currency||'CNY').toUpperCase()
          const cashDelta=t.type==='income'?Number(t.amount||0):-Number(t.amount||0)
          const group=groups.get(key)||{accountId:t.accountId,month,currency,delta:0}
          group.delta=Math.round((group.delta+cashDelta)*100)/100;groups.set(key,group)
        })
        const sourceToKey=new Map(allImported.map(t=>[t.sourceId,keyOf(t)]))
        const current=useAssetChangeStore.getState().records
        const kept=current.filter(r=>{
          if(r.transferId)return true
          if(sourceToKey.has(r.sourceId))return !touched.has(sourceToKey.get(r.sourceId))
          if(String(r.sourceId||'').startsWith('qianji-monthly:'))return !touched.has(String(r.sourceId).slice('qianji-monthly:'.length).replaceAll(':','|'))
          return true
        })
        const summaries=[...groups.entries()].filter(([,g])=>Math.abs(g.delta)>=0.01).map(([key,g])=>{
          const [,month,currency]=key.split('|'),[accountId]=key.split('|')
          const lastDay=new Date(Number(month.slice(0,4)),Number(month.slice(5,7)),0).getDate()
          const amount=Math.round(g.delta*100)/100
          const sourceId=`qianji-monthly:${accountId}:${month}:${currency}`
          return {id:sourceId,accountId,date:`${month}-${String(lastDay).padStart(2,'0')}`,currency,type:amount>0?'deposit':'withdraw',amount,note:`钱迹月度净额 · ${month}`,sourceId}
        })
        setAssetChangeRecords([...summaries,...kept])
      }
      const reimburseRows = valid.filter((t) => isReimburse(t) && t.accountId && (t.date || t.month))
      if (reimburseRows.length) {
        const rGroups = new Map()
        reimburseRows.forEach((t) => {
          const key = keyOf(t)
          const month = String(t.date || t.month).slice(0, 7)
          const currency = String(t.currency || accounts.find((a) => a.id === t.accountId)?.currency || 'CNY').toUpperCase()
          const delta = t.type === 'reimburse_in' ? Math.abs(Number(t.amount) || 0) : -Math.abs(Number(t.amount) || 0)
          const g = rGroups.get(key) || { accountId: t.accountId, month, currency, delta: 0 }
          g.delta = Math.round((g.delta + delta) * 100) / 100
          rGroups.set(key, g)
        })
        const touchedReimburseIds = new Set(
          [...rGroups.values()].map((g) => `qianji-reimburse:${g.accountId}:${g.month}:${g.currency}`)
        )
        const current = useAssetChangeStore.getState().records
        const kept = current.filter((r) => !touchedReimburseIds.has(r.sourceId))
        const rSummaries = [...rGroups.values()]
          .filter((g) => Math.abs(g.delta) >= 0.01)
          .map((g) => {
            const lastDay = new Date(Number(g.month.slice(0, 4)), Number(g.month.slice(5, 7)), 0).getDate()
            const amount = Math.round(g.delta * 100) / 100
            const sourceId = `qianji-reimburse:${g.accountId}:${g.month}:${g.currency}`
            return {
              id: sourceId,
              accountId: g.accountId,
              date: `${g.month}-${String(lastDay).padStart(2, '0')}`,
              currency: g.currency,
              type: amount > 0 ? 'deposit' : 'withdraw',
              amount,
              note: `钱迹月度报销净额 · ${g.month}`,
              sourceId,
            }
          })
        setAssetChangeRecords([...rSummaries, ...kept])
      }
      localStorage.setItem('expense-app:qianji-mappings', JSON.stringify(mappings))
      setValid(fresh)
    } else addTransactions(valid)
    setDone(true)
  }

  const preview = valid.slice(0, 5)
  const catMap = new Map(categories.map((c) => [c.id, c]))

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title="从 Excel 导入"
      footer={
        done ? (
          <Button onClick={handleClose}>完成</Button>
        ) : (
          <>
            <Button variant="secondary" onClick={handleClose}>取消</Button>
            <Button onClick={handleConfirm} disabled={valid.length === 0 || Boolean(qianji && (qianji.unknownCategories.length || qianji.unknownAccounts.length))}>
              确认导入 {valid.length > 0 && `（${valid.length} 条）`}
            </Button>
          </>
        )
      }
    >
      {done ? (
        <div className="text-center py-6">
          <CheckCircle2 className="w-12 h-12 text-income mx-auto mb-2" />
          <p className="text-base font-medium">导入成功</p>
          <p className="text-sm text-slate-500 mt-1">
            已添加 {valid.length} 条记录
            {errors.length > 0 && `，跳过 ${errors.length} 条无效记录`}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <input
              ref={fileRef}
              type="file"
              accept=".xlsx,.xls"
              className="hidden"
              onChange={handleFile}
            />
            <Button
              variant="secondary"
              leftIcon={<Upload className="w-4 h-4" />}
              onClick={pickFile}
              block
            >
              选择 Excel 文件
            </Button>
          </div>

          {fileName && (
            <div className="text-xs text-slate-500 flex items-center gap-2 px-1">
              <FileSpreadsheet className="w-4 h-4" />
              <span className="truncate flex-1">{fileName}</span>
            </div>
          )}

          {qianji && (qianji.unknownCategories.length > 0 || qianji.unknownAccounts.length > 0) && (
            <div className="max-h-48 overflow-auto rounded-lg border p-2 space-y-2 text-xs">
              <b>需确认的映射（全部处理后才能导入）</b>
              {qianji.unknownCategories.map(({key,count}) => { const [type,name]=key.split('|'); return <div key={key} className="grid grid-cols-2 gap-2 items-center"><span>{type==='income'?'收入':'支出'} · {name}（{count}）</span><select className="input-base" value={mappings.categories?.[key] || ''} onChange={e=>{if(e.target.value==='__new__'){const newName=window.prompt(`新建${type==='income'?'收入':'支出'}分类名称`,name);if(newName?.trim()){addCategory({name:newName.trim(),type});setMappings(m=>({...m,categories:{...m.categories,[key]:newName.trim()}}))}}else setMappings(m=>({...m,categories:{...m.categories,[key]:e.target.value}}))}}><option value="">请选择处理方式</option><option value="__skip__">明确跳过</option>{categories.filter(c=>c.type===type).map(c=><option key={c.id} value={c.name}>{c.name}</option>)}<option value="__new__">新建分类…</option></select></div> })}
              {qianji.unknownAccounts.map(({key,count})=>{const [name,currency,owner]=key.split('|');return <div key={key} className="grid grid-cols-2 gap-2 items-center"><span>{name} · {currency} · {owner}（{count}）</span><select className="input-base" value={mappings.accounts?.[name]||''} onChange={e=>{if(e.target.value==='__new__'){const accountName=window.prompt('新建资产账户名称',name);if(accountName?.trim()){addAsset({name:accountName.trim(),currency,ownerId:owner==='东瓶西镜'?'rll':owner==='枫岸'?'wyy':null,type:'other'});setMappings(m=>({...m,accounts:{...m.accounts,[name]:accountName.trim()}}))}}else setMappings(m=>({...m,accounts:{...m.accounts,[name]:e.target.value}}))}}><option value="">请选择处理方式</option><option value="__skip__">明确跳过（不关联账户）</option>{accounts.filter(a=>String(a.currency||'CNY').toUpperCase()===currency).map(a=><option key={a.id} value={a.name}>{a.name} · {a.ownerId?.toUpperCase()||'未归属'}</option>)}<option value="__new__">新建账户…</option></select></div>})}
              <Button variant="secondary" onClick={()=>{ const next=parseQianjiRows(sourceRows,categories,accounts,mappings);setQianji(next);setValid(next.valid);setErrors(next.errors) }}>应用映射</Button>
            </div>
          )}

          {valid.length > 0 && (
            <div>
              <div className="flex items-center justify-between mb-2">
                <h4 className="text-xs font-semibold text-slate-500">
                  预览（前 {preview.length} / 共 {valid.length} 条）
                </h4>
                <span className="text-xs text-income">有效</span>
              </div>
              <div className="border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-700/40 text-slate-500">
                    <tr>
                      <th className="px-2 py-1.5 text-left">月份</th>
                      <th className="px-2 py-1.5 text-left">类型</th>
                      <th className="px-2 py-1.5 text-left">分类</th>
                      <th className="px-2 py-1.5 text-right">金额</th>
                    </tr>
                  </thead>
                  <tbody>
                    {preview.map((t, i) => (
                      <tr key={i} className="border-t border-slate-100 dark:border-slate-700/60">
                        <td className="px-2 py-1.5">{t.month}</td>
                        <td className="px-2 py-1.5">
                          <span className={t.type === 'income' || t.type === 'reimburse_in' ? 'text-income' : t.type === 'transfer' ? 'text-slate-500' : 'text-expense'}>
                            {t.type === 'income' ? '收入' : t.type === 'transfer' ? '转账' : t.type === 'reimburse_out' ? '报销垫付' : t.type === 'reimburse_in' ? '报销回款' : '支出'}
                          </span>
                        </td>
                        <td className="px-2 py-1.5 truncate max-w-[100px]">
                          {t.type === 'transfer' ? '账户转账' : t.type === 'reimburse_out' || t.type === 'reimburse_in' ? '仅计入余额' : catMap.get(t.categoryId)?.name}
                        </td>
                        <td className="px-2 py-1.5 text-right tabular-nums">
                          {formatMoney(t.amount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {errors.length > 0 && (
            <div>
              <button
                onClick={() => setShowErrors((s) => !s)}
                className="w-full flex items-center justify-between px-3 py-2 rounded-lg bg-expense-soft dark:bg-red-500/10 text-expense"
              >
                <span className="inline-flex items-center gap-1.5 text-xs font-medium">
                  <AlertCircle className="w-3.5 h-3.5" />
                  {errors.length} 条记录无法导入
                </span>
                {showErrors ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
              </button>
              {showErrors && (
                <div className="mt-2 max-h-40 overflow-auto text-xs text-slate-600 dark:text-slate-300 space-y-1 px-1">
                  {errors.map((e, i) => (
                    <div key={i}>
                      第 <b>{e.row}</b> 行：{e.reason}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {fileName && valid.length === 0 && errors.length === 0 && (
            <div className="text-center text-xs text-slate-400 py-4">
              文件中未找到有效数据
            </div>
          )}

          <p className="text-[11px] text-slate-400 leading-relaxed">
            支持 .xlsx / .xls 格式。表头需包含：月份、类型、分类、金额、备注。<br />
            金额列支持 <code className="px-1 bg-slate-100 dark:bg-slate-700 rounded">35.8+12.5+89</code> 这类数学表达式。
          </p>
        </div>
      )}
    </Modal>
  )
}

export default ExcelImportDialog
