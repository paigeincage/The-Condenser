import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CalendarDays,
  Check,
  FolderOpen,
  House,
  Loader2,
  Plus,
  Search,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { listPlaybooks, type PlaybookSummary } from '../api/playbooks';
import { listProjects } from '../api/projects';
import type { Project } from '../types';

export function Playbooks() {
  const navigate = useNavigate();
  const [templates, setTemplates] = useState<PlaybookSummary[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;

    Promise.all([listPlaybooks(), listProjects()])
      .then(([playbookResult, projectResult]) => {
        if (cancelled) return;
        setTemplates(playbookResult.playbooks);
        setProjects(projectResult.projects);
      })
      .catch((loadError: unknown) => {
        if (cancelled) return;
        setError(loadError instanceof Error ? loadError.message : 'Could not load Playbooks');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => { cancelled = true; };
  }, []);

  const template = templates[0] ?? null;
  const visibleProjects = useMemo(() => {
    const search = query.trim().toLowerCase();
    return projects
      .filter((project) => {
        if (!search) return true;
        return [project.address, project.community, project.lot, project.stage]
          .some((value) => value?.toLowerCase().includes(search));
      })
      .sort((left, right) => {
        const planOrder = Number(Boolean(right.playbook)) - Number(Boolean(left.playbook));
        return planOrder || left.address.localeCompare(right.address);
      });
  }, [projects, query]);

  const activePlans = projects.filter((project) => project.playbook).length;

  if (loading) {
    return (
      <div className="grid min-h-[65vh] place-items-center">
        <div className="text-center">
          <Loader2 size={30} className="mx-auto animate-spin text-[var(--accent)]" />
          <p className="mt-3 text-sm text-[var(--text-3)]">Opening Playbooks…</p>
        </div>
      </div>
    );
  }

  if (error || !template) {
    return (
      <div className="mx-auto max-w-lg py-16 text-center">
        <BookOpen size={36} className="mx-auto text-[var(--accent)]" />
        <h1 className="font-display mt-3 text-3xl font-black uppercase text-[var(--text)]">
          Playbooks unavailable
        </h1>
        <p className="mt-2 text-sm text-[var(--text-3)]">
          {error || 'No playbook templates are available yet.'}
        </p>
        <button type="button" onClick={() => navigate('/')} className="app-btn-ghost mt-5">
          <ArrowLeft size={17} /> Back home
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl py-4 sm:py-8">
      <header className="mb-5 flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={() => navigate('/')}
            aria-label="Back to Home"
            className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border-2 border-[var(--border)] bg-[var(--card)] text-[var(--text)] transition hover:border-[var(--accent)]"
          >
            <ArrowLeft size={19} />
          </button>
          <div className="min-w-0">
            <div className="font-mono text-[9px] font-bold uppercase tracking-[0.14em] text-[var(--accent)]">
              Guided field systems
            </div>
            <h1 className="font-display text-3xl font-black uppercase tracking-tight text-[var(--text)] sm:text-5xl">
              Playbooks
            </h1>
          </div>
        </div>
        <button type="button" onClick={() => navigate('/new')} className="app-btn-primary !min-h-11 !px-3 text-xs sm:!px-4">
          <Plus size={17} /> <span className="hidden sm:inline">New project</span><span className="sm:hidden">New</span>
        </button>
      </header>

      <section className="relative overflow-hidden rounded-3xl bg-[var(--accent-deep)] p-6 text-white shadow-2xl sm:p-9" aria-labelledby="featured-playbook-heading">
        <div className="absolute -right-14 -top-20 h-64 w-64 rounded-full bg-white/5" />
        <div className="absolute -bottom-24 right-24 h-52 w-52 rounded-full bg-white/[0.035]" />
        <div className="relative grid gap-8 lg:grid-cols-[1fr_auto] lg:items-end">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 font-mono text-[9px] font-bold uppercase tracking-[0.14em]">
              <Sparkles size={13} /> Available playbook
            </div>
            <h2 id="featured-playbook-heading" className="font-display mt-4 text-4xl font-black uppercase tracking-tight sm:text-6xl">
              {template.name}
            </h2>
            <p className="mt-3 max-w-xl text-sm leading-6 text-white/70">{template.description}</p>
            <div className="mt-6 flex flex-wrap gap-x-7 gap-y-4 border-t border-white/15 pt-5">
              <TemplateStat value={template.maxDay} label="Planned days" />
              <TemplateStat value={template.taskCount ?? '—'} label="Template tasks" />
              <TemplateStat value={template.phaseCount ?? '—'} label="Build phases" />
            </div>
          </div>
          <div className="rounded-2xl border border-white/15 bg-white/10 p-4 backdrop-blur-sm lg:w-64">
            <div className="flex items-center gap-3">
              <div className="grid h-11 w-11 place-items-center rounded-xl bg-white/15"><BookOpen size={21} /></div>
              <div><strong className="font-mono text-2xl">{activePlans}</strong><span className="ml-2 text-xs text-white/65">active {activePlans === 1 ? 'plan' : 'plans'}</span></div>
            </div>
            <p className="mt-3 text-xs leading-5 text-white/65">Choose a home below to set up this playbook or continue an existing plan.</p>
          </div>
        </div>
      </section>

      <section className="mt-7" aria-labelledby="choose-project-heading">
        <div className="mb-3 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="font-mono text-[9px] font-bold uppercase tracking-[0.14em] text-[var(--accent)]">Put it to work</div>
            <h2 id="choose-project-heading" className="font-display mt-1 text-2xl font-black uppercase text-[var(--text)] sm:text-3xl">Choose a project</h2>
            <p className="mt-1 text-xs text-[var(--text-3)]">Each home keeps its own schedule, selections, progress, notes, and evidence.</p>
          </div>
          {projects.length > 0 && (
            <label className="relative block sm:w-80">
              <span className="sr-only">Search projects</span>
              <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-3)]" />
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search address, community, or lot"
                className="min-h-11 w-full rounded-xl border-2 border-[var(--border)] bg-[var(--card)] pl-10 pr-3 text-sm text-[var(--text)] outline-none transition placeholder:text-[var(--text-3)] focus:border-[var(--accent)]"
              />
            </label>
          )}
        </div>

        {projects.length === 0 ? (
          <div className="app-card py-14 text-center">
            <House size={34} className="mx-auto text-[var(--accent)]" />
            <h3 className="font-display mt-3 text-2xl font-extrabold uppercase text-[var(--text)]">Add a home first</h3>
            <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-[var(--text-3)]">A playbook belongs to a project so its dates, progress, and field evidence stay with the right address.</p>
            <button type="button" onClick={() => navigate('/new')} className="app-btn-primary mt-5"><Plus size={17} /> Create project</button>
          </div>
        ) : visibleProjects.length === 0 ? (
          <div className="app-card py-12 text-center">
            <Search size={30} className="mx-auto text-[var(--text-3)]" />
            <h3 className="font-display mt-3 text-xl font-extrabold uppercase text-[var(--text)]">No matching projects</h3>
            <button type="button" onClick={() => setQuery('')} className="app-btn-ghost mt-4">Clear search</button>
          </div>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {visibleProjects.map((project) => (
              <ProjectPlaybookCard
                key={project.id}
                project={project}
                onOpen={() => navigate(`/project/${project.id}/playbook`)}
              />
            ))}
          </div>
        )}
      </section>

      <aside className="mt-7 flex items-start gap-3 rounded-2xl border-2 border-[var(--amber)] bg-[color-mix(in_srgb,var(--amber)_9%,var(--card))] p-4">
        <ShieldAlert size={20} className="mt-0.5 shrink-0 text-[var(--amber)]" />
        <div>
          <strong className="text-sm text-[var(--text)]">Planning aid</strong>
          <p className="mt-1 text-xs leading-5 text-[var(--text-2)]">Playbooks support field planning and documentation. Always follow approved plans, permits, inspections, contracts, manufacturer instructions, local code, and the responsible professionals for each project.</p>
        </div>
      </aside>
    </div>
  );
}

