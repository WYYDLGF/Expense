/**
 * 资产转账集成测试（针对真实 store 与 lib）。
 * 运行：npx esbuild scripts/check-asset-transfer.mjs --bundle --format=esm --platform=node
 *        --outfile=node_modules/.tmp/t.mjs "--alias:@=./src" && node node_modules/.tmp/t.mjs
 */

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100

// 在 store 模块初始化前提供 localStorage 桩
const mem = new Map()
globalThis.localStorage = {
  getItem: (k) => (mem.has(k) ? mem.get(k) : null),
  setItem: (k, v) => mem.set(k, String(v)),
  removeItem: (k) => mem.delete(k),
  clear: () => mem.clear(),
}

let pass = 0
let fail = 0
const t = (n, g, w) => {
  const a = JSON.stringify(g)
  const b = JSON.stringify(w)
  if (a === b) {
    pass++
    console.log('PASS', n)
  } else {
    fail++
    console.log('FAIL', n, '\n  got ', a, '\n  want', b)
  }
}

const uc = await import('@/store/useAssetChangeStore')
const asset = await import('@/store/useAssetStore')
const alloc = await import('@/store/useAllocationStore')
const pool = await import('@/store/usePoolStore')
const snap = await import('@/store/useSnapshotStore')
const { getAccountCurrentBalance } = await import('@/lib/assets')

const change = uc.default
const useAssetStore = asset.default
const useAllocationStore = alloc.default
const usePoolStore = pool.default

const T0 = Date.now() - 1000
const seed = ({ assets = [], allocations = [], pools = [] } = {}) => {
  usePoolStore.setState({ pools })
  useAssetStore.setState({ assets })
  useAllocationStore.setState({ allocations })
  snap.default.setState({ snapshots: [] })
  change.setState({ records: [] })
}

const acc = (id, name, currency, balance) => ({
  id, name, currency, balance,
  createdAt: T0, updatedAt: T0, meta: { balanceSyncedAt: T0 },
})
const poolDef = (id, name, currency = 'CNY') => ({ id, name, currency, archived: false, sortOrder: 0, createdAt: T0, updatedAt: T0 })
const balOf = (id) => {
  const a = useAssetStore.getState().assets.find((x) => x.id === id)
  return round2(getAccountCurrentBalance(a, snap.default.getState().snapshots, change.getState().records))
}
const allocOf = (accId, poolId) =>
  useAllocationStore.getState().allocations.find((al) => al.accountId === accId && al.poolId === poolId)?.amount ?? 0
const changes = () => change.getState().records
const DAILY = 3000
const Y3 = 3765.35
const ALI_TOTAL = DAILY + Y3

console.log('--- same-currency transfer, fully allocated source ---')
seed({
  assets: [acc('a', '支付宝', 'CNY', ALI_TOTAL), acc('b', '招行', 'CNY', 0)],
  pools: [poolDef('daily', '日常消费金'), poolDef('3y', '三年定期')],
  allocations: [
    { id: 'a-daily', accountId: 'a', poolId: 'daily', amount: DAILY, currency: 'CNY' },
    { id: 'a-3y', accountId: 'a', poolId: '3y', amount: Y3, currency: 'CNY' },
  ],
})
const r1 = change.getState().addTransfer({ fromAccountId: 'a', toAccountId: 'b', amount: 1000, rate: 1, date: '2026-09-15', note: '搬家资金' })
t('addTransfer ok', r1.ok, true)
const legs1 = changes().filter((c) => c.transferId)
t('two legs created', legs1.length, 2)
t('legs share transferId + type transfer', [legs1.every((l) => l.type === 'transfer'), new Set(legs1.map((l) => l.transferId)).size], [true, 1])
const out1 = legs1.find((l) => l.leg === 'out')
const in1 = legs1.find((l) => l.leg === 'in')
t('out -1000 / in +1000 (rate 1)', [out1.amount, in1.amount], [-1000, 1000])
t('source balance dropped to 5765.35', balOf('a'), 5765.35)
t('dest balance raised to 1000', balOf('b'), 1000)
t('leg amounts equal proportional split', round2(out1.pools.reduce((s, p) => s + Math.abs(p.amount), 0)), 1000)
const wd = DAILY / ALI_TOTAL
const w3 = Y3 / ALI_TOTAL
t('split follows source weights', [Math.round(out1.pools.find((p) => p.poolId === 'daily').amount * 100) / 100, Math.round(-1000 * wd * 100) / 100], [Math.round(-1000 * wd * 100) / 100, Math.round(-1000 * wd * 100) / 100])
t('pool totals unchanged (daily)', allocOf('a', 'daily') + allocOf('b', 'daily'), DAILY)
t('pool totals unchanged (3y)', allocOf('a', '3y') + allocOf('b', '3y'), Y3)
t('each account stays within its own balance', [round2(allocOf('a', 'daily') + allocOf('a', '3y')), balOf('a')], [5765.35, 5765.35])

console.log('--- updateTransfer: same direction, amount 1000 -> 600 ---')
const tid1 = legs1[0].transferId
const r1u = change.getState().updateTransfer(tid1, { fromAccountId: 'a', toAccountId: 'b', amount: 600, rate: 1, date: '2026-09-15', note: '改小' })
t('updateTransfer ok', r1u.ok, true)
t('records still two legs', changes().filter((c) => c.transferId === tid1).length, 2)
t('balances follow new amount', [balOf('a'), balOf('b')], [6165.35, 600])
t('pool totals preserved after update', [allocOf('a', 'daily') + allocOf('b', 'daily'), allocOf('a', '3y') + allocOf('b', '3y')], [DAILY, Y3])

