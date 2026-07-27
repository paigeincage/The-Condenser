import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { getDashboard } from '../api/dashboard';
import { useProfile } from '../hooks/useProfile';
import { HeroMetric } from '../components/dashboard/HeroMetric';
import { StageBarChart } from '../components/dashboard/StageBarChart';
import { VelocityLineChart } from '../components/dashboard/VelocityLineChart';
import { PunchActivityChart } from '../components/dashboard/PunchActivityChart';
import { TradeResponseList } from '../components/dashboard/TradeResponseList';
import { ActionFeed } from '../components/dashboard/ActionFeed';
import type { DashboardSummary } from '../types';

// Icon set — simple inline SVGs
const IconHome = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2z" />
    <path d="M9 22V12h6v10" />
  </svg>
);
const IconCheck = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M20 6L9 17l-5-5" />
  </svg>
);
const IconCalendar = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3" y="4" width="18" height="18" rx="2" />
    <path d="M16 2v4M8 2v4M3 10h18" />
  </svg>
);
const IconZap = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
  </svg>
);
const IconChart = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M3 3v18h18" />
    <path d="M7 16l4-4 4 4 5-8" />
  </svg>
);
const IconActivity = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M22 12h-4l-3 9L9 3l-3 9H2" />
  </svg>
);
const IconClock = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="10" />
    <path d="M12 6v6l4 2" />
  </svg>
);
const IconAlert = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
    <path d="M12 9v4M12 17h.01" />
  </svg>
);
const IconFlag = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z" />
    <line x1="4" y1="22" x2="4" y2="15" />
  </svg>
);
const IconPulse = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M3 12h4l3-9 4 18 3-9h4" />
  </svg>
);

export function Dashboard() {
  const profile = useProfile();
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

  const monthShort = new Date().toLocaleDateString('en-US', { month: 'short' });
  const stageTotal =
    data?.stageData.reduce((total, stage) => total + stage.count, 0) ?? 0;

  return (
    <div className="dash-root -mx-[var(--shell-gutter)] min-h-dvh pb-16">
      <header className="border-b border-[var(--dash-border)] bg-[var(--dash-card)] px-[var(--shell-gutter)] py-4 lg:rounded-b-2xl lg:border-x">
        <div className="flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-[24px] font-extrabold leading-tight tracking-[-0.02em] text-[var(--dash-text)] lg:text-[30px]">
              Dashboard
            </h1>
            <p className="mt-1 truncate text-[12.5px] text-[var(--dash-text-2)]">
              {profile.firstName ? `${profile.firstName}'s homes` : 'All homes'} · live overview
            </p>
          </div>
          <time
            dateTime={new Date().toISOString()}
            className="shrink-0 rounded-[10px] border border-[var(--dash-border)] bg-[var(--dash-card-2)] px-3 py-2 text-[12px] font-semibold text-[var(--dash-text)]"
          >
            {new Date().toLocaleDateString('en-US', {
              month: 'short',
              day: 'numeric',
            })}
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
              label="Active Homes"
              value={data.heroes.activeHomes}
              sublabel="Under management"
              icon={<IconHome />}
            />
            <HeroMetric
              label={`Completed · ${monthShort}`}
              value={data.heroes.completedThisMonth}
              sublabel="This month"
              icon={<IconCheck />}
            />
            <HeroMetric
              label="Completed · Quarter"
              value={data.heroes.completedThisQuarter}
              sublabel="Current quarter"
              icon={<IconCalendar />}
            />
            <HeroMetric
              label="Avg Build Days"
              value={data.heroes.avgBuildDays ?? '—'}
              sublabel="Start to complete"
              icon={<IconZap />}
            />
          </div>

          <div className="grid gap-3 lg:grid-cols-2 lg:gap-5">
            <ChartCard
              title="Homes by build stage"
              icon={<IconChart />}
              badge={stageTotal ? `${stageTotal} ${stageTotal === 1 ? 'home' : 'homes'}` : undefined}
            >
              {data.stageData.length ? (
                <StageBarChart data={data.stageData} />
              ) : (
                <EmptyChart label="Set a build stage on your homes to see this" />
              )}
            </ChartCard>

            <ChartCard
              title="Punch items added / week"
              icon={<IconPulse />}
              badge="Last 8 weeks"
            >
              <PunchActivityChart data={data.punchActivity} />
            </ChartCard>

            <ChartCard
              title="Busiest trades"
              subtitle="Open work across every home"
              icon={<IconClock />}
            >
              <TradeResponseList data={data.tradeLoad} />
            </ChartCard>

            <ChartCard
              title="Build velocity"
              subtitle="Average days from start to completion"
              icon={<IconActivity />}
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
              icon={<IconAlert />}
              items={data.needsAttention}
              emptyLabel="Nothing overdue — nice work"
            />
            <ActionFeed
              title="Upcoming closes"
              icon={<IconFlag />}
              items={data.upcoming}
              emptyLabel="No closes scheduled"
            />
            <ActionFeed
              title="Recent activity"
              icon={<IconPulse />}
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
            className="h-[112px] animate-pulse rounded-[14px] border border-[var(--dash-border)] bg-[var(--dash-card)]"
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
  icon,
  badge,
  children,
}: {
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  badge?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-[14px] border border-[var(--dash-border)] bg-[var(--dash-card)] p-3.5 shadow-sm lg:p-5">
      <div className="mb-3 flex items-start justify-between gap-3 lg:mb-4">
        <div className="flex min-w-0 items-start gap-2.5">
          {icon && (
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px] bg-[var(--accent-tint)] text-[var(--accent-soft)]">
              {icon}
            </div>
          )}
          <div className="min-w-0">
            <h2 className="truncate text-[13.5px] font-bold text-[var(--dash-text)]">
              {title}
            </h2>
            {subtitle && (
              <p className="mt-0.5 text-[11.5px] leading-relaxed text-[var(--dash-text-2)]">
                {subtitle}
              </p>
            )}
          </div>
        </div>
        {badge && (
          <span className="shrink-0 text-[11.5px] font-semibold text-[var(--accent-soft)]">
            {badge}
          </span>
        )}
      </div>
      {children}
    </section>
  );
}
