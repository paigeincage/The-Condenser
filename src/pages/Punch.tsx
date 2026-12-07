import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  CalendarClock,
  Check,
  Clock,
  FileDown,
  GitMerge,
  MapPin,
  Plus,
  Printer,
  Search,
  Send,
} from 'lucide-react';
import { createItemsBulk, listItems, updateItem } from '../api/items';
import { listProjects } from '../api/projects';
import { DuplicateReviewModal } from '../components/items/DuplicateReviewModal';
import { TopBar } from '../components/layout/TopBar';
import { SendModal } from '../components/send/SendModal';
import { useProfile } from '../hooks/useProfile';
import { printPunchReport } from '../services/communication';
import { generatePunchListPdf, loadItemPhotoDataUrls } from '../services/pdfExport';
import { useUI } from '../stores/ui';
import type { Project, PunchItem } from '../types';
import {
  findDuplicateGroups,
  isOpenItem,
  isOverdueItem,
  isStaleItem,
} from '../utils/duplicates';

type StatusTab = 'open' | 'wip' | 'done' | 'na' | 'all';
type SmartFilter = '' | 'overdue' | 'stale' | 'eta' | 'hot';

const NEXT_STATUS: Record<PunchItem['status'], PunchItem['status']> = {
  pending: 'wip',
  wip: 'done',
  done: 'na',
  na: 'pending',
};

