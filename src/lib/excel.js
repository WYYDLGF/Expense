import * as XLSX from 'xlsx'
import { evalExpr } from './math.js'
import { ASSET_CHANGE_TYPE_LABEL } from './assets.js'

export const EXCEL_HEADERS = ['月份', '类型', '分类', '金额', '备注']
export const EXCEL_TYPES = ['收入', '支出']

/**
 * 解析 Excel 文件为原始行数据
 */
export async function readExcelFile(file) {
  const buffer = await file.arrayBuffer()
  const wb = XLSX.read(buffer, { type: 'array' })
  const ws = wb.Sheets[wb.SheetNames[0]]
  // header: 1 返回二维数组
  const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' })
  return rows
}

// 钱迹账单适配：将钱迹分类与现有记账分类按收支类型匹配，不改动账单原始金额。
export function parseQianjiRows(rows, categories, accounts, mappings = {}) {
  const valid = [], errors = [], unknownCategories = new Map(), unknownAccounts = new Map()
  const headerIdx = (rows || []).findIndex((r) => String(r?.[0] || '').trim() === 'ID')
  if (headerIdx < 0) return null
  const h = rows[headerIdx].map((x) => String(x || '').trim())
  const ix = (name) => h.indexOf(name)
  const get = (r, name) => r[ix(name)]
  const sourceRowsById = new Map(rows.slice(headerIdx + 1).map(r=>[String(get(r,'ID')||''),r]))
  const confirmed = {
    'expense|房租':'房租','income|租金':'房租收入',
    'expense|物业费':'物业费','expense|水电煤':'水电煤','expense|三餐':'三餐','expense|零食':'零食',
    'expense|交通':'交通费','expense|住宿':'旅游','expense|签证':'旅游','expense|娱乐':'娱乐',
    'expense|请客送礼':'请客送礼','expense|衣服':'服饰','expense|电器数码':'电器数码','expense|家具':'家居家具',
    'expense|体检':'健康','expense|保健':'健康','expense|卫浴':'家居家具',
    'expense|基金':'理财','expense|债券':'理财','expense|其它':'其他',
    'expense|话费网费':'话费网费',
    'income|收红包':'利息等其他收入','income|利息':'利息等其他收入','income|政策补贴':'政策补贴','income|其它':'利息等其他收入',
    'income|公积金':'公积金强积金',
  }
  const accountAliases = { SC:'渣打银行', '香港强积金':'强积金' }
  const categoryMap = { ...confirmed, ...(mappings.categories || {}) }
  const accountMap = { ...accountAliases, ...(mappings.accounts || {}) }
  for (let i = headerIdx + 1; i < rows.length; i++) {
    const r = rows[i] || []; if (r.every((x) => String(x || '').trim() === '')) continue
    const rowNum = i + 1, typeLabel = String(get(r,'类型') || '').trim(), rawCategory = String(get(r,'分类') || '').trim()
    const type =
      typeLabel === '支出' || typeLabel === '退款' ? 'expense'
      : typeLabel === '收入' ? 'income'
      : typeLabel === '转账' ? 'transfer'
      : typeLabel === '报销' ? 'reimburse_out'
      : typeLabel === '报销记录' ? 'reimburse_in'
      : ''
    if (!type) { errors.push({ row: rowNum, reason: `不支持的类型：${typeLabel}` }); continue }
    const book = String(get(r,'账本') || '')
    const relatedBill = String(get(r,'关联账单') || '').trim()
    if (typeLabel === '退款') {
      const original = sourceRowsById.get(relatedBill)
      if (!relatedBill || !original || String(get(original,'类型')||'') !== '支出') {
        errors.push({ row:rowNum, reason:'退款未关联到有效的原支出账单 ID，需先在钱迹中补充关联账单后再导入' }); continue
      }
    }
    const refundOriginal = typeLabel === '退款' ? sourceRowsById.get(relatedBill) : null
    const mappedCategoryName = refundOriginal ? String(get(refundOriginal,'分类') || rawCategory) : rawCategory
    let targetName = categoryMap[`${type}|${mappedCategoryName}`]
    const skipCategory = type === 'transfer' || type === 'reimburse_out' || type === 'reimburse_in'
    if (!targetName && !skipCategory && categories.some((c) => c.type === type && c.name === mappedCategoryName)) targetName = mappedCategoryName
    if (targetName === '__skip__') continue
    if (skipCategory) targetName = ''
    if (type === 'income' && rawCategory === '工资') targetName = ownerForPayroll(String(get(r,'记账者') || ''))
    if ((rawCategory === '住宿' || rawCategory === '签证') && book !== 'Travel') targetName = categoryMap[`${type}|${rawCategory}`]
    if (!skipCategory && !targetName) { const key = `${type}|${mappedCategoryName}`; unknownCategories.set(key, (unknownCategories.get(key)||0)+1); continue }
    const cat = skipCategory ? null : categories.find((c) => c.type === type && c.name === targetName)
    if (!skipCategory && !cat) { errors.push({ row: rowNum, reason: `目标分类不存在或类型不匹配：${targetName}（${typeLabel}/${mappedCategoryName}）` }); continue }
    const currency = String(get(r,'币种') || 'CNY').toUpperCase()
    const amount = Number(get(r,'金额'))
    if (!(amount > 0) || !Number.isFinite(amount)) { errors.push({ row: rowNum, reason:'金额无效' }); continue }
    const owner = String(get(r,'记账者') || '')
    const ownerId = owner === '东瓶西镜' ? 'rll' : owner === '枫岸' ? 'wyy' : null
    const sourceAccount = String(get(r,'账户1') || '')
    const targetAccountName = accountMap[sourceAccount] || sourceAccount
    const candidates = accounts.filter((a) => a.name === targetAccountName && String(a.currency || 'CNY').toUpperCase() === currency && (!ownerId || a.ownerId === ownerId))
    let accountId = candidates.length === 1 ? candidates[0].id : null
    if (!accountId && sourceAccount && accountMap[sourceAccount] !== '__skip__') { const k = `${sourceAccount}|${currency}|${owner}`; unknownAccounts.set(k, (unknownAccounts.get(k)||0)+1) }
    const rawToAccount = String(get(r,'账户2') || '')
    const mappedToName = accountMap[rawToAccount] || rawToAccount
    const toCandidates = accounts.filter((a) => a.name === mappedToName && String(a.currency || 'CNY').toUpperCase() === currency && (!ownerId || a.ownerId === ownerId))
    const toAccountId = toCandidates.length === 1 ? toCandidates[0].id : null
    if (type === 'transfer' && !toAccountId && rawToAccount && accountMap[rawToAccount] !== '__skip__') { const k = `${rawToAccount}|${currency}|${owner}`; unknownAccounts.set(k, (unknownAccounts.get(k)||0)+1) }
    const dateTime = String(get(r,'时间') || '')
    const date = /^\d{4}-\d{2}-\d{2}/.exec(dateTime)?.[0]
    if (!date) { errors.push({ row: rowNum, reason:'日期无效' }); continue }
    valid.push({ sourceId:String(get(r,'ID') || ''), relatedSourceId:typeLabel==='退款'?relatedBill:undefined, date, month:date.slice(0,7), type, categoryId:cat?.id, amount:Math.round(amount*100)/100, currency, accountId, toAccountId, ownerId, book, note:String(get(r,'备注') || ''), rawCategory:mappedCategoryName, rawType:typeLabel, rawAccount:sourceAccount, toAccountName:rawToAccount, relatedBill })
  }
  return { valid, errors, unknownCategories:[...unknownCategories].map(([key,count])=>({key,count})), unknownAccounts:[...unknownAccounts].map(([key,count])=>({key,count})) }
}

