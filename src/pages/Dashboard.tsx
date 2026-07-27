import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { getDashboard } from '../api/dashboard';
import { HeroMetric } from '../components/dashboard/HeroMetric';
import { StageBarChart } from '../components/dashboard/StageBarChart';
import { VelocityLineChart } from '../components/dashboard/VelocityLineChart';
import { PunchActivityChart } from '../components/dashboard/PunchActivityChart';
import { TradeResponseList } from '../components/dashboard/TradeResponseList';
import { ActionFeed } from '../components/dashboard/ActionFeed';
import { getDashboardWeekRange } from '../components/dashboard/weekRange';
import type { DashboardSummary } from '../types';

export function Dashboard() {
  const nav = useNavigate();
  const [data, setData] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    getDashboard()
      .then(setData)
      .catch(() => setError(true))
      .finally(() => setLoading(false));
  }, []);

  const retryDashboard = () => {
    setLoading(true);
    setError(false);
    getDashboard()
      .then(setData)
      .catch(() => setError(true))
      .finally(() => setLoading(false));
  };

  const weekRange = getDashboardWeekRange();
  const stageTotal =
    data?.stageData.reduce((total, stage) => total + stage.count, 0) ?? 0;

  return (
    <div className="dash-root -mx-[var(--shell-gutter)] min-h-dvh pb-16">
      <header className="border-b border-[var(--dash-border)] bg-[var(--dash-card)] px-[var(--shell-gutter)] pb-3.5 pt-[18px] lg:rounded-b-2xl lg:border-x">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <div className="min-w-[10rem] flex-1">
            <h1 className="text-[1.5rem] font-extrabold leading-tight tracking-[-0.02em] text-[var(--dash-text)] lg:text-[1.875rem]">
              Dashboard
            </h1>
            <p className="mt-1 truncate text-[0.8125rem] text-[var(--dash-text-2)]">
              All communities · this week
            </p>
          </div>
          <time
            dateTime={weekRange.dateTime}
            className="ml-auto shrink-0 whitespace-nowrap rounded-[10px] border border-[var(--dash-border)] bg-[var(--dash-card-2)] px-3 py-2 text-[0.78125rem] font-semibold text-[var(--dash-text)]"
          >
            {weekRange.label}
          </time>
        </div>
      </header>

      <div className="px-[var(--shell-gutter)] pt-4 lg:pt-6">
      {loading ? (
        <DashboardLoading />
      ) : error || !data ? (
        <div className="rounded-[14px] border border-[var(--dash-border)] bg-[var(--dash-card)] px-5 py-14 text-center shadow-sm">
          <div className="text-base font-bold text-[var(--dash-text)]">
            Couldn&apos;t load the dashboard
          </div>
          <div className="mt-1.5 text-xs text-[var(--dash-text-2)]">
            Check your connection and try again.
          </div>
          <button
            type="button"
            onClick={retryDashboard}
            className="mx-auto mt-4 rounded-xl border border-[var(--dash-border)] bg-[var(--dash-card-2)] px-4 py-2.5 text-sm font-semibold text-[var(--dash-text)]"
          >
            Try again
          </button>
        </div>
      ) : !data.hasProjects ? (
        <div className="rounded-[14px] border border-[var(--dash-border)] bg-[var(--dash-card)] px-6 py-14 text-center shadow-sm">
          <div className="text-lg font-extrabold text-[var(--dash-text)]">
            No homes yet
          </div>
          <div className="mx-auto mb-5 mt-1.5 max-w-sm text-sm text-[var(--dash-text-2)]">
            Your dashboard fills in as you add homes and punch lists. Add your first
            home to get started.
          </div>
          <button onClick={() => nav('/new')} className="app-btn-primary mx-auto">
            Add a home
          </button>
        </div>
      ) : (
        <div className="space-y-3 lg:space-y-5">
          <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4 lg:gap-4">
            <HeroMetric
              label="Open items"
              value={data.heroes.openItems ?? '—'}
              sublabel="Across all homes"
            />
            <HeroMetric
              label="Priority"
              value={data.heroes.priorityItems ?? '—'}
              sublabel="Hot and still open"
              tone="danger"
            />
            <HeroMetric
              label="Closed this wk"
              value={data.heroes.closedThisWeek ?? '—'}
              sublabel="Completed since Monday"
            />
            <HeroMetric
              label="Avg days open"
              value={
                typeof data.heroes.avgDaysOpen === 'number'
                  ? data.heroes.avgDaysOpen.toFixed(1)
                  : '—'
              }
              sublabel="Current open work"
            />
          </div>

          <div className="grid gap-3 lg:grid-cols-2 lg:gap-5">
            <ChartCard
              title="Homes by build stage"
              badge={stageTotal ? `${stageTotal} ${stageTotal === 1 ? 'home' : 'homes'}` : undefined}
            >
              {data.stageData.length ? (
                <StageBarChart data={data.stageData} />
              ) : (
                <EmptyChart label="Set a build stage on your homes to see this" />
              )}
            </ChartCard>

            <ChartCard
              title="Punch items closed / week"
              badge="Last 6 weeks"
            >
              <PunchActivityChart data={data.punchActivity} />
            </ChartCard>

            <ChartCard
              title="Busiest trades"
              subtitle="Open work across every home"
            >
              <TradeResponseList data={data.tradeLoad} />
            </ChartCard>

            <ChartCard
              title="Build velocity"
              subtitle="Average days from start to completion"
              badge="6 months"
            >
              {data.velocity.length ? (
                <VelocityLineChart data={data.velocity} />
              ) : (
                <EmptyChart label="Completed homes with start and finish dates will chart here" />
              )}
            </ChartCard>
          </div>

          <div className="grid gap-3 md:grid-cols-3 lg:gap-5">
            <ActionFeed
              title="Needs attention"
              items={data.needsAttention}
              emptyLabel="Nothing overdue — nice work"
            />
            <ActionFeed
              title="Upcoming closes"
              items={data.upcoming}
              emptyLabel="No closes scheduled"
            />
            <ActionFeed
              title="Recent activity"
              items={data.recentActivity}
              emptyLabel="No recent activity"
            />
          </div>
        </div>
      )}
      </div>
    </div>
  );
}

