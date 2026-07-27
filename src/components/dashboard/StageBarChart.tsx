interface Props {
  data: { stage: string; count: number }[];
}

export function StageBarChart({ data }: Props) {
  const total = data.reduce((sum, stage) => sum + stage.count, 0);
  const colors = [
    'var(--chart-1)',
    'var(--text-2)',
    'var(--amber)',
    'var(--green)',
    'var(--red)',
    'var(--accent-soft)',
  ];

  return (
    <div>
      <div
        className="flex h-3.5 gap-0.5 overflow-hidden rounded-full bg-[var(--dash-card-2)]"
        role="img"
        aria-label={data
          .map((stage) => `${stage.stage}: ${stage.count}`)
          .join(', ')}
      >
        {data.map((stage, index) => (
          <div
            key={stage.stage}
            title={`${stage.stage}: ${stage.count}`}
            style={{
              width: `${total ? (stage.count / total) * 100 : 0}%`,
              backgroundColor: colors[index % colors.length],
            }}
          />
        ))}
      </div>
      <ul className="mt-2.5 flex flex-wrap gap-x-3 gap-y-2">
        {data.map((stage, index) => (
          <li
            key={stage.stage}
            className="flex items-center gap-1.5 text-[0.65625rem] text-[var(--dash-text-2)]"
          >
            <span
              className="h-2 w-2 rounded-sm"
              style={{ backgroundColor: colors[index % colors.length] }}
              aria-hidden
            />
            <span>{stage.stage}</span>
            <span className="font-mono font-semibold text-[var(--dash-text)]">
              {stage.count}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
