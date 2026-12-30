import {
  BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid,
  ResponsiveContainer, Cell,
} from 'recharts'
import { formatMoney } from '@/lib/format'
import { useTheme } from '@/hooks/useTheme'
import usePrivacyStore from '@/store/usePrivacyStore'

const CustomTooltip = ({ active, payload, hidden }) => {
  if (!active || !payload?.length) return null
  const p = payload[0]
  const total = p.payload.total
  return (
    <div className="card !p-2 text-xs">
      <div className="font-medium mb-1">{p.payload.name}</div>
      <div className="tabular-nums font-semibold">{hidden ? '••••' : formatMoney(p.value)}</div>
      {total > 0 && (
        <div className="text-slate-500">占比 {((p.value / total) * 100).toFixed(1)}%</div>
      )}
    </div>
  )
}

const intFormat = (v) => `¥${Math.round(Number(v)).toLocaleString('zh-CN')}`

export const CategoryBarChart = ({ data, total, height }) => {
  const { theme } = useTheme()
  const hidden = usePrivacyStore((s) => s.hidden)
  const isDark = theme === 'dark' || (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches)
  const axisColor = isDark ? '#64748B' : '#94A3B8'
  const gridColor = isDark ? '#334155' : '#E2E8F0'

  if (!data.length) {
    return (
      <div className="h-40 flex items-center justify-center text-sm text-slate-400">
        暂无数据
      </div>
    )
  }

  const chartData = data.map((d) => ({ ...d, total }))
  const barCount = chartData.length
  const dynamicHeight = height || Math.max(200, Math.min(480, barCount * 32 + 24))

  const renderLabel = (props) => {
    const { x, y, width, height: barH, value } = props
    return (
      <text
        x={x + width + 8}
        y={y + barH / 2}
        fill="#64748B"
        textAnchor="start"
        dominantBaseline="central"
        style={{ fontSize: 12, fontWeight: 600 }}
      >
        {hidden ? '••••' : intFormat(value)}
      </text>
    )
  }

  return (
    <div style={{ width: '100%', height: dynamicHeight }}>
      <ResponsiveContainer>
        <BarChart
          data={chartData}
          layout="vertical"
          margin={{ top: 8, right: 80, left: 4, bottom: 4 }}
          barCategoryGap={6}
        >
          <CartesianGrid strokeDasharray="3 3" stroke={gridColor} horizontal={false} />
          <XAxis
            type="number"
            tick={{ fontSize: 12, fill: axisColor }}
            tickLine={false}
            axisLine={false}
            tickFormatter={(v) => (hidden ? '••' : v >= 1000 ? `${(v / 1000).toFixed(1)}k` : v)}
          />
          <YAxis
            type="category"
            dataKey="name"
            tick={{ fontSize: 12, fill: axisColor }}
            tickLine={false}
            axisLine={false}
            width={120}
            interval={0}
            tickMargin={6}
          />
          <Tooltip content={<CustomTooltip hidden={hidden} />} cursor={{ fill: isDark ? '#1e293b' : '#f1f5f9' }} />
          <Bar dataKey="value" radius={[0, 6, 6, 0]} maxBarSize={24} label={renderLabel}>
            {chartData.map((entry, i) => (
              <Cell key={i} fill={entry.color} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

export default CategoryBarChart