function DashboardLoading() {
  return (
    <div aria-label="Loading your dashboard" className="space-y-3">
      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        {[0, 1, 2, 3].map((item) => (
          <div
            key={item}
            className="h-[94px] animate-pulse rounded-[14px] border border-[var(--dash-border)] bg-[var(--dash-card)]"
          />
        ))}
      </div>
      <div className="h-44 animate-pulse rounded-[14px] border border-[var(--dash-border)] bg-[var(--dash-card)]" />
      <span className="sr-only">Loading your dashboard…</span>
    </div>
  );
}

function EmptyChart({ label }: { label: string }) {
  return (
    <div className="flex h-32 items-center justify-center px-6 text-center lg:h-40">
      <p className="text-xs text-[var(--dash-text-2)]">{label}</p>
    </div>
  );
}

function ChartCard({
  title,
  subtitle,
  badge,
  children,
}: {
  title: string;
  subtitle?: string;
  badge?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-[14px] border border-[var(--dash-border)] bg-[var(--dash-card)] px-4 py-3.5 shadow-sm lg:p-5">
      <div className="mb-2.5 flex items-start justify-between gap-3 lg:mb-4">
        <div className="min-w-0">
          <h2 className="truncate text-[0.84375rem] font-bold text-[var(--dash-text)]">
            {title}
          </h2>
          {subtitle && (
            <p className="mt-0.5 text-[0.71875rem] leading-relaxed text-[var(--dash-text-2)]">
              {subtitle}
            </p>
          )}
        </div>
        {badge && (
          <span className="shrink-0 text-[0.71875rem] font-semibold text-[var(--accent-soft)]">
            {badge}
          </span>
        )}
      </div>
      {children}
    </section>
  );
}
