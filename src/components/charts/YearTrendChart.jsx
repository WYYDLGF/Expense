import {
  LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid,
  ResponsiveContainer, Legend,
} from 'recharts'
import { formatMoney } from '@/lib/format'
import { useTheme } from '@/hooks/useTheme'
import usePrivacyStore from '@/store/usePrivacyStore'

const CustomTooltip = ({ active, payload, label, hidden }) => {
  if (!active || !payload?.length) return null
  return (
    <div className="card !p-2 text-xs">
      <div className="font-medium mb-1">{label}</div>
      {payload.map((p) => (
        <div key={p.dataKey} className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full" style={{ backgroundColor: p.color }} />
          <span className="text-slate-500">{nameOf(p.dataKey)}：</span>
          <span className="font-semibold tabular-nums">{hidden ? '••••' : formatMoney(p.value)}</span>
        </div>
      ))}
    </div>
  )
}

const nameOf = (k) => ({ income: '收入', expense: '支出', balance: '结余' }[k] || k)

/**
 * 12 月度趋势图（收入 / 支出 / 结余 三条线）
 */
export const YearTrendChart = ({ data, height = 280 }) => {
  const { theme } = useTheme()
  const hidden = usePrivacyStore((s) => s.hidden)
  const isDark = theme === 'dark' ||
    (theme === 'system' && typeof window !== 'undefined' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches)
  const axisColor = isDark ? '#64748B' : '#94A3B8'
  const gridColor = isDark ? '#334155' : '#E2E8F0'

  return (
    <div style={{ width: '100%', height }}>
      <ResponsiveContainer>
        <LineChart data={data} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
          <XAxis
            dataKey="label"
            tick={{ fontSize: 11, fill: axisColor }}
            tickLine={false}
            axisLine={false}
          />
          <YAxis
            tick={{ fontSize: 11, fill: axisColor }}
            tickLine={false}
            axisLine={false}
            tickFormatter={(v) => (hidden ? '••' : v >= 1000 ? `${(v / 1000).toFixed(1)}k` : v)}
          />
          <Tooltip content={<CustomTooltip hidden={hidden} />} cursor={{ stroke: '#94A3B8', strokeDasharray: '3 3' }} />
          <Legend
            iconType="circle"
            wrapperStyle={{ fontSize: 12, paddingTop: 8 }}
            formatter={(v) => nameOf(v)}
          />
          <Line type="monotone" dataKey="income"  stroke="#5d9b67" strokeWidth={2} dot={{ r: 3 }} activeDot={{ r: 5 }} />
          <Line type="monotone" dataKey="expense" stroke="#d17a62" strokeWidth={2} dot={{ r: 3 }} activeDot={{ r: 5 }} />
          <Line type="monotone" dataKey="balance" stroke="#5c9489" strokeWidth={2} dot={{ r: 3 }} activeDot={{ r: 5 }} strokeDasharray="4 3" />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}

export default YearTrendChart