function ownerForPayroll(owner) {
  return owner === '东瓶西镜' ? 'RLL工资收入' : owner === '枫岸' ? 'WYY工资收入' : ''
}

/**
 * 校验并转换 Excel 行为交易记录
 * @param rows 二维数组（含表头）
 * @param categories 当前分类列表
 * @returns { valid: ParsedTx[], errors: { row, reason }[] }
 */
export function parseExcelRows(rows, categories) {
  const valid = []
  const errors = []

  if (!rows || rows.length === 0) {
    return { valid, errors: [{ row: 0, reason: '文件为空' }] }
  }

  // 找表头行
  let headerIdx = 0
  for (let i = 0; i < Math.min(rows.length, 5); i++) {
    const row = (rows[i] || []).map((c) => String(c).trim())
    if (row[0] === '月份' || row[0]?.includes('月份') || row[0]?.toLowerCase() === 'month') {
      headerIdx = i
      break
    }
  }

  const header = (rows[headerIdx] || []).map((c) => String(c).trim())
  // 兼容：中英文表头
  const colMap = {
    month:     findCol(header, ['月份', 'month', 'Month']),
    type:      findCol(header, ['类型', 'type', 'Type']),
    category:  findCol(header, ['分类', 'category', 'Category']),
    amount:    findCol(header, ['金额', 'amount', 'Amount']),
    note:      findCol(header, ['备注', 'note', 'Note']),
  }

  if (colMap.month < 0 || colMap.type < 0 || colMap.category < 0 || colMap.amount < 0) {
    errors.push({
      row: headerIdx + 1,
      reason: `表头不完整，需要包含：${EXCEL_HEADERS.join('、')}`,
    })
    return { valid, errors }
  }

  const monthRe = /^\d{4}-(0[1-9]|1[0-2])$/
  for (let i = headerIdx + 1; i < rows.length; i++) {
    const row = rows[i] || []
    // 跳过完全空行
    if (row.every((c) => c == null || String(c).trim() === '')) continue

    const excelRow = i + 1
    const get = (idx) => (idx >= 0 ? String(row[idx] ?? '').trim() : '')

    const month = get(colMap.month)
    const typeStr = get(colMap.type)
    const catName = get(colMap.category)
    const amountStr = get(colMap.amount)
    const note = colMap.note >= 0 ? get(colMap.note) : ''

    // 月份
    if (!month) {
      errors.push({ row: excelRow, reason: '月份为空' }); continue
    }
    if (!monthRe.test(month)) {
      errors.push({ row: excelRow, reason: `月份格式错误：${month}（应为 YYYY-MM）` }); continue
    }
    // 类型
    let type
    if (typeStr === '支出' || typeStr.toLowerCase() === 'expense') type = 'expense'
    else if (typeStr === '收入' || typeStr.toLowerCase() === 'income') type = 'income'
    else { errors.push({ row: excelRow, reason: `类型无效：${typeStr}（应为「收入」或「支出」）` }); continue }

    // 分类
    const cat = categories.find((c) => c.type === type && c.name === catName)
    if (!cat) {
      errors.push({ row: excelRow, reason: `分类不存在或类型不匹配：${catName}` }); continue
    }
    // 金额（支持数学表达式）
    const cleanAmount = String(amountStr).replace(/,/g, '').trim()
    let amount
    if (/^[\d.+\-*/()\s]+$/.test(cleanAmount)) {
      const r = evalExpr(cleanAmount)
      amount = r.ok ? r.value : NaN
      if (!r.ok) {
        errors.push({ row: excelRow, reason: `金额无效：${amountStr}（${r.error}）` }); continue
      }
    } else {
      amount = Number(cleanAmount)
    }
    if (!isFinite(amount) || amount <= 0) {
      errors.push({ row: excelRow, reason: `金额无效：${amountStr}` }); continue
    }
    if (note && note.length > 100) {
      errors.push({ row: excelRow, reason: '备注超过 100 字' }); continue
    }

    valid.push({
      month,
      type,
      categoryId: cat.id,
      amount: Math.round(amount * 100) / 100,
      note,
    })
  }

  return { valid, errors }
}