console.log('--- updateTransfer: infeasible direction flip is rejected ---')
// 当前 b 池里只有本次转入的份额，不足以同时“退回原转账 + 反向转出”，应被逐池校验拦截
const r1f = change.getState().updateTransfer(tid1, { fromAccountId: 'b', toAccountId: 'a', amount: 500, rate: 1, date: '2026-09-15' })
t('infeasible flip rejected', r1f.ok, false)
t('state unchanged after reject', [balOf('a'), balOf('b')], [6165.35, 600])

console.log('--- removeTransfer rolls back ---')
const r2 = change.getState().removeTransfer(tid1)
t('removeTransfer ok', r2.ok, true)
t('records empty after removal', changes().length, 0)
t('balances restored', [balOf('a'), balOf('b')], [ALI_TOTAL, 0])
t('allocations restored', [allocOf('a', 'daily'), allocOf('a', '3y'), allocOf('b', 'daily'), allocOf('b', '3y')], [DAILY, Y3, 0, 0])

console.log('--- same account rejected ---')
t('same account rejected', change.getState().addTransfer({ fromAccountId: 'a', toAccountId: 'a', amount: 100, rate: 1, date: '2026-09-15' }).ok, false)

console.log('--- cross-currency transfer (HKD -> CNY, rate 0.92) ---')
seed({
  assets: [acc('hk', '汇丰', 'HKD', 10000), acc('cny', '招行', 'CNY', 0)],
  pools: [poolDef('s3', '三年目标金'), poolDef('w', '长期财富')],
  allocations: [
    { id: 'hk-s3', accountId: 'hk', poolId: 's3', amount: 4000, currency: 'HKD' },
    { id: 'hk-w', accountId: 'hk', poolId: 'w', amount: 6000, currency: 'HKD' },
  ],
})
const r3 = change.getState().addTransfer({ fromAccountId: 'hk', toAccountId: 'cny', amount: 1000, rate: 0.92, date: '2026-09-16', note: '换汇' })
t('cross-currency ok', r3.ok, true)
const in3 = changes().filter((c) => c.transferId && c.leg === 'in')[0]
t('dest converts via rate', in3.amount, 920)
t('source pays in its own currency', changes().filter((c) => c.transferId && c.leg === 'out')[0].amount, -1000)
t('balances fx-correct', [balOf('hk'), balOf('cny')], [9000, 920])
t('pool total (CNY) preserved', [round2(allocOf('hk', 's3') * 0.92 + allocOf('cny', 's3')), round2(allocOf('hk', 'w') * 0.92 + allocOf('cny', 'w'))], [3680, 5520])

console.log('--- removeRecord / updateRecord refuse transfer legs ---')
const legs3 = changes().filter((c) => c.transferId)
t('removeRecord blocks leg', change.getState().removeRecord(legs3[0].id).ok, false)
t('updateRecord blocks leg', change.getState().updateRecord(legs3[0].id, { amount: 1 }).ok, false)
t('pair survives serialize', JSON.parse(JSON.stringify(changes())).filter((c) => c.transferId).length, 2)

console.log('--- addRecords prospective regression (two records, second fully allocates) ---')
seed({
  assets: [acc('x', 'X', 'CNY', 0), acc('y', 'Y', 'CNY', 0)],
  pools: [poolDef('q', '应急')],
})
const r6 = change.getState().addRecords([
  { accountId: 'x', amount: 500, pools: [{ poolId: 'q', amount: 500 }], currency: 'CNY', date: '2026-09-18' },
  { accountId: 'y', amount: 700, pools: [{ poolId: 'q', amount: 700 }], currency: 'CNY', date: '2026-09-18' },
])
t('addRecords both accepted', r6.ok, true)
t('y balance reflects its own record', balOf('y'), 700)

console.log('--- destination with no source pools stays un-pooled both sides ---')
seed({
  assets: [acc('p', 'P', 'CNY', 500), acc('q', 'Q', 'CNY', 0)],
  pools: [poolDef('z', '池')],
})
const r7 = change.getState().addTransfer({ fromAccountId: 'p', toAccountId: 'q', amount: 120, rate: 1, date: '2026-09-19' })
t('un-pooled source transfer ok', r7.ok, true)
t('no pools on either leg', changes().map((c) => c.pools).every((p) => !p), true)
t('balances move', [balOf('p'), balOf('q')], [380, 120])

console.log('--- source without pools must NOT push phantom pools onto dest ---')
seed({
  assets: [acc('s1', 'S1', 'CNY', 1000), acc('s2', 'S2', 'CNY', 1000)],
  pools: [poolDef('g', 'G')],
  allocations: [{ id: 's2-g', accountId: 's2', poolId: 'g', amount: 1000, currency: 'CNY' }],
})
const r8 = change.getState().addTransfer({ fromAccountId: 's1', toAccountId: 's2', amount: 300, rate: 1, date: '2026-09-20' })
t('un-pooled source transfer ok', r8.ok, true)
t('dest pools untouched (no double allocation)', allocOf('s2', 'g'), 1000)
t('dest balance grew, slack stays unallocated', [balOf('s2'), round2(balOf('s2') - allocOf('s2', 'g'))], [1300, 300])

console.log('\n' + pass + ' passed, ' + fail + ' failed')
process.exit(fail ? 1 : 0)