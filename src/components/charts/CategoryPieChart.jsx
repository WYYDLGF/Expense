import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer, Legend } from 'recharts'
import { formatMoney } from '@/lib/format'
import { useTheme } from '@/hooks/useTheme'
import usePrivacyStore from '@/store/usePrivacyStore'

const RADIAN = Math.PI / 180

const CustomTooltip = ({ active, payload, hidden }) => {
  if (!active || !payload?.length) return null
  const p = payload[0]
  return (
    <div className="card !p-2 text-xs">
      <div className="font-medium mb-1">{p.name}</div>
      <div className="tabular-nums font-semibold">{hidden ? '••••' : formatMoney(p.value)}</div>
      <div className="text-slate-500">占比 {p.payload.share}%</div>
    </div>
  )
}

/**
 * 在占比前 5 的扇形外部直接标记百分比（带引线）
 */
const renderTopLabel = (props) => {
  const { cx, cy, midAngle, outerRadius, percent, index, fill } = props
  if (index >= 5) return null
  if (percent < 0.03) return null

  const cosA = Math.cos(-midAngle * RADIAN)
  const sinA = Math.sin(-midAngle * RADIAN)
  const sx = cx + outerRadius * cosA
  const sy = cy + outerRadius * sinA
  const ex = cx + (outerRadius + 8) * cosA
  const ey = cy + (outerRadius + 8) * sinA
  const tx = ex + 4 * cosA
  const ty = ey + 4 * sinA
  const textAnchor = cosA >= 0 ? 'start' : 'end'
  const text = `${(percent * 100).toFixed(1)}%`

  return (
    <g style={{ pointerEvents: 'none' }}>
      <line x1={sx} y1={sy} x2={ex} y2={ey} stroke={fill} strokeWidth={1} opacity={0.6} />
      <text
        x={tx}
        y={ty}
        fill={fill}
        textAnchor={textAnchor}
        dominantBaseline="central"
        style={{ fontSize: 11, fontWeight: 600 }}
      >
        {text}
      </text>
    </g>
  )
}

export const CategoryPieChart = ({ data, height = 260, topN = 5 }) => {
  const { theme } = useTheme()
  const hidden = usePrivacyStore((s) => s.hidden)
  const isDark = theme === 'dark' || (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches)
  const textColor = isDark ? '#cbd5e1' : '#475569'

  if (!data.length) {
    return (
      <div className="h-40 flex items-center justify-center text-sm text-slate-400">
        暂无数据
      </div>
    )
  }

  return (
    <div style={{ width: '100%', height }}>
      <ResponsiveContainer>
        <PieChart margin={{ top: 8, right: 24, bottom: 0, left: 24 }}>
          <Pie
            data={data}
            dataKey="value"
            nameKey="name"
            innerRadius="52%"
            outerRadius="78%"
            paddingAngle={2}
            stroke="none"
            label={(p) => renderTopLabel({ ...p, _topN: topN })}
            labelLine={false}
            isAnimationActive={false}
          >
            {data.map((entry, i) => (
              <Cell key={i} fill={entry.color} />
            ))}
          </Pie>
          <Tooltip content={<CustomTooltip hidden={hidden} />} />
          <Legend
            verticalAlign="bottom"
            iconType="circle"
            wrapperStyle={{ fontSize: 12, color: textColor }}
            formatter={(v) => v}
          />
        </PieChart>
      </ResponsiveContainer>
    </div>
  )
}

export default CategoryPieChart
