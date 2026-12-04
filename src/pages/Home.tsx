import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  BarChart3,
  BookOpen,
  Building2,
  CalendarClock,
  ChevronRight,
  ClipboardCheck,
  Clock,
  FilePlus,
  Mail,
  MapPin,
  MessageSquare,
  RefreshCw,
} from 'lucide-react';
import { listCommunications } from '../api/communications';
import { listItems } from '../api/items';
import { listProjects } from '../api/projects';
import { useProfile } from '../hooks/useProfile';
import { useAuth } from '../stores/auth';
import type { CommunicationLog, Project, PunchItem } from '../types';
import { isDueTodayItem, isOpenItem, isOverdueItem, isStaleItem } from '../utils/duplicates';

export function Home() {
  const nav = useNavigate();
  const profile = useProfile();
  const authUser = useAuth((s) => s.user);
  const [projects, setProjects] = useState<Project[]>([]);
  const [items, setItems] = useState<PunchItem[]>([]);
  const [comms, setComms] = useState<CommunicationLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  const loadAll = async () => {
    setLoading(true);
    setLoadError(false);
    try {
      const [projRes, itemsRes, commRes] = await Promise.all([
        listProjects(),
        listItems().catch(() => ({ items: [] as PunchItem[] })),
        listCommunications({ limit: 5 }).catch(() => ({
          communications: [] as CommunicationLog[],
        })),
      ]);
      setProjects(projRes.projects);
      setItems(itemsRes.items);
      setComms(commRes.communications);
    } catch {
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
  }, []);

  const activeSites = useMemo(
    () => projects.filter((p) => p.status !== 'archived' && p.stage !== 'Complete'),
    [projects],
  );
  const openItems = useMemo(() => items.filter(isOpenItem), [items]);
  const overdueItems = useMemo(() => openItems.filter((i) => isOverdueItem(i)), [openItems]);
  const dueTodayItems = useMemo(() => openItems.filter((i) => isDueTodayItem(i)), [openItems]);
  const staleItems = useMemo(() => openItems.filter((i) => isStaleItem(i)), [openItems]);
  const pendingEtaItems = useMemo(
    () => openItems.filter((i) => i.etaStatus === 'requested'),
    [openItems],
  );

  const priorityActionItems = useMemo(() => {
    const seen = new Set<string>();
    const list: { item: PunchItem; reason: string; tone: 'red' | 'amber' }[] = [];
    for (const item of overdueItems) {
      if (seen.has(item.id)) continue;
      seen.add(item.id);
      list.push({ item, reason: `Overdue (${item.dueDate})`, tone: 'red' });
    }
    for (const item of dueTodayItems) {
      if (seen.has(item.id)) continue;
      seen.add(item.id);
      list.push({ item, reason: 'Due today', tone: 'amber' });
    }
    for (const item of openItems.filter((i) => i.priority === 'hot')) {
      if (seen.has(item.id)) continue;
      seen.add(item.id);
      list.push({ item, reason: 'Hot priority', tone: 'red' });
    }
    for (const item of staleItems) {
      if (seen.has(item.id)) continue;
      seen.add(item.id);
      list.push({ item, reason: 'Open >72h', tone: 'amber' });
    }
    return list.slice(0, 8);
  }, [dueTodayItems, openItems, overdueItems, staleItems]);

  const now = new Date();
  const greeting =
    now.getHours() < 12
      ? 'Good morning'
      : now.getHours() < 17
        ? 'Good afternoon'
        : 'Good evening';
  const displayFirst =
    profile.firstName || authUser?.name?.split(/\s+/)[0] || '';
  const initials =
    (
      `${profile.firstName.charAt(0)}${profile.lastName.charAt(0)}` ||
      authUser?.name
        ?.split(/\s+/)
        .map((n) => n[0])
        .join('') ||
      'CM'
    )
      .slice(0, 2)
      .toUpperCase();

  return (
    <div className="mx-auto max-w-[980px] pb-8">
      <header className="-mx-[var(--shell-gutter)] border-b border-[var(--border)] bg-[var(--card)] px-[var(--shell-gutter)] pb-4 pt-[18px] sm:mx-0 sm:mt-4 sm:rounded-2xl sm:border sm:px-5 animate-fade-up">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="truncate text-[1.5rem] font-extrabold leading-tight tracking-[-0.02em] text-[var(--text)]">
              {greeting}
              {displayFirst ? `, ${displayFirst}` : ''}
            </h1>
            <p className="mt-1 text-[0.8125rem] text-[var(--text-2)]">
              {now.toLocaleDateString('en-US', {
                weekday: 'short',
                month: 'short',
                day: 'numeric',
              })}
              {!loading && !loadError && (
                <>
                  {' · '}
                  {activeSites.length} active {activeSites.length === 1 ? 'site' : 'sites'}
                  {' · '}
                  <span
                    className={
                      openItems.length > 0
                        ? 'font-semibold text-[var(--red)]'
                        : 'font-semibold text-[var(--green)]'
                    }
                  >
                    {openItems.length} open {openItems.length === 1 ? 'item' : 'items'}
                  </span>
                </>
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={() => nav('/me')}
            aria-label="Open profile and settings"
            className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[var(--accent)] text-sm font-bold text-white"
          >
            {profile.photoDataUrl ? (
              <img src={profile.photoDataUrl} alt="" className="h-full w-full object-cover" />
            ) : (
              initials
            )}
          </button>
        </div>

        {/* Daily KPI strip */}
        {!loading && !loadError && (
          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <StatPill
              label="Overdue"
              value={overdueItems.length}
              tone={overdueItems.length > 0 ? 'red' : 'neutral'}
              onClick={() => nav('/punch?filter=overdue')}
            />
            <StatPill
              label="Stale (>72h)"
              value={staleItems.length}
              tone={staleItems.length > 0 ? 'amber' : 'neutral'}
              onClick={() => nav('/punch?filter=stale')}
            />
            <StatPill
              label="ETAs Waiting"
              value={pendingEtaItems.length}
              tone={pendingEtaItems.length > 0 ? 'amber' : 'neutral'}
              onClick={() => nav('/punch?filter=eta')}
            />
            <StatPill
              label="Active Sites"
              value={activeSites.length}
              tone="neutral"
              onClick={() => nav('/sites')}
            />
          </div>
        )}
      </header>

      <div className="space-y-5 pt-4">
        {/* Quick Field Actions — zero coming-soon stubs */}
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <button
            type="button"
            onClick={() => nav('/new')}
            className="col-span-2 flex min-h-[64px] items-center gap-3.5 rounded-[14px] border border-[var(--accent)] bg-[var(--accent)] px-4 py-3 text-left text-white shadow-sm transition-colors hover:bg-[var(--accent-hover)]"
          >
            <FilePlus size={22} strokeWidth={1.9} className="shrink-0" />
            <div className="min-w-0 flex-1">
              <div className="text-base font-bold leading-tight">New Site / Import</div>
              <div className="mt-0.5 text-xs text-white/80">
                Drop inspection PDF, ZIP, Excel, or start walking
              </div>
            </div>
            <ChevronRight size={17} className="shrink-0 text-white/80" />
          </button>
          <QuickTile
            icon={<ClipboardCheck size={19} />}
            title="All Punch"
            subtitle="Cross-site queue"
            onClick={() => nav('/punch')}
          />
          <QuickTile
            icon={<BarChart3 size={19} />}
            title="Analytics"
            subtitle="Velocity & overdue"
            onClick={() => nav('/dashboard')}
          />
        </div>

        {loadError ? (
          <div className="rounded-[14px] border border-[var(--border)] bg-[var(--card)] px-5 py-8 text-center shadow-sm">
            <p className="text-sm font-semibold text-[var(--text)]">
              Couldn&apos;t load today&apos;s sites
            </p>
            <p className="mt-1 text-xs text-[var(--text-2)]">
              Check your connection and try again.
            </p>
            <button
              type="button"
              onClick={() => void loadAll()}
              className="mx-auto mt-4 flex min-h-11 items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--card-2)] px-4 text-sm font-semibold text-[var(--text)]"
            >
              <RefreshCw size={15} />
              Try again
            </button>
          </div>
        ) : (
          <div className="grid gap-5 lg:grid-cols-12">
            {/* Needs Action Today */}
            <section className="lg:col-span-7">
              <div className="mb-2 flex items-center justify-between px-0.5">
                <h2 className="text-[0.6875rem] font-bold uppercase tracking-[0.08em] text-[var(--text-2)]">
                  Needs Action Today
                </h2>
                <button
                  type="button"
                  onClick={() => nav('/punch')}
                  className="text-xs font-semibold text-[var(--accent)]"
                >
                  Open Punch Queue →
                </button>
              </div>
              {loading ? (
                <div className="h-36 animate-pulse rounded-[14px] border border-[var(--border)] bg-[var(--card)]" />
              ) : priorityActionItems.length === 0 ? (
                <div className="rounded-[14px] border border-[var(--border)] bg-[var(--card)] px-5 py-8 text-center">
                  <p className="text-sm font-semibold text-[var(--text)]">
                    Nothing overdue or urgent today
                  </p>
                  <p className="mt-1 text-xs text-[var(--text-2)]">
                    Add a site or import an inspection report to start tracking punch items.
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  {priorityActionItems.map(({ item, reason, tone }) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => nav(`/project/${item.projectId}`)}
                      className="flex w-full items-start gap-3 rounded-[14px] border border-[var(--border)] bg-[var(--card)] p-3.5 text-left shadow-sm transition-colors hover:border-[var(--accent)]"
                    >
                      <div
                        className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                          tone === 'red'
                            ? 'bg-[var(--red)]/10 text-[var(--red)]'
                            : 'bg-[var(--status-wip-bg)] text-[var(--amber)]'
                        }`}
                      >
                        {tone === 'red' ? <AlertTriangle size={15} /> : <Clock size={15} />}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-semibold leading-snug text-[var(--text)]">
                          {item.text}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--text-2)]">
                          <span className="font-semibold text-[var(--accent)]">{item.trade}</span>
                          {item.project?.address && (
                            <span className="inline-flex items-center gap-1 truncate">
                              <MapPin size={11} />
                              {item.project.address}
                            </span>
                          )}
                          <span
                            className={`font-semibold ${
                              tone === 'red' ? 'text-[var(--red)]' : 'text-[var(--amber)]'
                            }`}
                          >
                            · {reason}
                          </span>
                        </div>
                      </div>
                      <ChevronRight size={15} className="mt-1 shrink-0 text-[var(--text-3)]" />
                    </button>
                  ))}
                </div>
              )}
            </section>

            {/* Active Sites + Recent Comms */}
            <div className="space-y-5 lg:col-span-5">
              <section>
                <div className="mb-2 flex items-center justify-between px-0.5">
                  <h2 className="text-[0.6875rem] font-bold uppercase tracking-[0.08em] text-[var(--text-2)]">
                    Active Sites
                  </h2>
                  <button
                    type="button"
                    onClick={() => nav('/sites')}
                    className="text-xs font-semibold text-[var(--accent)]"
                  >
                    All Sites ({projects.length}) →
                  </button>
                </div>
                {loading ? (
                  <div className="h-32 animate-pulse rounded-[14px] border border-[var(--border)] bg-[var(--card)]" />
                ) : activeSites.length === 0 ? (
                  <div className="rounded-[14px] border border-dashed border-[var(--border-2)] px-5 py-7 text-center">
                    <Building2 size={24} className="mx-auto text-[var(--text-3)]" />
                    <p className="mt-2 text-sm font-semibold text-[var(--text-2)]">
                      No active sites yet
                    </p>
                    <button
                      type="button"
                      onClick={() => nav('/new')}
                      className="mt-2 text-sm font-semibold text-[var(--accent)]"
                    >
                      Create your first site
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {activeSites.slice(0, 4).map((site) => {
                      const s = site.statusCounts || { pending: 0, wip: 0, done: 0, na: 0 };
                      const na = s.na ?? 0;
                      const activeTotal = Math.max(0, (site._count?.items || 0) - na);
                      const open = Math.max(0, activeTotal - s.done);
                      const pct = activeTotal > 0 ? Math.round((s.done / activeTotal) * 100) : 0;
                      return (
                        <button
                          key={site.id}
                          type="button"
                          onClick={() => nav(`/project/${site.id}`)}
                          className="w-full rounded-[14px] border border-[var(--border)] bg-[var(--card)] p-3.5 text-left shadow-sm transition-colors hover:border-[var(--accent)]"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="min-w-0 flex-1">
                              <div className="truncate text-sm font-bold text-[var(--text)]">
                                {site.address}
                              </div>
                              <div className="mt-0.5 truncate text-xs text-[var(--text-2)]">
                                {[site.community, site.stage].filter(Boolean).join(' · ')}
                                {' · '}
                                {open} open
                              </div>
                            </div>
                            <span className="shrink-0 font-mono text-sm font-extrabold text-[var(--accent)]">
                              {pct}%
                            </span>
                          </div>
                          {activeTotal > 0 && (
                            <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-[var(--card-3)]">
                              <div
                                className="h-full rounded-full bg-[var(--accent)]"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* Recent Communications + Playbooks */}
              <section>
                <div className="mb-2 flex items-center justify-between px-0.5">
                  <h2 className="text-[0.6875rem] font-bold uppercase tracking-[0.08em] text-[var(--text-2)]">
                    Recent Trade Comms
                  </h2>
                  <button
                    type="button"
                    onClick={() => nav('/trades?tab=log')}
                    className="text-xs font-semibold text-[var(--accent)]"
                  >
                    Full Log →
                  </button>
                </div>
                {comms.length === 0 ? (
                  <div className="rounded-[14px] border border-[var(--border)] bg-[var(--card)] p-4 text-xs text-[var(--text-2)]">
                    Scopes and ETA requests sent to trades are logged automatically here.
                  </div>
                ) : (
                  <div className="divide-y divide-[var(--border)] overflow-hidden rounded-[14px] border border-[var(--border)] bg-[var(--card)]">
                    {comms.slice(0, 3).map((c) => (
                      <div key={c.id} className="flex items-start gap-2.5 px-3.5 py-2.5">
                        <span className="mt-0.5 text-[var(--accent)]">
                          {c.kind === 'eta_request' ? (
                            <CalendarClock size={14} />
                          ) : c.channel === 'email' ? (
                            <Mail size={14} />
                          ) : (
                            <MessageSquare size={14} />
                          )}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-xs font-semibold text-[var(--text)]">
                            {c.trade || 'Trade'} · {c.recipientName || c.channel.toUpperCase()}
                          </div>
                          <div className="truncate text-[0.6875rem] text-[var(--text-2)]">
                            {c.project?.address || 'Site'} · {c.itemIds.length} item
                            {c.itemIds.length === 1 ? '' : 's'}
                          </div>
                        </div>
                        <span className="shrink-0 font-mono text-[0.625rem] text-[var(--text-3)]">
                          {new Date(c.sentAt).toLocaleDateString('en-US', {
                            month: 'short',
                            day: 'numeric',
                          })}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => nav('/playbooks')}
                  className="mt-3 flex min-h-12 w-full items-center gap-3 rounded-[14px] border border-[var(--border)] bg-[var(--card)] px-4 py-2.5 text-left transition-colors hover:border-[var(--accent)]"
                >
                  <BookOpen size={17} className="shrink-0 text-[var(--accent)]" />
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold text-[var(--text)]">Build Playbooks</div>
                    <div className="text-xs text-[var(--text-2)]">
                      89-day neutral residential schedules
                    </div>
                  </div>
                  <ChevronRight size={15} className="text-[var(--text-3)]" />
                </button>
              </section>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function StatPill({
  label,
  value,
  tone,
  onClick,
}: {
  label: string;
  value: number;
  tone: 'red' | 'amber' | 'neutral';
  onClick: () => void;
}) {
  const color =
    tone === 'red'
      ? 'text-[var(--red)]'
      : tone === 'amber'
        ? 'text-[var(--amber)]'
        : 'text-[var(--text)]';
  return (
    <button
      type="button"
      onClick={onClick}
      className="rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-left transition-colors hover:border-[var(--accent)]"
    >
      <div className={`font-mono text-lg font-extrabold leading-none ${color}`}>{value}</div>
      <div className="mt-1 text-[0.6875rem] font-semibold text-[var(--text-2)]">{label}</div>
    </button>
  );
}

function QuickTile({
  icon,
  title,
  subtitle,
  onClick,
}: {
  icon: React.ReactNode;
  title: string;
  subtitle: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-h-[64px] items-center gap-3 rounded-[14px] border border-[var(--border)] bg-[var(--card)] px-3.5 py-2.5 text-left shadow-sm transition-colors hover:border-[var(--accent)]"
    >
      <span className="shrink-0 text-[var(--accent)]">{icon}</span>
      <div className="min-w-0">
        <div className="truncate text-sm font-bold text-[var(--text)]">{title}</div>
        <div className="truncate text-[0.6875rem] text-[var(--text-2)]">{subtitle}</div>
      </div>
    </button>
  );
}
