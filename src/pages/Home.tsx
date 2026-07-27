import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Plus,
  FilePlus,
  Pencil,
  Mic,
  X,
  MapPin,
  Search,
  FolderClosed,
  FileText,
  ArrowRight,
  BookOpen,
  ChevronRight,
  Home as HomeIcon,
  RefreshCw,
} from 'lucide-react';
import { listProjects } from '../api/projects';
import { useDialogFocus } from '../hooks/useDialogFocus';
import { useProfile } from '../hooks/useProfile';
import type { Project } from '../types';

type ModalKey = 'active' | 'spec' | 'docs' | 'add' | 'edit' | 'brain' | null;

export function Home() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [modal, setModal] = useState<ModalKey>(null);
  const profile = useProfile();
  const nav = useNavigate();

  const loadProjects = () => {
    setLoading(true);
    setLoadError(false);
    listProjects()
      .then((r) => setProjects(r.projects))
      .catch(() => setLoadError(true))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    let cancelled = false;
    listProjects()
      .then((response) => {
        if (!cancelled) setProjects(response.projects);
      })
      .catch(() => {
        if (!cancelled) setLoadError(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const active = projects.filter((p) => p.status === 'active');
  const spec = projects.filter((p) => p.status === 'spec');
  const projectsWithDocs = projects.filter((p) => (p._count?.files || 0) > 0);
  const totalDocs = projects.reduce((n, p) => n + (p._count?.files || 0), 0);
  const activeOpenItems = active.reduce(
    (total, project) =>
      total +
      Math.max(
        0,
        (project._count?.items || 0) - (project.statusCounts?.done || 0),
      ),
    0,
  );
  const specOpenItems = spec.reduce(
    (total, project) =>
      total +
      Math.max(
        0,
        (project._count?.items || 0) - (project.statusCounts?.done || 0),
      ),
    0,
  );
  const recentProject = [...projects].sort(
    (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
  )[0];
  const now = new Date();
  const greeting =
    now.getHours() < 12
      ? 'Good morning'
      : now.getHours() < 17
        ? 'Good afternoon'
        : 'Good evening';
  const initials =
    `${profile.firstName.charAt(0)}${profile.lastName.charAt(0)}`.toUpperCase() ||
    'CM';

  const openProject = (id: string) => {
    setModal(null);
    nav(`/project/${id}`);
  };

  return (
    <div className="mx-auto max-w-[720px] pb-24">
      <header className="-mx-[var(--shell-gutter)] border-b border-[var(--border)] bg-[var(--card)] px-[var(--shell-gutter)] pb-4 pt-[18px] sm:mx-0 sm:mt-4 sm:rounded-2xl sm:border sm:px-5 animate-fade-up">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="truncate text-[1.5rem] font-extrabold leading-tight tracking-[-0.02em] text-[var(--text)]">
              {greeting}{profile.firstName ? `, ${profile.firstName}` : ''}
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
                  {active.length} active {active.length === 1 ? 'home' : 'homes'}
                  {' · '}
                  <span
                    className={
                      activeOpenItems > 0
                        ? 'font-semibold text-[var(--red)]'
                        : 'font-semibold text-[var(--green)]'
                    }
                  >
                    {activeOpenItems} open {activeOpenItems === 1 ? 'item' : 'items'}
                  </span>
                </>
              )}
            </p>
          </div>
          <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[var(--accent)] text-sm font-bold text-white">
            {profile.photoDataUrl ? (
              <img
                src={profile.photoDataUrl}
                alt=""
                className="h-full w-full object-cover"
              />
            ) : (
              initials
            )}
          </div>
        </div>
      </header>

      <div className="pt-4">
      <div
        className="grid grid-cols-2 gap-2.5 animate-fade-up"
        style={{ animationDelay: '0.1s' }}
      >
        <ActionTile
          primary
          icon={<FilePlus size={22} strokeWidth={1.8} />}
          title="New project"
          desc="Drop an inspection PDF — items auto-sorted by trade"
          onClick={() => nav('/new')}
        />
        <ActionTile
          icon={<Pencil size={19} strokeWidth={1.8} />}
          title="Edit / Add"
          onClick={() => setModal('edit')}
        />
        <ActionTile
          icon={<Mic size={19} strokeWidth={1.8} />}
          title="Brain dump"
          onClick={() => setModal('brain')}
        />
      </div>

      <div className="mt-4">
        <SectionLabel>Folders</SectionLabel>
        {loadError ? (
          <div className="rounded-[14px] border border-[var(--border)] bg-[var(--card)] px-5 py-8 text-center shadow-sm">
            <p className="text-sm font-semibold text-[var(--text)]">
              Couldn&apos;t load your homes
            </p>
            <p className="mt-1 text-xs text-[var(--text-2)]">
              Check your connection and try again.
            </p>
            <button
              type="button"
              onClick={loadProjects}
              className="mx-auto mt-4 flex min-h-11 items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--card-2)] px-4 text-sm font-semibold text-[var(--text)]"
            >
              <RefreshCw size={15} />
              Try again
            </button>
          </div>
        ) : (
          <div
            className="space-y-2.5 animate-fade-up"
            style={{ animationDelay: '0.2s' }}
          >
            <FolderTile
              count={loading ? '…' : active.length}
              name="Active homes"
              desc={
                loading
                  ? 'Loading homes…'
                  : `${activeOpenItems} open ${activeOpenItems === 1 ? 'item' : 'items'}`
              }
              icon={<HomeIcon size={20} />}
              accent
              onClick={() => setModal('active')}
            />
            <FolderTile
              count={loading ? '…' : spec.length}
              name="Spec homes"
              desc={
                loading
                  ? 'Loading homes…'
                  : `${specOpenItems} open ${specOpenItems === 1 ? 'item' : 'items'}`
              }
              icon={<HomeIcon size={20} strokeDasharray="3 2.4" />}
              onClick={() => setModal('spec')}
            />
            <FolderTile
              count={loading ? '…' : totalDocs}
              name="Documents"
              desc={
                loading
                  ? 'Loading files…'
                  : 'Inspection PDFs and files · filed by address'
              }
              icon={<FileText size={19} />}
              onClick={() => setModal('docs')}
            />
            <FolderTile
              count={null}
              name="Playbooks"
              desc="Guided build plans and schedules"
              icon={<BookOpen size={19} />}
              onClick={() => nav('/playbooks')}
            />
            <AddFolderTile onClick={() => setModal('add')} />
          </div>
        )}
      </div>

      {!loading && !loadError && (
        <div className="mt-4 animate-fade-up" style={{ animationDelay: '0.25s' }}>
          <SectionLabel>Recent</SectionLabel>
          {recentProject ? (
            <RecentProjectCard
              project={recentProject}
              onClick={() => openProject(recentProject.id)}
            />
          ) : (
            <div className="rounded-[14px] border border-dashed border-[var(--border-2)] px-5 py-7 text-center">
              <p className="text-sm font-semibold text-[var(--text-2)]">
                No projects yet
              </p>
              <button
                type="button"
                onClick={() => nav('/new')}
                className="mt-2 text-sm font-semibold text-[var(--accent)]"
              >
                Start your first project
              </button>
            </div>
          )}
        </div>
      )}
      </div>

      {/* MODALS */}
      {modal === 'active' && (
        <Modal
          onClose={() => setModal(null)}
          title="Active Homes"
          subtitle={`${active.length} in-progress ${active.length === 1 ? 'punch list' : 'punch lists'}`}
        >
          {active.length === 0 ? (
            <EmptyState
              icon={<FolderClosed size={28} />}
              msg="No active homes yet."
              hint="Tap New Project on the home screen to start your first one."
            />
          ) : (
            <div className="space-y-2">
              {active.map((p) => (
                <HomeCardMini key={p.id} project={p} onClick={() => openProject(p.id)} />
              ))}
            </div>
          )}
        </Modal>
      )}

      {modal === 'spec' && (
        <Modal
          onClose={() => setModal(null)}
          title="Spec Homes"
          subtitle="Model + inventory homes"
        >
          {spec.length === 0 ? (
            <EmptyState
              icon={<FolderClosed size={28} />}
              msg="No spec homes yet."
              hint='Set a project’s status to "spec" in Project settings to file it here.'
            />
          ) : (
            <div className="space-y-2">
              {spec.map((p) => (
                <HomeCardMini key={p.id} project={p} onClick={() => openProject(p.id)} />
              ))}
            </div>
          )}
        </Modal>
      )}

      {modal === 'docs' && (
        <Modal
          onClose={() => setModal(null)}
          title="Documents"
          subtitle="Reports, notes, photos — filed per address"
        >
          {projectsWithDocs.length === 0 ? (
            <EmptyState
              icon={<FileText size={28} />}
              msg="No documents yet."
              hint="Upload a PDF from any project's Intake page and it lands here."
            />
          ) : (
            <div className="space-y-3">
              {projectsWithDocs.map((p) => (
                <button
                  key={p.id}
                  onClick={() => openProject(p.id)}
                  className="w-full text-left flex items-center gap-3 p-3 rounded-xl bg-[var(--card-2)] hover:bg-[var(--card-3)] transition-colors"
                >
                  <div className="w-9 h-9 rounded-lg bg-[var(--card)] flex items-center justify-center shrink-0 text-[var(--accent)]">
                    <FileText size={16} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="font-semibold text-sm text-[var(--text)] truncate">
                      {p.address}
                    </div>
                    <div className="text-[0.6875rem] text-[var(--text-3)] font-mono">
                      {p._count?.files || 0}{' '}
                      {(p._count?.files || 0) === 1 ? 'file' : 'files'}
                      {p.community ? ` · ${p.community}` : ''}
                    </div>
                  </div>
                  <ArrowRight size={16} className="text-[var(--text-3)] shrink-0" />
                </button>
              ))}
            </div>
          )}
        </Modal>
      )}

      {modal === 'add' && (
        <Modal
          onClose={() => setModal(null)}
          title="Add File"
          subtitle="Custom folders — coming soon"
        >
          <EmptyState
            icon={<Plus size={28} />}
            msg="Custom file folders are coming in a future release."
            hint="You'll be able to add binders like Warranty Book, 90-day Follow-ups, or Vendor W-9s here."
          />
        </Modal>
      )}

      {modal === 'edit' && (
        <Modal
          onClose={() => setModal(null)}
          title="Edit or Add to a Project"
          subtitle="Pick which home you're updating"
        >
          <EditPicker projects={projects} onPick={openProject} />
        </Modal>
      )}

      {modal === 'brain' && (
        <Modal
          onClose={() => setModal(null)}
          title="Voice Brain Dump"
          subtitle="Speak — Claude sorts multi-home rambles"
        >
          <EmptyState
            icon={<Mic size={28} />}
            msg="Voice Brain Dump is coming soon."
            hint="You'll be able to ramble across multiple homes in one recording and Claude will split it into per-address punch items automatically."
          />
        </Modal>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────
// Local components

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <div className="mb-2.5 px-0.5 text-[0.6875rem] font-bold uppercase tracking-[0.08em] text-[var(--text-2)]">
      {children}
    </div>
  );
}

function ActionTile({
  icon,
  title,
  desc,
  onClick,
  primary = false,
}: {
  icon: React.ReactNode;
  title: string;
  desc?: string;
  onClick: () => void;
  primary?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`group flex items-center rounded-[14px] border text-left shadow-sm transition-colors ${
        primary
          ? 'col-span-2 min-h-[64px] gap-3.5 border-[var(--accent)] bg-[var(--accent)] px-[18px] py-2.5 text-white shadow-[0_3px_10px_var(--accent-glow)] hover:bg-[var(--accent-hover)]'
          : 'min-h-[60px] gap-3 border-[var(--border)] bg-[var(--card)] px-4 py-2.5 hover:border-[var(--accent-glow)]'
      }`}
    >
      <div
        className={`flex shrink-0 items-center justify-center ${
          primary ? 'text-white' : 'text-[var(--accent)]'
        }`}
      >
        {icon}
      </div>
      <div className="min-w-0 flex-1">
        <div
          className={`${primary ? 'text-base font-bold' : 'text-[0.90625rem] font-semibold'} leading-tight ${
            primary ? 'text-white' : 'text-[var(--text)]'
          }`}
        >
          {title}
        </div>
        {desc && (
          <div
            className={`mt-1 text-xs leading-snug ${
              primary ? 'text-white/75' : 'text-[var(--text-3)]'
            }`}
          >
            {desc}
          </div>
        )}
      </div>
      {primary && <ChevronRight size={17} className="shrink-0 text-white/80" />}
    </button>
  );
}

function FolderTile({
  count,
  name,
  desc,
  icon,
  accent = false,
  onClick,
}: {
  count: number | string | null;
  name: string;
  desc: string;
  icon: React.ReactNode;
  accent?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group flex min-h-[76px] w-full items-center gap-3.5 rounded-[14px] border border-[var(--border)] bg-[var(--card)] p-4 text-left shadow-sm transition-colors hover:border-[var(--border-2)] hover:bg-[var(--card-2)]"
    >
      <div
        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-[11px] ${
          accent
            ? 'bg-[var(--accent-tint)] text-[var(--accent)]'
            : 'border border-[var(--border)] bg-[var(--card-2)] text-[var(--text-2)]'
        }`}
      >
        {icon}
      </div>
      <div className="min-w-0 flex-1">
        <div className="text-base font-semibold leading-tight text-[var(--text)]">
          {name}
        </div>
        <div className="mt-1 truncate text-[0.78125rem] leading-snug text-[var(--text-2)]">
          {desc}
        </div>
      </div>
      {count !== null && (
        <span className="shrink-0 rounded-md bg-[var(--card-2)] px-2 py-1 font-mono text-[0.6875rem] font-bold text-[var(--text-2)]">
          {count}
        </span>
      )}
      <ChevronRight
        size={16}
        className="shrink-0 text-[var(--text-3)] transition-transform group-hover:translate-x-0.5"
      />
    </button>
  );
}

function AddFolderTile({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group flex min-h-12 w-full items-center justify-center gap-2 rounded-[14px] border border-dashed border-[var(--border-2)] bg-[var(--card)] px-4 py-3 text-[0.75rem] font-semibold text-[var(--text-3)] transition-colors hover:border-[var(--accent)] hover:bg-[var(--card-2)] hover:text-[var(--accent)]"
    >
      <Plus size={15} strokeWidth={2.5} />
      Add custom folder
    </button>
  );
}

function RecentProjectCard({
  project,
  onClick,
}: {
  project: Project;
  onClick: () => void;
}) {
  const status = project.statusCounts || { pending: 0, wip: 0, done: 0 };
  const total = project._count?.items || 0;
  const open = Math.max(0, total - status.done);
  const progress = total > 0 ? Math.round((status.done / total) * 100) : 0;
  const updated = new Date(project.updatedAt);
  const updatedLabel = Number.isNaN(updated.getTime())
    ? 'Recently updated'
    : `Edited ${updated.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
      })}`;

  return (
    <button
      type="button"
      onClick={onClick}
      className="w-full rounded-[14px] border border-[var(--border)] bg-[var(--card)] px-4 py-3.5 text-left shadow-sm transition-colors hover:border-[var(--accent-glow)]"
    >
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <div className="truncate text-[0.9375rem] font-semibold text-[var(--text)]">
            {project.lot ? `Lot ${project.lot} · ` : ''}
            {project.community || project.address}
          </div>
          <div className="mt-1 truncate text-[0.75rem] text-[var(--text-2)]">
            {updatedLabel} · {open} open {open === 1 ? 'item' : 'items'}
          </div>
        </div>
        <div
          role="progressbar"
          aria-label={`${progress}% complete`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={progress}
          className="h-2 w-[90px] max-w-[28%] shrink-0 overflow-hidden rounded-full bg-[var(--card-3)]"
        >
          <div
            className="h-full rounded-full bg-[var(--accent)]"
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>
    </button>
  );
}

function Modal({
  onClose,
  title,
  subtitle,
  children,
}: {
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useDialogFocus<HTMLDivElement>({
    onClose,
    initialFocusRef: closeButtonRef,
  });

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-[100] flex items-end justify-center bg-black/55 p-0 backdrop-blur-[2px] sm:items-center sm:p-4 animate-fade-up"
      style={{ animationDuration: '0.15s' }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="home-modal-title"
        aria-describedby={subtitle ? 'home-modal-subtitle' : undefined}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-[20px] border border-[var(--border)] bg-[var(--card)] shadow-2xl sm:max-w-lg sm:rounded-[20px]"
      >
        <div className="flex items-start justify-between gap-3 border-b border-[var(--border)] px-4 py-3.5 sm:px-5">
          <div className="min-w-0">
            <h3
              id="home-modal-title"
              className="text-[1.0625rem] font-bold leading-tight text-[var(--text)]"
            >
              {title}
            </h3>
            {subtitle && (
              <p
                id="home-modal-subtitle"
                className="mt-1 text-xs leading-relaxed text-[var(--text-2)]"
              >
                {subtitle}
              </p>
            )}
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--card-2)] text-[var(--text-2)] transition-colors hover:bg-[var(--card-3)]"
          >
            <X size={18} />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-4 sm:p-5">{children}</div>
      </div>
    </div>
  );
}

function HomeCardMini({
  project,
  onClick,
}: {
  project: Project;
  onClick: () => void;
}) {
  const s = project.statusCounts || { pending: 0, wip: 0, done: 0 };
  const total = project._count?.items || 0;
  const pct = total > 0 ? Math.round((s.done / total) * 100) : 0;
  return (
    <button
      onClick={onClick}
      className="w-full text-left bg-[var(--card-2)] hover:bg-[var(--card-3)] border border-[var(--border)] rounded-xl p-3.5 transition-colors group"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="font-semibold text-[0.9375rem] text-[var(--text)] truncate leading-tight">
            {project.address}
          </div>
          {(project.community || project.lot) && (
            <div className="flex items-center gap-1 text-[0.6875rem] text-[var(--text-2)] mt-1">
              <MapPin size={11} className="text-[var(--accent)]" />
              {project.community}
              {project.lot ? ` · Lot ${project.lot}` : ''}
            </div>
          )}
          <div className="flex flex-wrap gap-3 mt-2 text-[0.625rem] text-[var(--text-3)] font-mono font-semibold">
            <span>
              {s.done}/{total} done
            </span>
            {(project._count?.files || 0) > 0 && (
              <span>
                {project._count?.files} {project._count?.files === 1 ? 'file' : 'files'}
              </span>
            )}
          </div>
        </div>
        <div className="font-display font-extrabold text-2xl text-[var(--accent)] leading-none tabular-nums shrink-0">
          {pct}%
        </div>
      </div>
      {total > 0 && (
        <div className="mt-3 h-1 bg-[var(--card)] rounded-full overflow-hidden">
          <div
            className="h-full bg-[var(--accent)] rounded-full"
            style={{ width: `${pct}%` }}
          />
        </div>
      )}
    </button>
  );
}

function EditPicker({
  projects,
  onPick,
}: {
  projects: Project[];
  onPick: (id: string) => void;
}) {
  const [q, setQ] = useState('');
  const filtered = projects.filter((p) => {
    const s = q.toLowerCase();
    return (
      !s ||
      p.address.toLowerCase().includes(s) ||
      (p.community || '').toLowerCase().includes(s) ||
      (p.lot || '').toLowerCase().includes(s)
    );
  });
  return (
    <>
      <div className="relative mb-3">
        <Search
          size={16}
          className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-3)]"
        />
        <input
          autoFocus
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search by address, community, or lot…"
          className="w-full bg-[var(--card-2)] border border-[var(--border)] rounded-xl pl-9 pr-3 py-2.5 text-sm text-[var(--text)] placeholder:text-[var(--text-3)] focus:outline-none focus:border-[var(--accent)]"
        />
      </div>
      {filtered.length === 0 ? (
        <EmptyState
          icon={<Search size={28} />}
          msg="No matches."
          hint="Try a different search or create a new project."
        />
      ) : (
        <div className="space-y-2">
          {filtered.map((p) => (
            <HomeCardMini key={p.id} project={p} onClick={() => onPick(p.id)} />
          ))}
        </div>
      )}
    </>
  );
}

function EmptyState({
  icon,
  msg,
  hint,
}: {
  icon?: React.ReactNode;
  msg: string;
  hint?: string;
}) {
  return (
    <div className="text-center py-10 px-4">
      {icon && (
        <div className="mx-auto w-12 h-12 rounded-2xl bg-[var(--card-2)] flex items-center justify-center text-[var(--text-3)] mb-3">
          {icon}
        </div>
      )}
      <p className="text-sm font-semibold text-[var(--text-2)]">{msg}</p>
      {hint && <p className="text-xs text-[var(--text-3)] mt-1.5 leading-relaxed">{hint}</p>}
    </div>
  );
}