function findCol(header, candidates) {
  for (const c of candidates) {
    const idx = header.findIndex((h) => h === c)
    if (idx >= 0) return idx
  }
  return -1
}

/**
 * 导出交易记录为 Excel
 * @param transactions 交易记录
 * @param categories 分类列表
 * @param scope { mode: 'all' | 'year' | 'month', year?, month? }
 * @param filename 下载文件名
 */
export function exportToExcel(transactions, categories, scope = { mode: 'all' }, filename) {
  const filtered = filterByScope(transactions, scope)
  const catMap = new Map(categories.map((c) => [c.id, c]))

  const typeLabel = (t) =>
    t.type === 'income' ? '收入' : t.type === 'transfer' ? '转账' : '支出'

  const data = [
    EXCEL_HEADERS,
    ...filtered.map((t) => [
      t.month,
      typeLabel(t),
      t.type === 'transfer' ? '转账' : catMap.get(t.categoryId)?.name || '已删除',
      t.amount,
      t.note || '',
    ]),
  ]

  const ws = XLSX.utils.aoa_to_sheet(data)
  // 列宽
  ws['!cols'] = [
    { wch: 10 }, // 月份
    { wch: 8 },  // 类型
    { wch: 18 }, // 分类
    { wch: 12 }, // 金额
    { wch: 30 }, // 备注
  ]
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, '记账记录')
  XLSX.writeFile(wb, filename || `记账记录-${new Date().toISOString().slice(0, 10)}.xlsx`)
}

