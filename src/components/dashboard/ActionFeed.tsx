import { useNavigate } from 'react-router-dom';

interface FeedItem {
  id: string;
  projectId?: string;
  title: string;
  subtitle?: string;
  timestamp?: string;
  accent?: 'warn' | 'info' | 'success';
}

interface Props {
  title: string;
  icon?: React.ReactNode;
  items: FeedItem[];
  emptyLabel?: string;
}

export function ActionFeed({ title, icon, items, emptyLabel = 'Nothing here' }: Props) {
  const nav = useNavigate();

  return (
    <section className="rounded-[14px] border border-[var(--dash-border)] bg-[var(--dash-card)] px-4 py-3.5 shadow-sm lg:p-5">
      <div className="mb-2.5 flex items-center gap-2.5">
        {icon && (
          <div className="flex h-8 w-8 items-center justify-center rounded-[9px] bg-[var(--accent-tint)] text-[var(--accent-soft)] [&_svg]:h-4 [&_svg]:w-4">
            {icon}
          </div>
        )}
        <h2 className="text-[0.84375rem] font-bold text-[var(--dash-text)]">{title}</h2>
      </div>
      {items.length === 0 ? (
        <div className="py-6 text-center text-xs text-[var(--dash-text-2)]">
          {emptyLabel}
        </div>
      ) : (
        <ul className="divide-y divide-[var(--dash-border)]">
          {items.map((item) => {
            const dotColor =
              item.accent === 'warn'
                ? 'bg-[var(--dash-red)]'
                : item.accent === 'success'
                  ? 'bg-[var(--dash-green)]'
                  : 'bg-[var(--chart-1)]';
            const inner = (
              <>
                <span
                  className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${dotColor}`}
                  aria-hidden
                />
                <div className="min-w-0 flex-1">
                  <div className="break-words text-[0.8125rem] font-semibold leading-snug text-[var(--dash-text)]">
                    {item.title}
                  </div>
                  {item.subtitle && (
                    <div className="mt-0.5 break-words text-[0.71875rem] leading-relaxed text-[var(--dash-text-2)]">
                      {item.subtitle}
                    </div>
                  )}
                </div>
                {item.timestamp && (
                  <div className="shrink-0 rounded-md bg-[var(--dash-card-2)] px-1.5 py-0.5 text-[0.59375rem] font-bold uppercase tracking-wide text-[var(--dash-text-2)]">
                    {item.timestamp}
                  </div>
                )}
              </>
            );

            return (
              <li key={item.id}>
                {item.projectId ? (
                  <button
                    type="button"
                    onClick={() => nav(`/project/${item.projectId}`)}
                    className="flex min-h-12 w-full items-start gap-2.5 rounded-lg py-2.5 text-left transition-colors hover:bg-[var(--card-2)]"
                  >
                    {inner}
                  </button>
                ) : (
                  <div className="flex min-h-12 items-start gap-2.5 py-2.5">{inner}</div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
