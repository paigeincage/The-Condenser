interface Trade {
  name: string;
  value: number;
  count: number;
}

interface Props {
  data: Trade[];
}

export function TradeResponseList({ data }: Props) {
  if (data.length === 0) {
    return (
      <div className="py-6 text-center text-xs text-[var(--dash-text-2)]">
        No open items — all caught up
      </div>
    );
  }
  const max = Math.max(...data.map((t) => t.value), 1);
  return (
    <ul className="space-y-2.5">
      {data.map((t) => {
        const widthPct = Math.max(8, (t.value / max) * 100);
        return (
          <li key={t.name} className="flex items-center gap-2.5">
            <div className="w-[72px] shrink-0 truncate text-[11.5px] text-[var(--dash-text-2)]">
              {t.name}
            </div>
            <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-[var(--dash-card-2)]">
              <div
                className="h-full rounded-full bg-[var(--chart-1)]"
                style={{ width: `${widthPct}%` }}
              />
            </div>
            <div
              className="w-7 shrink-0 text-right font-mono text-[11px] font-semibold text-[var(--dash-text)]"
              title={`${t.value} open items across ${t.count} ${t.count === 1 ? 'home' : 'homes'}`}
            >
              {t.value}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
