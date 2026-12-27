import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Line,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'

const axis = { fontSize: 11, stroke: 'var(--chart-axis)', axisLine: false, tickLine: false }
const grid = <CartesianGrid vertical={false} stroke="var(--chart-grid)" />

export function Donut({ data, inner = 80 }: { data: { value: number; fill: string }[]; inner?: number }) {
  return (
    <div className="absolute inset-0 pointer-events-none" aria-hidden="true">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart margin={{ top: 0, left: 0, right: 0, bottom: 0 }} accessibilityLayer={false}>
          <Pie
            data={data}
            dataKey="value"
            startAngle={90}
            endAngle={-270}
            innerRadius={inner + '%'}
            outerRadius="100%"
            stroke="none"
            isAnimationActive={false}
          />
        </PieChart>
      </ResponsiveContainer>
    </div>
  )
}

export function RateFill({ value, color = 'var(--bar-color,#a98fce)' }: { value: number; color?: string }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart
        layout="vertical"
        data={[{ value: Math.max(0, Math.min(100, value)) }]}
        margin={{ top: 0, bottom: 0, left: 0, right: 0 }}
        barCategoryGap={0}
        accessibilityLayer={false}
      >
        <XAxis type="number" domain={[0, 100]} hide />
        <YAxis type="category" hide />
        <Bar dataKey="value" fill={color} radius={6} isAnimationActive={false} />
      </BarChart>
    </ResponsiveContainer>
  )
}

export function WeeklyTrend({
  data,
  field,
  title,
  percent = false,
  compare = false,
}: {
  data: object[]
  field: string
  title: string
  percent?: boolean
  compare?: boolean
}) {
  return (
    <ResponsiveContainer width="100%" height={176}>
      <ComposedChart data={data} margin={{ top: 10, right: 18, left: 0, bottom: 0 }} aria-label={title}>
        {grid}
        <XAxis
          {...axis}
          dataKey="week"
          minTickGap={15}
          tickFormatter={(v) => String(v).replace(/^\d{4}-/, '')}
        />
        <YAxis {...axis} width={45} domain={[0, percent ? 100 : 'auto']} unit={percent ? '%' : ''} />
        <Tooltip />
        {compare ? (
          <Area
            dataKey={field}
            name="提交次數"
            fill="#9875c5"
            fillOpacity={0.12}
            stroke="#9875c5"
            strokeWidth={2.5}
            dot={{ r: 3, fill: '#9875c5' }}
            isAnimationActive={false}
          />
        ) : (
          <Line
            dataKey={field}
            name={title}
            stroke="#9875c5"
            strokeWidth={2.5}
            unit={percent ? '%' : ''}
            isAnimationActive={false}
          />
        )}
        {compare && (
          <Line
            dataKey="new_passed"
            name="新增通過題目組合"
            stroke="#d595b1"
            strokeWidth={2.5}
            isAnimationActive={false}
          />
        )}
      </ComposedChart>
    </ResponsiveContainer>
  )
}

type Point = { x: number; y: number; fill: string; label: string }
export function Distribution({
  points,
  title,
  median,
}: {
  points: Point[]
  title: string
  median?: [number, number]
}) {
  return (
    <ResponsiveContainer width="100%" height={240}>
      <ScatterChart margin={{ top: 10, right: 20, left: 0, bottom: 0 }} aria-label={title}>
        {grid}
        <XAxis {...axis} type="number" dataKey="x" domain={[0, 100]} unit="%" />
        <YAxis
          {...axis}
          type="number"
          dataKey="y"
          width={44}
          domain={[0, median ? 'auto' : 100]}
          unit={median ? '' : '%'}
        />
        {median && <ReferenceLine x={median[0]} stroke="#ad96cd" strokeDasharray="5 3" />}
        {median && <ReferenceLine y={median[1]} stroke="#ad96cd" strokeDasharray="5 3" />}
        <Tooltip
          content={({ payload }) =>
            payload?.length ? (
              <div className="screen:p-2.5 screen:rounded-lg screen:bg-(--chart-tooltip) screen:border screen:border-(--chart-grid) screen:text-[12px]">
                {payload[0].payload.label}
              </div>
            ) : null
          }
        />
        <Scatter data={points} fillOpacity={0.76} isAnimationActive={false} />
      </ScatterChart>
    </ResponsiveContainer>
  )
}