function TemplateStat({ value, label }: { value: number | string; label: string }) {
  return <div><strong className="font-mono text-2xl">{value}</strong><span className="ml-2 text-xs text-white/60">{label}</span></div>;
}

function ProjectPlaybookCard({ project, onOpen }: { project: Project; onOpen: () => void }) {
  const hasPlan = Boolean(project.playbook);
  const details = [
    project.community,
    project.lot ? `Lot ${project.lot}` : '',
    project.stage,
  ].filter(Boolean);

  return (
    <button
      type="button"
      onClick={onOpen}
      className="group app-card flex min-h-40 w-full flex-col !p-5 text-left transition hover:!border-[var(--accent)]"
      aria-label={`${hasPlan ? 'Continue' : 'Set up'} build plan for ${project.address}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${hasPlan ? 'bg-[var(--accent)] text-white' : 'bg-[var(--accent-tint)] text-[var(--accent)]'}`}>
          {hasPlan ? <Check size={21} strokeWidth={2.5} /> : <FolderOpen size={21} />}
        </div>
        <span className={`rounded-full px-2.5 py-1 font-mono text-[9px] font-bold uppercase tracking-wider ${hasPlan ? 'bg-[var(--green)]/10 text-[var(--green)]' : 'bg-[var(--card-2)] text-[var(--text-3)]'}`}>
          {hasPlan ? 'Plan active' : 'Ready to start'}
        </span>
      </div>
      <div className="mt-4 min-w-0 flex-1">
        <h3 className="truncate text-base font-extrabold text-[var(--text)]">{project.address}</h3>
        <p className="mt-1 truncate text-xs text-[var(--text-3)]">{details.join(' · ') || 'Project details not set'}</p>
        {project.playbook && (
          <p className="mt-2 inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--accent)]">
            <CalendarDays size={13} /> Started {formatDate(project.playbook.startDate)}
          </p>
        )}
      </div>
      <div className="mt-4 flex items-center justify-between border-t border-[var(--border)] pt-3">
        <span className="text-xs font-extrabold uppercase tracking-wide text-[var(--text)]">{hasPlan ? 'Continue plan' : 'Set up plan'}</span>
        <ArrowRight size={17} className="text-[var(--accent)] transition-transform group-hover:translate-x-1" />
      </div>
    </button>
  );
}

function formatDate(value: string) {
  const date = new Date(`${value.slice(0, 10)}T12:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}
