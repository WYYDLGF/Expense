import { allocationWeights } from './pools'

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100

/**
 * 把一笔带符号金额按权重拆到多个池（末项吸收舍入误差）。
 * 返回 [{ poolId, amount }]，amount 为带符号值。
 */
export const splitByWeights = (weights, signedAmount) => {
  if (!weights || !weights.length) return []
  let assigned = 0
  return weights.map((w, i) => {
    const value = i === weights.length - 1 ? round2(signedAmount - assigned) : round2(signedAmount * w.weight)
    assigned = round2(assigned + value)
    return { poolId: w.poolId, amount: value }
  })
}

/** 池拆份合计（绝对值）是否与目标金额一致（对账用） */
export const sumPoolAbs = (pools) => round2((pools || []).reduce((s, p) => s + Math.abs(Number(p.amount) || 0), 0))

/**
 * 转账方向货币换算：
 * rate = 单位源币种可兑换的目标币种数（同币种恒为 1）。
 * 返回 { outAmount（负，源币种）, inAmount（正，目标币种） }。
 */
export const transferAmounts = (amount, rate) => {
  const x = round2(Math.abs(Number(amount) || 0))
  const r = Number(rate) > 0 ? Number(rate) : 1
  return { outAmount: -x, inAmount: round2(x * r) }
}

/**
 * 按源账户现有池分配占比，构建转账两条腿的池归属（不含记录其他字段）：
 * 源腿扣减自有池，目标腿镜像到同一批池 —— 池的合计总额保持不变。
 * fromPoolWeights 由调用方通过 allocationWeights(...) 提供（key 为 poolId）。
 */
export const transferPoolSplits = (fromPoolWeights, outAmount, inAmount) => {
  const weights = fromPoolWeights || []
  return {
    outPools: splitByWeights(weights, outAmount),
    inPools: splitByWeights(weights, inAmount),
  }
}

/**
 * 根据手动指定的 poolSpec 构建池分配（源腿用 poolSpec 的负值，目标腿镜像正值）。
 * poolSpec: [{ poolId, amount }] 已归一化，amount 为负值（源腿视角）。
 */
export const transferPoolSplitsFromSpec = (poolSpec, outAmount, inAmount) => {
  const outPools = (poolSpec || []).map((p) => ({ poolId: p.poolId, amount: p.amount }))
  const inPools = (poolSpec || []).map((p) => ({ poolId: p.poolId, amount: Math.abs(p.amount) }))
  return { outPools, inPools }
}

/**
 * 计算目标账户对源账户的汇率：targetToCny / sourceToCny；
 * 任一币种无换算率时返回 null（由调用方要求用户手动填写）。
 */
export const impliedRate = (sourceCurrency, targetCurrency, rateToCnyOf) => {
  const src = Number(rateToCnyOf(String(sourceCurrency).toUpperCase()))
  const tgt = Number(rateToCnyOf(String(targetCurrency).toUpperCase()))
  if (!(src > 0) || !(tgt > 0)) return null
  return round2(tgt / src)
}

/**
 * 转账完整预览（纯函数，只做推算不改数据）：
 * 输入账户/分配/汇率，输出两条腿的池分配与金额，供 store 落库与 UI 预览共用。
 * records 为「落库后的记录全集」，用于校验源/目标账户在转账后仍不超分配。
 * poolSpec 可选：手动指定的池分配 [{ poolId, amount }]，amount 为负值（源腿视角）。
 *   传入时忽略自动权重，直接用 poolSpec；不传时按源账户现有分配占比自动镜像。
 */
export const buildTransferProjection = ({
  fromAccountId,
  toAccountId,
  amount,
  rate,
  pools = [],
  allocations = [],
  sourcePoolIds = [],
  poolSpec,
}) => {
  const { outAmount, inAmount } = transferAmounts(amount, rate)
  let outPools, inPools, weights
  if (poolSpec && poolSpec.length) {
    ;({ outPools, inPools } = transferPoolSplitsFromSpec(poolSpec, outAmount, inAmount))
    weights = []
  } else {
    weights = allocationWeights(fromAccountId, allocations, sourcePoolIds)
    ;({ outPools, inPools } = transferPoolSplits(weights, outAmount, inAmount))
  }
  return {
    fromAccountId,
    toAccountId,
    fromPoolWeights: weights,
    outAmount,
    inAmount,
    outPools,
    inPools,
    poolMirrored: weights.length > 0,
  }
}

export { allocationWeights }