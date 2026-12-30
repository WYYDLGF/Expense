import { computePoolStats } from '@/lib/poolStats'

const pools = [
  { id:'daily', name:'日常消费金', currency:'CNY' },
  { id:'safety', name:'应急备用金', currency:'CNY' },
  { id:'3y', name:'三年定期', currency:'CNY' },
  { id:'old', name:'已归档池', currency:'CNY', archived:true },
]
const currencies = [
  { code:'CNY', symbol:'¥', decimals:2 },
  { code:'HKD', symbol:'HK$', decimals:2, rateToCny:0.92 },
]
const accounts = [
  { id:'ali', name:'支付宝CNY RLL', currency:'CNY', balance:0, meta:{balanceSyncedAt:9999} },
  { id:'wx',  name:'WeChatPayHK',    currency:'HKD', balance:0, meta:{balanceSyncedAt:9999} },
  { id:'gone',name:'已删除账户X',     currency:'CNY', balance:0, archived:true },
]
const allocations = [
  { accountId:'ali', poolId:'daily', amount:3000,    currency:'CNY' },
  { accountId:'ali', poolId:'3y',    amount:3765.35, currency:'CNY' },
  { accountId:'wx',  poolId:'3y',    amount:2173.91, currency:'HKD' },
  { accountId:'ali', poolId:'old',   amount:999,     currency:'CNY' },
]
let pass=0, fail=0
const t=(n,g,w)=>{const a=JSON.stringify(g),b=JSON.stringify(w);a===b?(pass++,console.log('PASS',n)):(fail++,console.log('FAIL',n,'\n  got ',a,'\n  want',b))}
const R=(o)=>({createdAt:9000,updatedAt:9000,...o})
const base={pools,allocations,accounts,currencies,snapshots:[],range:'all'}

console.log('--- empty state ---')
const empty = computePoolStats({pools,accounts,currencies,snapshots:[],range:'all',allocations:[],assetChanges:[]})
t('truly empty -> hasAny false', empty.hasAny, false)
t('truly empty -> no bars', [empty.netBar.length, empty.acctBar.length], [0,0])
const idle = computePoolStats({...base, assetChanges:[]})
t('allocations but no changes -> still shows pools', [idle.hasAny, idle.acctBar.length], [true,0])

console.log('--- reported case: 6765.35 unlinked change, manually allocated ---')
const r = computePoolStats({...base, assetChanges:[
  R({ id:'r1', accountId:'ali', amount:6765.35, date:'2026-09-10', currency:'CNY' }),
]})
t('no phantom 未关联', [r.unlinkedCount, r.netBar.some(b=>b.name==='未关联资产池')], [0,false])
t('ali spread 3000/3765.35', r.rows.filter(x=>x.poolId3||x.pool.id==='daily'||x.pool.id==='3y').map(x=>[x.name,x.net]),
   [['三年定期',3765.35],['日常消费金',3000]])
t('period net = 6765.35', r.totalNetCny, 6765.35)
t('account bar shows source', r.acctBar.map(x=>[x.name,x.value]), [['支付宝CNY RLL',6765.35]])
t('archived pool excluded', r.rows.some(x=>x.name==='已归档池'), false)

console.log('--- detail sums to net, accounts == pools ---')
r.rows.forEach(x=>t(`detail sums ${x.name}`, Math.round(x.detail.reduce((s,d)=>s+d.value,0)*100)/100, x.net))
t('account total == pool total', Math.round(r.acctBar.reduce((s,x)=>s+x.value,0)*100)/100, r.totalNetCny)

console.log('--- multi-account period ---')
const m = computePoolStats({...base, assetChanges:[
  R({ id:'a', accountId:'ali', amount:6765.35, date:'2026-09-10', currency:'CNY' }),
  R({ id:'b', accountId:'wx',  amount:1000, date:'2026-09-20', currency:'HKD', pools:[{poolId:'3y',amount:1000}] }),
]})
t('HKD converted to CNY (1000*0.92)', m.acctBar.find(x=>x.name==='WeChatPayHK').value, 920)
t('account totals match pools', Math.round(m.acctBar.reduce((s,x)=>s+x.value,0)*100)/100, m.totalNetCny)
m.rows.forEach(x=>t(`detail sums(m) ${x.name}`, Math.round(x.detail.reduce((s,d)=>s+d.value,0)*100)/100, x.net))
const y3 = m.rows.find(x=>x.name==='三年定期')
t('3y lists BOTH source accounts', y3.detail.map(d=>[d.name,d.value]),
   [['支付宝CNY RLL',3765.35],['WeChatPayHK',920]])

console.log('--- deleted account fallback ---')
const d = computePoolStats({...base, assetChanges:[
  R({ id:'c', accountId:'gone', amount:100, date:'2026-09-01', currency:'CNY' }),
]})
t('fallback name', d.acctBar.map(x=>[x.name,x.value]), [['已删除账户X',100]])
t('deleted acct -> unlinked', [d.unlinkedCount, d.unlinkedNet], [1,100])

console.log('--- no allocations -> genuinely unlinked ---')
const n = computePoolStats({pools,accounts:[accounts[0]],currencies,snapshots:[],range:'all',allocations:[],
  assetChanges:[R({id:'e',accountId:'ali',amount:500,date:'2026-09-01',currency:'CNY'})]})
t('stays unlinked', [n.unlinkedCount,n.unlinkedNet], [1,500])

console.log('--- period filtering ---')
const s = computePoolStats({...base, range:'month', ym:'2026-09', assetChanges:[
  R({id:'sep',accountId:'ali',amount:100,date:'2026-09-05',currency:'CNY'}),
  R({id:'aug',accountId:'ali',amount:999,date:'2026-08-05',currency:'CNY'}),
]})
t('only Sept counted', s.acctBar.map(x=>x.value), [100])

console.log('--- missing fx rate ---')
const mf = computePoolStats({...base, assetChanges:[
  R({id:'x',accountId:'ali',amount:100,date:'2026-09-05',currency:'XTS'}),
]})
t('missing rate counted', mf.missingCount, 1)
t('missing rate excluded from net', mf.totalNetCny, 0)

console.log('--- explicit split wins, remainder by composition ---')
const sp = computePoolStats({...base, assetChanges:[
  R({id:'f',accountId:'ali',amount:1000,date:'2026-09-05',currency:'CNY',pools:[{poolId:'daily',amount:600}]}),
]})
// explicit 600 -> daily; remainder 400 spreads by composition (daily 44.3436% / 3y 55.6564%)
t('daily = 600 + 177.37', sp.rows.find(x=>x.name==='日常消费金').net, 777.37)
t('3y = 222.63', sp.rows.find(x=>x.name==='三年定期').net, 222.63)
t('splits still total the record', Math.round(sp.totalNetCny*100)/100, 1000)
t('no unlinked', sp.unlinkedCount, 0)

console.log('--- zero-amount records skipped ---')
const z = computePoolStats({...base, assetChanges:[R({id:'z',accountId:'ali',amount:0,date:'2026-09-05',currency:'CNY'})]})
t('zero ignored', [z.changeCount,z.totalNetCny], [0,0])

console.log('\n'+pass+' passed, '+fail+' failed')
process.exit(fail?1:0)
