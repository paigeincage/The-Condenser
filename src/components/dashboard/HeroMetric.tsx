interface Props {
  label: string;
  value: string | number;
  sublabel?: string;
  icon?: React.ReactNode;
  trend?: { direction: 'up' | 'down' | 'flat'; text: string };
  tone?: 'default' | 'danger';
}

export function HeroMetric({
  label,
  value,
  sublabel,
  icon,
  trend,
  tone = 'default',
}: Props) {
  const trendColor =
    trend?.direction === 'up'
      ? 'text-[var(--dash-green)]'
      : trend?.direction === 'down'
      ? 'text-[var(--dash-red)]'
      : 'text-[var(--dash-text-2)]';
  const trendIcon = trend?.direction === 'up' ? '↗' : trend?.direction === 'down' ? '↘' : '→';

  return (
    <section className="min-w-0 rounded-[14px] border border-[var(--dash-border)] bg-[var(--dash-card)] px-4 py-3.5 shadow-sm">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 truncate text-[0.6875rem] font-bold uppercase tracking-[0.06em] text-[var(--dash-text-2)]">
          {label}
        </div>
        {icon && (
          <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[var(--accent-tint)] text-[var(--accent-soft)] [&_svg]:h-3.5 [&_svg]:w-3.5">
            {icon}
          </div>
        )}
      </div>

      <div
        className={`mt-1 font-mono text-[1.75rem] font-semibold leading-none tabular-nums lg:text-[2rem] ${
          tone === 'danger' ? 'text-[var(--dash-red)]' : 'text-[var(--dash-text)]'
        }`}
      >
        {value}
      </div>

      <div className="mt-1.5 flex min-h-4 items-center gap-2">
        {sublabel && (
          <div className="truncate text-[0.71875rem] text-[var(--dash-text-2)]">
            {sublabel}
          </div>
        )}
        {trend && (
          <div className={`ml-auto flex shrink-0 items-center gap-1 text-[0.65625rem] font-bold ${trendColor}`}>
            <span>{trendIcon}</span>
            <span>{trend.text}</span>
          </div>
        )}
      </div>
    </section>
  );
}
