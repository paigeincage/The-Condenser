interface Props {
  label: string;
  value: string | number;
  sublabel?: string;
  icon?: React.ReactNode;
  trend?: { direction: 'up' | 'down' | 'flat'; text: string };
}

export function HeroMetric({ label, value, sublabel, icon, trend }: Props) {
  const trendColor =
    trend?.direction === 'up'
      ? 'text-[var(--dash-green)]'
      : trend?.direction === 'down'
      ? 'text-[var(--dash-red)]'
      : 'text-[var(--dash-text-2)]';
  const trendIcon = trend?.direction === 'up' ? '↗' : trend?.direction === 'down' ? '↘' : '→';

  return (
    <section className="min-w-0 rounded-[14px] border border-[var(--dash-border)] bg-[var(--dash-card)] px-3.5 py-3 shadow-sm lg:px-4 lg:py-3.5">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 truncate text-[10.5px] font-bold uppercase tracking-[0.06em] text-[var(--dash-text-2)]">
          {label}
        </div>
        {icon && (
          <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[var(--accent-tint)] text-[var(--accent-soft)] [&_svg]:h-3.5 [&_svg]:w-3.5">
            {icon}
          </div>
        )}
      </div>

      <div className="mt-1 font-mono text-[28px] font-semibold leading-none tabular-nums text-[var(--dash-text)] lg:text-[32px]">
        {value}
      </div>

      <div className="mt-1.5 flex min-h-4 items-center gap-2">
        {sublabel && (
          <div className="truncate text-[10.5px] text-[var(--dash-text-2)]">
            {sublabel}
          </div>
        )}
        {trend && (
          <div className={`ml-auto flex shrink-0 items-center gap-1 text-[10.5px] font-bold ${trendColor}`}>
            <span>{trendIcon}</span>
            <span>{trend.text}</span>
          </div>
        )}
      </div>
    </section>
  );
}
