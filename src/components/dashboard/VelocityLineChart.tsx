import { AreaChart, Area, XAxis, YAxis, ResponsiveContainer, Tooltip, CartesianGrid } from 'recharts';

interface Props {
  data: { month: string; avgDays: number }[];
}

export function VelocityLineChart({ data }: Props) {
  const accent = 'var(--chart-1)';
  const text2 = 'var(--text-2)';
  const text = 'var(--text)';
  const cardBg = 'var(--card)';
  const border = 'var(--border)';
  const grid = 'var(--border)';
  const dotBg = 'var(--card)';
  const activeDotStroke = 'var(--bg)';

  return (
    <ResponsiveContainer width="100%" height={168}>
      <AreaChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -24 }}>
        <defs>
          <linearGradient id="velocityFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={accent} stopOpacity={0.35} />
            <stop offset="100%" stopColor={accent} stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid stroke={grid} strokeDasharray="3 3" vertical={false} />
        <XAxis dataKey="month" tick={{ fill: text2, fontSize: 10 }} axisLine={false} tickLine={false} />
        <YAxis tick={{ fill: text2, fontSize: 10 }} axisLine={false} tickLine={false} />
        <Tooltip
          contentStyle={{
            background: cardBg,
            border: `1.5px solid ${border}`,
            borderRadius: 10,
            fontSize: 12,
            color: text,
            padding: '8px 12px',
          }}
          labelStyle={{ color: text2, fontWeight: 600, marginBottom: 2 }}
          itemStyle={{ color: accent }}
          formatter={(v) => [`${v} days`, 'Avg build time']}
        />
        <Area
          type="monotone"
          dataKey="avgDays"
          stroke={accent}
          strokeWidth={2.5}
          fill="url(#velocityFill)"
          dot={{ r: 3, fill: dotBg, stroke: accent, strokeWidth: 2 }}
          activeDot={{ r: 5, fill: accent, stroke: activeDotStroke, strokeWidth: 2 }}
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}