export function Punch() {
  const nav = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const addToast = useUI((s) => s.addToast);
  const profile = useProfile();

  const [projects, setProjects] = useState<Project[]>([]);
  const [items, setItems] = useState<PunchItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [siteFilter, setSiteFilter] = useState('');
  const [tradeFilter, setTradeFilter] = useState('');
  const [statusTab, setStatusTab] = useState<StatusTab>('open');
  const [smartFilter, setSmartFilter] = useState<SmartFilter>(
    (searchParams.get('filter') as SmartFilter) || '',
  );
  const [search, setSearch] = useState('');

  // Quick-add state
  const [quickSiteId, setQuickSiteId] = useState('');
  const [quickText, setQuickText] = useState('');
  const [adding, setAdding] = useState(false);

  // Modals
  const [showSend, setShowSend] = useState(false);
  const [sendKind, setSendKind] = useState<'scope' | 'eta_request'>('scope');
  const [showDuplicates, setShowDuplicates] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const [projRes, itemsRes] = await Promise.all([listProjects(), listItems()]);
      setProjects(projRes.projects);
      setItems(itemsRes.items);
      if (!quickSiteId && projRes.projects.length > 0) {
        setQuickSiteId(projRes.projects[0]!.id);
      }
    } catch {
      addToast('Could not load punch items', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const trades = useMemo(
    () => [...new Set(items.map((i) => i.trade || 'Uncategorized'))].sort(),
    [items],
  );

  const duplicateCount = useMemo(() => findDuplicateGroups(items).length, [items]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (siteFilter && item.projectId !== siteFilter) return false;
      if (tradeFilter && item.trade !== tradeFilter) return false;

      if (statusTab === 'open' && !isOpenItem(item)) return false;
      if (statusTab === 'wip' && item.status !== 'wip') return false;
      if (statusTab === 'done' && item.status !== 'done') return false;
      if (statusTab === 'na' && item.status !== 'na') return false;

      if (smartFilter === 'overdue' && !isOverdueItem(item)) return false;
      if (smartFilter === 'stale' && !isStaleItem(item)) return false;
      if (smartFilter === 'eta' && item.etaStatus !== 'requested') return false;
      if (smartFilter === 'hot' && item.priority !== 'hot') return false;

      if (!q) return true;
      return (
        item.text.toLowerCase().includes(q) ||
        item.trade.toLowerCase().includes(q) ||
        item.location.toLowerCase().includes(q) ||
        (item.project?.address || '').toLowerCase().includes(q)
      );
    });
  }, [items, search, siteFilter, smartFilter, statusTab, tradeFilter]);

  const handleQuickAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickText.trim()) return;
    if (!quickSiteId) {
      addToast('Create a site first before adding punch items', 'error');
      return;
    }
    setAdding(true);
    try {
      await createItemsBulk([
        {
          projectId: quickSiteId,
          text: quickText.trim(),
          source: 'Manual',
        },
      ]);
      setQuickText('');
      addToast('Item added & auto-classified by trade', 'success');
      await load();
    } catch (err) {
      addToast(`Add failed: ${err}`, 'error');
    } finally {
      setAdding(false);
    }
  };

  const handleCycleStatus = async (item: PunchItem) => {
    const next = NEXT_STATUS[item.status] ?? 'pending';
    setItems((prev) =>
      prev.map((i) => (i.id === item.id ? { ...i, status: next } : i)),
    );
    try {
      const { item: updated } = await updateItem(item.id, { status: next });
      setItems((prev) =>
        prev.map((i) => (i.id === item.id ? { ...i, ...updated } : i)),
      );
    } catch {
      void load();
    }
  };

  const handleExportPdf = async () => {
    const siteName = siteFilter
      ? projects.find((p) => p.id === siteFilter)?.address || 'Selected Site'
      : 'All Active Sites';
    const photoDataUrls = await loadItemPhotoDataUrls(filtered);
    generatePunchListPdf({
      siteAddress: siteName,
      subtitle: `${filtered.length} punch item${filtered.length === 1 ? '' : 's'}`,
      companyName: profile.companyName || 'The Condenser · BuildCore',
      preparedBy: [profile.firstName, profile.lastName].filter(Boolean).join(' '),
      items: filtered,
      photoDataUrls,
    });
    addToast('PDF report downloaded', 'success');
  };

  const handlePrint = async () => {
    const siteName = siteFilter
      ? projects.find((p) => p.id === siteFilter)?.address || 'Selected Site'
      : 'All Active Sites';
    const photoDataUrls = await loadItemPhotoDataUrls(filtered);
    printPunchReport({
      siteAddress: siteName,
      subtitle: `${filtered.length} punch item${filtered.length === 1 ? '' : 's'}`,
      companyName: profile.companyName || 'The Condenser · BuildCore',
      preparedBy: [profile.firstName, profile.lastName].filter(Boolean).join(' '),
      items: filtered,
      photoDataUrls,
    });
  };

  return (
    <div className="mx-auto max-w-[1080px] pb-8">
      <TopBar
        title="Punch"
        right={
          <div className="flex items-center gap-1.5">
            {duplicateCount > 0 && (
              <button
                type="button"
                onClick={() => setShowDuplicates(true)}
                className="app-btn-ghost !min-h-10 !px-2.5 text-xs text-[var(--amber)]"
              >
                <GitMerge size={14} />
                <span className="hidden sm:inline">Duplicates</span> ({duplicateCount})
              </button>
            )}
            <button
              type="button"
              onClick={handlePrint}
              disabled={filtered.length === 0}
              aria-label="Print punch list"
              className="app-btn-ghost !min-h-10 !px-2.5 text-xs disabled:opacity-40"
            >
              <Printer size={14} />
            </button>
            <button
              type="button"
              onClick={handleExportPdf}
              disabled={filtered.length === 0}
              aria-label="Export PDF"
              className="app-btn-ghost !min-h-10 !px-2.5 text-xs disabled:opacity-40"
            >
              <FileDown size={14} />
            </button>
            <button
              type="button"
              disabled={filtered.length === 0}
              onClick={() => {
                setSendKind('scope');
                setShowSend(true);
              }}
              className="app-btn-primary !min-h-10 !px-3 text-xs disabled:opacity-40"
            >
              <Send size={13} />
              Send
            </button>
          </div>
        }
      />

      {/* Quick-add bar with automatic server trade classification */}
      <form
        onSubmit={handleQuickAdd}
        className="mb-4 flex flex-col gap-2 rounded-[14px] border border-[var(--border)] bg-[var(--card)] p-3 shadow-sm sm:flex-row"
      >
        <select
          value={quickSiteId}
          onChange={(e) => setQuickSiteId(e.target.value)}
          aria-label="Site for quick add"
          className="min-h-11 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-xs font-semibold text-[var(--text)] outline-none focus:border-[var(--accent)] sm:w-52"
        >
          {projects.length === 0 && <option value="">No sites yet</option>}
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.address}
            </option>
          ))}
        </select>
        <input
          value={quickText}
          onChange={(e) => setQuickText(e.target.value)}
          placeholder="Quick-add punch item (auto-sorted by trade)…"
          className="min-h-11 flex-1 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 text-sm text-[var(--text)] outline-none placeholder:text-[var(--text-3)] focus:border-[var(--accent)]"
        />
        <button
          type="submit"
          disabled={adding || !quickText.trim() || !quickSiteId}
          className="app-btn-primary !min-h-11 px-4 text-xs disabled:opacity-40"
        >
          <Plus size={15} />
          Add
        </button>
      </form>

      {/* Search & Filters */}
      <div className="mb-4 space-y-2.5">
        <div className="grid gap-2 sm:grid-cols-3">
          <div className="relative sm:col-span-1">
            <Search
              size={15}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-3)]"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search items, trade, room…"
              className="min-h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--card)] pl-9 pr-3 text-xs text-[var(--text)] outline-none focus:border-[var(--accent)]"
            />
          </div>
          <select
            value={siteFilter}
            onChange={(e) => setSiteFilter(e.target.value)}
            aria-label="Filter by site"
            className="min-h-10 rounded-xl border border-[var(--border)] bg-[var(--card)] px-3 text-xs text-[var(--text)] outline-none focus:border-[var(--accent)]"
          >
            <option value="">All Sites</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.address}
              </option>
            ))}
          </select>
          <select
            value={tradeFilter}
            onChange={(e) => setTradeFilter(e.target.value)}
            aria-label="Filter by trade"
            className="min-h-10 rounded-xl border border-[var(--border)] bg-[var(--card)] px-3 text-xs text-[var(--text)] outline-none focus:border-[var(--accent)]"
          >
            <option value="">All Trades</option>
            {trades.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              ['open', 'Open'],
              ['wip', 'WIP'],
              ['done', 'Done'],
              ['na', 'N/A'],
              ['all', 'All'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setStatusTab(key)}
              className={`min-h-8 rounded-full border px-3 text-xs font-semibold ${
                statusTab === key
                  ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                  : 'border-[var(--border)] bg-[var(--card)] text-[var(--text-2)]'
              }`}
            >
              {label}
            </button>
          ))}
          <span className="mx-1 text-[var(--border-2)]">|</span>
          {(
            [
              ['overdue', 'Overdue'],
              ['stale', '>72h Stale'],
              ['eta', 'ETA Waiting'],
              ['hot', 'Priority'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => {
                const next = smartFilter === key ? '' : key;
                setSmartFilter(next);
                if (next) setSearchParams({ filter: next });
                else setSearchParams({});
              }}
              className={`min-h-8 rounded-full border px-3 text-xs font-semibold ${
                smartFilter === key
                  ? 'border-[var(--red)] bg-[var(--red)] text-white'
                  : 'border-[var(--border)] bg-[var(--card)] text-[var(--text-2)]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="space-y-2">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-20 animate-pulse rounded-xl border border-[var(--border)] bg-[var(--card)]" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--border-2)] bg-[var(--card)] px-6 py-12 text-center">
          <p className="text-sm font-semibold text-[var(--text)]">
            No punch items match these filters
          </p>
          <p className="mt-1 text-xs text-[var(--text-2)]">
            Use the quick-add bar above or open any site to import an inspection report.
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {filtered.map((item) => {
            const overdue = isOverdueItem(item);
            const stale = isStaleItem(item);
            return (
              <article
                key={item.id}
                className={`flex items-start gap-3 rounded-[14px] border bg-[var(--card)] p-3.5 shadow-sm transition-colors ${
                  overdue
                    ? 'border-[var(--red)]/40'
                    : 'border-[var(--border)]'
                } ${item.status === 'done' || item.status === 'na' ? 'opacity-65' : ''}`}
              >
                <button
                  type="button"
                  onClick={() => void handleCycleStatus(item)}
                  aria-label={`Status ${item.status}. Tap to cycle between Open, WIP, Done, and N/A.`}
                  className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border-2 text-[0.625rem] font-extrabold uppercase transition-colors ${
                    item.status === 'done'
                      ? 'border-[var(--green)] bg-[var(--green)] text-white'
                      : item.status === 'wip'
                        ? 'border-[var(--amber)] bg-[var(--status-wip-bg)] text-[var(--amber)]'
                        : item.status === 'na'
                          ? 'border-[var(--border-2)] bg-[var(--card-2)] text-[var(--text-3)]'
                          : 'border-[var(--border-2)] bg-[var(--bg)] text-[var(--text-3)]'
                  }`}
                >
                  {item.status === 'done' ? (
                    <Check size={14} strokeWidth={3} />
                  ) : item.status === 'wip' ? (
                    'WIP'
                  ) : item.status === 'na' ? (
                    'N/A'
                  ) : (
                    ''
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => nav(`/project/${item.projectId}`)}
                  className="min-w-0 flex-1 text-left"
                >
                  <div
                    className={`text-sm font-semibold leading-snug ${
                      item.status === 'done' || item.status === 'na'
                        ? 'text-[var(--text-3)] line-through'
                        : 'text-[var(--text)]'
                    }`}
                  >
                    {item.text}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--text-2)]">
                    <span className="rounded-md bg-[var(--accent-tint)] px-1.5 py-0.5 text-[0.6875rem] font-bold text-[var(--accent)]">
                      {item.trade}
                    </span>
                    {item.project?.address && (
                      <span className="inline-flex items-center gap-1">
                        <MapPin size={11} />
                        {item.project.address}
                      </span>
                    )}
                    {item.location && <span>· {item.location}</span>}
                    {item.dueDate && (
                      <span className={overdue ? 'font-bold text-[var(--red)]' : ''}>
                        · Due {item.dueDate}
                      </span>
                    )}
                    {item.etaDate ? (
                      <span className="inline-flex items-center gap-1 font-semibold text-[var(--green)]">
                        <CalendarClock size={11} />
                        ETA {item.etaDate}
                      </span>
                    ) : item.etaStatus === 'requested' ? (
                      <span className="inline-flex items-center gap-1 font-semibold text-[var(--amber)]">
                        <CalendarClock size={11} />
                        ETA Requested
                      </span>
                    ) : null}
                    {stale && (
                      <span className="inline-flex items-center gap-1 font-semibold text-[var(--amber)]">
                        <Clock size={11} />
                        &gt;72h
                      </span>
                    )}
                  </div>
                </button>
              </article>
            );
          })}
        </div>
      )}

      {showSend && (
        <SendModal
          items={filtered}
          projectId={siteFilter || filtered[0]?.projectId}
          projectAddress={
            siteFilter
              ? projects.find((p) => p.id === siteFilter)?.address || 'Selected Site'
              : filtered[0]?.project?.address || 'Active Sites'
          }
          initialTrade={tradeFilter || undefined}
          initialKind={sendKind}
          onSent={() => void load()}
          onClose={() => setShowSend(false)}
        />
      )}

      {showDuplicates && (
        <DuplicateReviewModal
          items={items}
          onClose={() => setShowDuplicates(false)}
          onMerged={() => {
            setShowDuplicates(false);
            void load();
          }}
        />
      )}
    </div>
  );
}