/** 导出资产池、账户分配与账户风险等级明细 */
export function exportPoolsToExcel(pools, allocations, accounts, accountTypes = [], filename) {
  const poolMap = new Map((pools || []).map((p) => [p.id, p]))
  const accountMap = new Map((accounts || []).map((a) => [a.id, a]))
  const typeMap = new Map((accountTypes || []).map((t) => [t.id, t.name]))
  const rows = [['资产池', '用途说明', '归属', '资产池状态', '目标金额', '账户', '账户类型', '持有人', '币种', '风险等级', '配置金额', '分配备注']]
  const sortedPools = [...(pools || [])].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
  sortedPools.forEach((pool) => {
    const related = (allocations || []).filter((al) => al.poolId === pool.id)
    if (!related.length) rows.push([pool.name, pool.description || '', pool.ownerMode || 'family', pool.archived ? '已归档' : '正常', pool.targetAmount || 0, '', '', '', '', '', '', ''])
    related.forEach((al) => {
      const account = accountMap.get(al.accountId)
      rows.push([pool.name, pool.description || '', pool.ownerMode || 'family', pool.archived ? '已归档' : '正常', pool.targetAmount || 0, account?.name || '账户已删除', typeMap.get(account?.type) || account?.type || '', account?.ownerId || '', al.currency || account?.currency || 'CNY', account?.riskLevel || '未分类', al.amount || 0, al.note || ''])
    })
  })
  const ws = XLSX.utils.aoa_to_sheet(rows)
  ws['!cols'] = [18, 34, 12, 12, 14, 22, 16, 12, 10, 18, 14, 24].map((wch) => ({ wch }))
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, '资产池配置')
  XLSX.writeFile(wb, filename || `资产池配置-${new Date().toISOString().slice(0, 10)}.xlsx`)
}

/** 导出资产变动列表，转账按页面合并后的一行结构写出 */
export function exportAssetChangesToExcel(records, accounts, pools, filename) {
  const accountMap = new Map((accounts || []).map((a) => [a.id, a.name]))
  const poolMap = new Map((pools || []).map((p) => [p.id, p.name]))
  const poolNames = (items) => (items || []).map((p) => `${poolMap.get(p.poolId) || '已删除'}: ${p.amount}`).join('；')
  const rows = [['日期', '类型', '账户/转出账户', '金额', '币种', '转入账户', '转入金额', '转入币种', '资产池分配', '备注']]
  const transfers = new Map()
  ;(records || []).forEach((r) => {
    if (!r.transferId) return
    transfers.set(r.transferId, [...(transfers.get(r.transferId) || []), r])
  })
  const seen = new Set()
  ;(records || []).forEach((r) => {
    if (r.transferId) {
      if (seen.has(r.transferId)) return
      seen.add(r.transferId)
      const legs = transfers.get(r.transferId) || []
      const out = legs.find((leg) => leg.leg === 'out') || legs[0]
      const inn = legs.find((leg) => leg.leg === 'in')
      rows.push([out?.date || '', '转账', accountMap.get(out?.accountId) || '账户已删除', out?.amount ?? '', out?.currency || '', accountMap.get(inn?.accountId) || '', inn?.amount ?? '', inn?.currency || '', `${poolNames(out?.pools ? out.pools.map((p) => ({ ...p, amount: Math.abs(p.amount) })) : [])}${inn?.pools?.length ? `；转入：${poolNames(inn.pools)}` : ''}`, out?.note || inn?.note || ''])
      return
    }
    rows.push([r.date || '', ASSET_CHANGE_TYPE_LABEL(r.type), accountMap.get(r.accountId) || '账户已删除', r.amount, r.currency || '', '', '', '', poolNames(r.pools), r.note || ''])
  })
  const ws = XLSX.utils.aoa_to_sheet(rows)
  ws['!cols'] = [12, 12, 22, 14, 10, 22, 14, 10, 34, 30].map((wch) => ({ wch }))
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, '资产变动')
  XLSX.writeFile(wb, filename || `资产变动-${new Date().toISOString().slice(0, 10)}.xlsx`)
}

