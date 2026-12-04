import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Building2,
  Camera,
  FileText,
  MapPin,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { deleteProject, listProjects, updateProject } from '../api/projects';
import { TopBar } from '../components/layout/TopBar';
import { useDialogFocus } from '../hooks/useDialogFocus';
import { useUI } from '../stores/ui';
import { BUILD_STAGES, type Project } from '../types';

type SiteFilter = 'active' | 'spec' | 'complete' | 'all';

export function Sites() {
  const nav = useNavigate();
  const addToast = useUI((s) => s.addToast);
  const [sites, setSites] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<SiteFilter>('active');
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<Project | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const res = await listProjects();
      setSites(res.projects);
    } catch {
      addToast('Could not load sites', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sites.filter((s) => {
      const matchTab =
        filter === 'all'
          ? true
          : filter === 'active'
            ? s.status === 'active' && s.stage !== 'Complete'
            : filter === 'spec'
              ? s.status === 'spec'
              : s.stage === 'Complete' || s.status === 'archived';
      if (!matchTab) return false;
      if (!q) return true;
      return (
        s.address.toLowerCase().includes(q) ||
        (s.community || '').toLowerCase().includes(q) ||
        (s.lot || '').toLowerCase().includes(q) ||
        (s.stage || '').toLowerCase().includes(q)
      );
    });
  }, [filter, search, sites]);

  const counts = useMemo(
    () => ({
      active: sites.filter((s) => s.status === 'active' && s.stage !== 'Complete').length,
      spec: sites.filter((s) => s.status === 'spec').length,
      complete: sites.filter((s) => s.stage === 'Complete' || s.status === 'archived').length,
      all: sites.length,
    }),
    [sites],
  );

  const handleDelete = async (siteId: string) => {
    try {
      await deleteProject(siteId);
      setSites((prev) => prev.filter((s) => s.id !== siteId));
      setEditing(null);
      setConfirmDeleteId(null);
      addToast('Site deleted', 'success');
    } catch (err) {
      addToast(`Delete failed: ${err}`, 'error');
    }
  };

  return (
    <div className="mx-auto max-w-[980px] pb-8">
      <TopBar
        title="Sites"
        right={
          <button
            type="button"
            onClick={() => nav('/new')}
            className="app-btn-primary !min-h-10 !px-3.5 text-xs"
          >
            <Plus size={15} strokeWidth={2.5} />
            New Site
          </button>
        }
      />

      {/* Search + filter pills */}
      <div className="mb-4 space-y-3">
        <div className="relative">
          <Search
            size={16}
            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--text-3)]"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search sites by address, community, or stage…"
            className="min-h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--card)] pl-10 pr-4 text-sm text-[var(--text)] outline-none placeholder:text-[var(--text-3)] focus:border-[var(--accent)]"
          />
        </div>

        <div className="flex gap-2 overflow-x-auto pb-0.5">
          {(
            [
              ['active', 'Active'],
              ['spec', 'Spec'],
              ['complete', 'Completed'],
              ['all', 'All Sites'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`min-h-9 shrink-0 rounded-full border px-3.5 text-xs font-semibold transition-colors ${
                filter === key
                  ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                  : 'border-[var(--border)] bg-[var(--card)] text-[var(--text-2)] hover:border-[var(--accent)]'
              }`}
            >
              {label}
              <span className="ml-1.5 font-mono text-[0.625rem] opacity-75">
                {counts[key]}
              </span>
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="grid gap-3 md:grid-cols-2">
          {[0, 1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-32 animate-pulse rounded-[14px] border border-[var(--border)] bg-[var(--card)]"
            />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--border-2)] bg-[var(--card)] px-6 py-12 text-center">
          <Building2 size={28} className="mx-auto text-[var(--text-3)]" />
          <p className="mt-2.5 text-sm font-semibold text-[var(--text)]">
            {sites.length === 0 ? 'No sites yet' : 'No sites match this filter'}
          </p>
          <p className="mt-1 text-xs text-[var(--text-2)]">
            Create a site and drop an inspection report, spreadsheet, or start a field walk.
          </p>
          <button
            type="button"
            onClick={() => nav('/new')}
            className="app-btn-primary mx-auto mt-4 text-xs"
          >
            <Plus size={14} />
            Add your first site
          </button>
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {filtered.map((site) => {
            const s = site.statusCounts || { pending: 0, wip: 0, done: 0, na: 0 };
            const na = s.na ?? 0;
            const total = site._count?.items || 0;
            const activeTotal = Math.max(0, total - na);
            const pct = activeTotal > 0 ? Math.round((s.done / activeTotal) * 100) : 0;

            return (
              <article
                key={site.id}
                className="flex flex-col justify-between rounded-[14px] border border-[var(--border)] bg-[var(--card)] p-4 shadow-sm transition-colors hover:border-[var(--accent)]"
              >
                <div className="flex items-start justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => nav(`/project/${site.id}`)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <div className="truncate text-base font-bold text-[var(--text)]">
                      {site.address}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--text-2)]">
                      {site.community && (
                        <span className="inline-flex items-center gap-1">
                          <MapPin size={11} className="text-[var(--accent)]" />
                          {site.community}
                        </span>
                      )}
                      {site.lot && <span>Site #{site.lot}</span>}
                      <span className="rounded-md bg-[var(--card-2)] px-1.5 py-0.5 text-[0.6875rem] font-semibold">
                        {site.stage}
                      </span>
                      {site.status === 'spec' && (
                        <span className="rounded-md bg-[var(--accent-tint)] px-1.5 py-0.5 text-[0.6875rem] font-bold text-[var(--accent)]">
                          Spec
                        </span>
                      )}
                    </div>
                  </button>
                  <div className="text-right">
                    <div className="font-mono text-xl font-extrabold leading-none text-[var(--accent)]">
                      {pct}%
                    </div>
                    <div className="mt-1 font-mono text-[0.625rem] text-[var(--text-3)]">
                      {s.done}/{activeTotal} done
                    </div>
                  </div>
                </div>

                {activeTotal > 0 && (
                  <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-[var(--card-3)]">
                    <div
                      className="h-full rounded-full bg-[var(--accent)]"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                )}

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] pt-2.5 text-[0.6875rem] text-[var(--text-2)]">
                  <div className="flex flex-wrap gap-2.5 font-mono">
                    <span>{s.pending} open</span>
                    <span>{s.wip} wip</span>
                    {na > 0 && <span>{na} n/a</span>}
                    {(site._count?.files || 0) > 0 && (
                      <span className="inline-flex items-center gap-1">
                        <FileText size={11} />
                        {site._count?.files}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => nav(`/project/${site.id}/walk`)}
                      className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-2.5 text-xs font-semibold text-[var(--text-2)] hover:border-[var(--accent)] hover:text-[var(--accent)]"
                    >
                      <Camera size={12} />
                      Walk
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditing(site)}
                      aria-label={`Edit ${site.address}`}
                      className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-2.5 text-xs font-semibold text-[var(--text-2)] hover:border-[var(--accent)] hover:text-[var(--accent)]"
                    >
                      <Pencil size={12} />
                      Edit
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {editing && (
        <EditSiteModal
          site={editing}
          confirmDelete={confirmDeleteId === editing.id}
          onRequestDelete={() => setConfirmDeleteId(editing.id)}
          onConfirmDelete={() => void handleDelete(editing.id)}
          onCancelDelete={() => setConfirmDeleteId(null)}
          onClose={() => {
            setEditing(null);
            setConfirmDeleteId(null);
          }}
          onSaved={(updated) => {
            setSites((prev) =>
              prev.map((s) => (s.id === updated.id ? { ...s, ...updated } : s)),
            );
            setEditing(null);
            addToast('Site updated', 'success');
          }}
        />
      )}
    </div>
  );
}

function EditSiteModal({
  site,
  confirmDelete,
  onRequestDelete,
  onConfirmDelete,
  onCancelDelete,
  onClose,
  onSaved,
}: {
  site: Project;
  confirmDelete: boolean;
  onRequestDelete: () => void;
  onConfirmDelete: () => void;
  onCancelDelete: () => void;
  onClose: () => void;
  onSaved: (updated: Project) => void;
}) {
  const addToast = useUI((s) => s.addToast);
  const [address, setAddress] = useState(site.address);
  const [community, setCommunity] = useState(site.community || '');
  const [lot, setLot] = useState(site.lot || '');
  const [status, setStatus] = useState(site.status || 'active');
  const [stage, setStage] = useState(site.stage || 'Pre-construction');
  const [startDate, setStartDate] = useState(site.startDate || '');
  const [targetDate, setTargetDate] = useState(site.targetDate || '');
  const [saving, setSaving] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useDialogFocus<HTMLDivElement>({
    onClose,
    initialFocusRef: closeRef,
  });

  const handleSave = async () => {
    if (!address.trim()) {
      addToast('Address is required', 'error');
      return;
    }
    setSaving(true);
    try {
      const { project } = await updateProject(site.id, {
        address: address.trim(),
        community: community.trim(),
        lot: lot.trim(),
        status,
        stage,
        startDate: startDate || null,
        targetDate: targetDate || null,
      });
      onSaved(project);
    } catch (err) {
      addToast(`Update failed: ${err}`, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="edit-site-title"
        tabIndex={-1}
        className="flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-[20px] border border-[var(--border)] bg-[var(--bg)] shadow-2xl sm:max-w-lg sm:rounded-[20px]"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="flex items-center justify-between border-b border-[var(--border)] bg-[var(--card)] px-5 py-3.5">
          <h3 id="edit-site-title" className="text-base font-bold text-[var(--text)]">
            Edit Site
          </h3>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--border)] text-[var(--text-2)]"
          >
            <X size={17} />
          </button>
        </header>

        <div className="flex-1 space-y-3.5 overflow-y-auto p-5">
          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-[var(--text-2)]">
              Site Address
            </span>
            <input
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="min-h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--card)] px-3.5 text-sm text-[var(--text)] outline-none focus:border-[var(--accent)]"
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-[var(--text-2)]">
                Community / Subdivision
              </span>
              <input
                value={community}
                onChange={(e) => setCommunity(e.target.value)}
                className="min-h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--card)] px-3.5 text-sm text-[var(--text)] outline-none focus:border-[var(--accent)]"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-[var(--text-2)]">
                Site / Unit #
              </span>
              <input
                value={lot}
                onChange={(e) => setLot(e.target.value)}
                className="min-h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--card)] px-3.5 text-sm text-[var(--text)] outline-none focus:border-[var(--accent)]"
              />
            </label>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-[var(--text-2)]">
                Site Category
              </span>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="min-h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--card)] px-3 text-sm text-[var(--text)] outline-none focus:border-[var(--accent)]"
              >
                <option value="active">Active</option>
                <option value="spec">Spec / Inventory</option>
                <option value="archived">Archived</option>
              </select>
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-[var(--text-2)]">
                Build Stage
              </span>
              <select
                value={stage}
                onChange={(e) => setStage(e.target.value)}
                className="min-h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--card)] px-3 text-sm text-[var(--text)] outline-none focus:border-[var(--accent)]"
              >
                {BUILD_STAGES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-[var(--text-2)]">
                Start Date
              </span>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="min-h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--card)] px-3 text-sm text-[var(--text)] outline-none focus:border-[var(--accent)]"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-[var(--text-2)]">
                Target Close Date
              </span>
              <input
                type="date"
                value={targetDate}
                onChange={(e) => setTargetDate(e.target.value)}
                className="min-h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--card)] px-3 text-sm text-[var(--text)] outline-none focus:border-[var(--accent)]"
              />
            </label>
          </div>

          <div className="border-t border-[var(--border)] pt-3">
            {confirmDelete ? (
              <div className="rounded-xl border border-[var(--red)]/40 bg-[var(--red)]/5 p-3">
                <p className="text-xs font-semibold text-[var(--red)]">
                  Delete {site.address} and all its punch items, files, and photos?
                </p>
                <div className="mt-2.5 flex gap-2">
                  <button
                    type="button"
                    onClick={onCancelDelete}
                    className="app-btn-ghost flex-1 text-xs"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={onConfirmDelete}
                    className="flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-[var(--red)] px-3 text-xs font-bold text-white"
                  >
                    <Trash2 size={13} />
                    Confirm Delete
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={onRequestDelete}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--red)] hover:underline"
              >
                <Trash2 size={13} />
                Delete this site
              </button>
            )}
          </div>
        </div>

        <footer className="flex gap-2.5 border-t border-[var(--border)] bg-[var(--card)] px-5 py-3.5">
          <button type="button" onClick={onClose} className="app-btn-ghost flex-1 text-sm">
            Cancel
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="app-btn-primary flex-1 text-sm disabled:opacity-50"
          >
            {saving ? 'Saving…' : 'Save Site'}
          </button>
        </footer>
      </div>
    </div>
  );
}
