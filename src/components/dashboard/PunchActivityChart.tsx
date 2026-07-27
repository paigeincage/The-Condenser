interface Props {
  data: { week: string; count: number }[];
}

export function PunchActivityChart({ data }: Props) {
  const max = Math.max(...data.map((week) => week.count), 1);

  return (
    <div
      className="flex h-[72px] items-end gap-1.5 sm:gap-2"
      role="img"
      aria-label={data.map((week) => `${week.week}: ${week.count} items`).join(', ')}
    >
      {data.map((week, index) => {
        const isCurrent = index === data.length - 1;
        const height = week.count === 0 ? 4 : Math.max(10, (week.count / max) * 54);
        return (
          <div
            key={`${week.week}-${index}`}
            className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1"
            title={`${week.week}: ${week.count} items`}
          >
            <div
              className="w-full rounded-[5px_5px_2px_2px]"
              style={{
                height,
                backgroundColor: isCurrent
                  ? 'var(--accent-soft)'
                  : 'var(--chart-1)',
              }}
            />
            <span
              className={`truncate text-[0.5625rem] ${
                isCurrent
                  ? 'font-bold text-[var(--accent-soft)]'
                  : 'text-[var(--dash-text-2)]'
              }`}
            >
              {isCurrent ? 'now' : week.week}
            </span>
          </div>
        );
      })}
    </div>
  );
}