export function exportAssetsToExcel(accounts, snapshots, pools, allocations, accountTypes, filename) {
  const types = new Map((accountTypes || []).map((t) => [t.id, t.name]))
  const poolMap = new Map((pools || []).map((p) => [p.id, p.name]))
  const allocationsByAccount = new Map()
  ;(allocations || []).forEach((a) => allocationsByAccount.set(a.accountId, [...(allocationsByAccount.get(a.accountId) || []), `${poolMap.get(a.poolId) || '已删除'}:${a.amount} ${a.currency || ''}`]))
  const rows = [['账户', '账户类型', '持有人', '币种', '余额', '风险等级', '状态', '资金分配', '快照日期', '快照余额']]
  ;(accounts || []).forEach((a) => {
    const snap = [...(snapshots || [])].filter((s) => s.accountId === a.id).sort((x, y) => String(y.date).localeCompare(String(x.date)))[0]
    rows.push([a.name, types.get(a.type) || a.type || '', a.ownerId || '', a.currency || 'CNY', a.balance || 0, a.riskLevel || '', a.archived ? '已归档' : '正常', (allocationsByAccount.get(a.id) || []).join('；'), snap?.date || '', snap?.balance ?? ''])
  })
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), '资产账户')
  XLSX.writeFile(wb, filename || `资产数据-${new Date().toISOString().slice(0, 10)}.xlsx`)
}

export function exportBudgetToExcel(budgetStore, transactions = [], categories = [], currencies = [], filename) {
  const mapping = [
    ['housing', '住房', ['房租', '物业费', '水电煤', '话费网费']], ['travel', '旅游', ['旅游']], ['food', '餐饮', ['三餐', '零食']],
    ['transport', '交通', ['交通费', '八达通']], ['gifts', '人情往来', ['请客送礼', '发红包']], ['appearance', '个人形象', ['服饰', '护肤护理', '美妆']],
    ['home', '家居日用', ['家居家具', '日用品']], ['electronics', '电器数码', ['电器数码']], ['sports_health', '运动健康', ['运动', '健康']],
    ['leisure', '休闲娱乐', ['娱乐']], ['other', '其他', ['学习用品', '手续费', '其他']],
  ]
  const rows = [['年度', '预算分类', '预算金额', '实际支出', '剩余预算', '使用率']]
  const categoryNameById = new Map(categories.map((c) => [c.id, c.name]))
  const rateByCode = new Map(currencies.map((c) => [String(c.code).toUpperCase(), Number(c.rateToCny) || 0]))
  rateByCode.set('CNY', 1)
  Object.entries(budgetStore.annualBudgets || {}).sort(([a], [b]) => a.localeCompare(b)).forEach(([year, data]) =>
    [...mapping.map(([key, name, names]) => {
      const actual = transactions.filter((t) => t.type === 'expense' && String(t.date || t.month || '').slice(0, 4) === year && names.includes(categoryNameById.get(t.categoryId)))
        .reduce((sum, t) => sum + (Number(t.amount) || 0) * (rateByCode.get(String(t.currency || 'CNY').toUpperCase()) || 0), 0)
      const amount = Number(data.categories?.[key]) || 0
      return [year, name, amount, actual, amount - actual, amount ? actual / amount : 0]
    }), (() => {
      const names = new Set(mapping.flatMap(([, , list]) => list))
      const actual = transactions.filter((t) => t.type === 'expense' && String(t.date || t.month || '').slice(0, 4) === year && !names.has(categoryNameById.get(t.categoryId)))
        .reduce((sum, t) => sum + (Number(t.amount) || 0) * (rateByCode.get(String(t.currency || 'CNY').toUpperCase()) || 0), 0)
      const amount = Number(data.categories?.flexible) || 0
      return [year, '弹性预算', amount, actual, amount - actual, amount ? actual / amount : 0]
    })()].forEach((row) => rows.push(row))
  )
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), '年度预算')
  XLSX.writeFile(wb, filename || `预算数据-${new Date().toISOString().slice(0, 10)}.xlsx`)
}

function filterByScope(transactions, scope) {
  if (scope.mode === 'all') return [...transactions]
  if (scope.mode === 'year') {
    return transactions.filter((t) => t.month?.startsWith(String(scope.year)))
  }
  if (scope.mode === 'month') {
    return transactions.filter((t) => t.month === scope.month)
  }
  return transactions
}

