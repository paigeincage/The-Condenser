import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  CalendarDays,
  Camera,
  Check,
  ChevronRight,
  ClipboardCheck,
  FileCheck2,
  Flag,
  Loader2,
  LockKeyhole,
  RotateCcw,
  Settings2,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import { getProject } from '../api/projects';
import {
  applyPlaybook,
  getPlaybookTemplate,
  getProjectPlaybook,
  updateProjectPlaybookSchedule,
  updateProjectPlaybookTask,
} from '../api/playbooks';
import type {
  PlaybookCatalog,
  PlaybookOptionValue,
  PlaybookScheduleMode,
  PlaybookTaskStatus,
  ProjectPlaybook as ProjectPlaybookType,
  ProjectPlaybookTask,
} from '../api/playbooks';
import type { Project } from '../types';
import { TaskDetailModal } from '../components/playbooks/TaskDetailModal';
import { useUI } from '../stores/ui';

type BoardTab = 'today' | 'next' | 'blocked' | 'all';

const TEMPLATE_KEY = 'home-build-89';
const STATUS_OPTIONS: Array<{ value: PlaybookTaskStatus; label: string }> = [
  { value: 'pending', label: 'Pending' },
  { value: 'in_progress', label: 'In progress' },
  { value: 'complete', label: 'Complete' },
  { value: 'skipped', label: 'Skipped' },
];

function localToday(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}

function dateOnly(value: string | null | undefined): string {
  return value?.slice(0, 10) || '';
}

function formatDate(value: string): string {
  const key = dateOnly(value);
  const [year, month, day] = key.split('-').map(Number);
  if (!year || !month || !day) return value;
  return new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
    .format(new Date(year, month - 1, day));
}

function isFinished(task: ProjectPlaybookTask): boolean {
  return task.status === 'complete' || task.status === 'skipped';
}

function statusLabel(status: PlaybookTaskStatus): string {
  return STATUS_OPTIONS.find((option) => option.value === status)?.label || status;
}

function taskTypeLabel(value: string): string {
  return value.replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function taskStatusClass(status: PlaybookTaskStatus): string {
  if (status === 'complete') return 'border-[var(--green)] bg-[color-mix(in_srgb,var(--green)_10%,var(--card))] text-[var(--green)]';
  if (status === 'in_progress') return 'border-[var(--accent)] bg-[var(--accent-tint)] text-[var(--accent)]';
  if (status === 'skipped') return 'border-[var(--border-2)] bg-[var(--card-3)] text-[var(--text-3)]';
  return 'border-[var(--border)] bg-[var(--card-2)] text-[var(--text-2)]';
}

function defaultOptions(catalog: PlaybookCatalog): Record<string, PlaybookOptionValue> {
  return Object.fromEntries(catalog.options.map((option) => [option.key, option.defaultValue]));
}

interface ConfirmationDialogProps {
  catalog: PlaybookCatalog;
  startDate: string;
  scheduleMode: PlaybookScheduleMode;
  options: Record<string, PlaybookOptionValue>;
  loading: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

function ConfirmationDialog({
  catalog,
  startDate,
  scheduleMode,
  options,
  loading,
  onCancel,
  onConfirm,
}: ConfirmationDialogProps) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !loading) onCancel();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [loading, onCancel]);

  const optionLabel = (key: string, value: PlaybookOptionValue) => {
    const definition = catalog.options.find((option) => option.key === key);
    if (!definition) return String(value);
    if (definition.type === 'boolean') return value ? 'Included' : 'Not included';
    return definition.choices?.find((choice) => choice.value === value)?.label || String(value);
  };

  return (
    <div className="fixed inset-0 z-[80] flex items-end justify-center bg-black/65 p-0 backdrop-blur-sm sm:items-center sm:p-5">
      <div role="dialog" aria-modal="true" aria-labelledby="apply-playbook-title" className="w-full max-w-lg rounded-t-3xl border-2 border-[var(--border)] bg-[var(--card)] p-5 shadow-2xl sm:rounded-3xl sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-[var(--accent)]">Confirm build plan</div>
            <h2 id="apply-playbook-title" className="font-display mt-1 text-3xl font-black uppercase text-[var(--text)]">Apply {catalog.name}?</h2>
          </div>
          <button type="button" onClick={onCancel} disabled={loading} aria-label="Close confirmation" className="grid h-11 w-11 place-items-center rounded-xl border-2 border-[var(--border)] text-[var(--text-2)] disabled:opacity-40"><X size={19} /></button>
        </div>
        <p className="mt-3 text-sm leading-6 text-[var(--text-2)]">This creates a dated task schedule for this home. You can update task statuses, notes, evidence, and the schedule afterward.</p>
        <dl className="mt-4 grid grid-cols-2 gap-2 rounded-2xl border border-[var(--border)] bg-[var(--card-2)] p-3 text-xs">
          <div><dt className="text-[var(--text-3)]">Start date</dt><dd className="mt-1 font-bold text-[var(--text)]">{formatDate(startDate)}</dd></div>
          <div><dt className="text-[var(--text-3)]">Schedule</dt><dd className="mt-1 font-bold text-[var(--text)]">{scheduleMode === 'weekdays' ? 'Weekdays only' : 'Calendar days'}</dd></div>
          {catalog.options.map((option) => (
            <div key={option.key} className="col-span-2 border-t border-[var(--border)] pt-2 sm:col-span-1">
              <dt className="text-[var(--text-3)]">{option.label}</dt>
              <dd className="mt-1 font-bold text-[var(--text)]">{optionLabel(option.key, options[option.key] ?? option.defaultValue)}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-5 grid grid-cols-2 gap-2">
          <button type="button" onClick={onCancel} disabled={loading} className="app-btn-ghost !min-h-12 disabled:opacity-40">Go back</button>
          <button type="button" onClick={onConfirm} disabled={loading} className="app-btn-primary !min-h-12 disabled:opacity-60">
            {loading ? <Loader2 size={18} className="animate-spin" /> : <Check size={18} />}
            {loading ? 'Applying…' : 'Apply plan'}
          </button>
        </div>
      </div>
    </div>
  );
}

interface ScheduleDialogProps {
  playbook: ProjectPlaybookType;
  loading: boolean;
  onCancel: () => void;
  onSave: (startDate: string, scheduleMode: PlaybookScheduleMode) => void;
}

function ScheduleDialog({ playbook, loading, onCancel, onSave }: ScheduleDialogProps) {
  const [startDate, setStartDate] = useState(dateOnly(playbook.startDate));
  const [scheduleMode, setScheduleMode] = useState(playbook.scheduleMode);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !loading) onCancel();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [loading, onCancel]);

  return (
    <div className="fixed inset-0 z-[80] flex items-end justify-center bg-black/65 p-0 backdrop-blur-sm sm:items-center sm:p-5">
      <div role="dialog" aria-modal="true" aria-labelledby="adjust-schedule-title" className="w-full max-w-md rounded-t-3xl border-2 border-[var(--border)] bg-[var(--card)] p-5 shadow-2xl sm:rounded-3xl sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div><div className="font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-[var(--accent)]">Build dates</div><h2 id="adjust-schedule-title" className="font-display mt-1 text-3xl font-black uppercase text-[var(--text)]">Adjust schedule</h2></div>
          <button type="button" onClick={onCancel} disabled={loading} aria-label="Close schedule editor" className="grid h-11 w-11 place-items-center rounded-xl border-2 border-[var(--border)] text-[var(--text-2)]"><X size={19} /></button>
        </div>
        <label className="mt-5 block text-[10px] font-bold uppercase tracking-wider text-[var(--text-3)]">
          Start date
          <input type="date" required value={startDate} onChange={(event) => setStartDate(event.target.value)} className="mt-1 min-h-12 w-full rounded-xl border-2 border-[var(--border)] bg-[var(--card-2)] px-3 text-sm text-[var(--text)] outline-none focus:border-[var(--accent)]" />
        </label>
        <fieldset className="mt-4">
          <legend className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-3)]">Count days as</legend>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {(['weekdays', 'calendar'] as const).map((mode) => (
              <button key={mode} type="button" role="radio" aria-checked={scheduleMode === mode} onClick={() => setScheduleMode(mode)} className={`min-h-12 rounded-xl border-2 px-3 text-sm font-bold ${scheduleMode === mode ? 'border-[var(--accent)] bg-[var(--accent-tint)] text-[var(--accent)]' : 'border-[var(--border)] bg-[var(--card-2)] text-[var(--text-2)]'}`}>
                {mode === 'weekdays' ? 'Weekdays only' : 'Calendar days'}
              </button>
            ))}
          </div>
        </fieldset>
        <p className="mt-4 text-xs leading-5 text-[var(--text-3)]">Changing the schedule recalculates planned dates. Completed work and evidence remain attached to their tasks.</p>
        <div className="mt-5 grid grid-cols-2 gap-2">
          <button type="button" onClick={onCancel} disabled={loading} className="app-btn-ghost !min-h-12">Cancel</button>
          <button type="button" onClick={() => onSave(startDate, scheduleMode)} disabled={loading || !startDate} className="app-btn-primary !min-h-12 disabled:opacity-50">{loading ? <Loader2 size={18} className="animate-spin" /> : <RotateCcw size={18} />}{loading ? 'Updating…' : 'Update dates'}</button>
        </div>
      </div>
    </div>
  );
}

interface TaskCardProps {
  task: ProjectPlaybookTask;
  today: string;
  updating: boolean;
  onOpen: () => void;
  onStatusChange: (status: PlaybookTaskStatus) => void;
}

function TaskCard({ task, today, updating, onOpen, onStatusChange }: TaskCardProps) {
  const planned = dateOnly(task.plannedDate);
  const overdue = !isFinished(task) && planned < today;
  const dueToday = !isFinished(task) && planned === today;
  return (
    <article className={`app-card !p-0 ${task.isBlocked ? '!border-[color-mix(in_srgb,var(--amber)_55%,var(--border))]' : ''}`}>
      <div className="grid sm:grid-cols-[105px_1fr]">
        <div className={`flex items-center justify-between gap-3 border-b border-[var(--border)] px-4 py-3 sm:block sm:border-b-0 sm:border-r sm:py-4 ${overdue ? 'bg-[color-mix(in_srgb,var(--red)_8%,var(--card))]' : dueToday ? 'bg-[var(--accent-tint)]' : 'bg-[var(--card-2)]'}`}>
          <div>
            <div className="font-display text-2xl font-black leading-none text-[var(--text)]">Day {task.day}</div>
            <div className="mt-1 font-mono text-[9px] font-bold uppercase tracking-wide text-[var(--text-3)]">{formatDate(task.plannedDate)}</div>
          </div>
          {(overdue || dueToday) && <span className={`rounded-full px-2 py-1 text-[9px] font-extrabold uppercase ${overdue ? 'bg-[var(--red)] text-white' : 'bg-[var(--accent)] text-white'}`}>{overdue ? 'Overdue' : 'Today'}</span>}
        </div>

        <div className="min-w-0 p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="rounded-full border border-[var(--border)] bg-[var(--card-2)] px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-[var(--text-3)]">{taskTypeLabel(task.taskType)}</span>
                {task.critical && <span className="inline-flex items-center gap-1 rounded-full bg-[color-mix(in_srgb,var(--red)_11%,transparent)] px-2 py-0.5 text-[9px] font-bold uppercase text-[var(--red)]"><Flag size={10} /> Critical</span>}
                {task.requiresEvidence && <span className="inline-flex items-center gap-1 rounded-full bg-[var(--accent-tint)] px-2 py-0.5 text-[9px] font-bold uppercase text-[var(--accent)]"><FileCheck2 size={10} /> Evidence</span>}
                {task.evidence.length > 0 && <span className="font-mono text-[9px] text-[var(--text-3)]">{task.evidence.length} attached</span>}
              </div>
              <h3 className="font-display mt-2 text-xl font-extrabold uppercase leading-tight text-[var(--text)]">{task.title}</h3>
              <p className="mt-1 text-xs font-semibold text-[var(--text-3)]">{task.trade} · {task.phaseName}</p>
            </div>
            {task.isBlocked ? <LockKeyhole size={19} className="shrink-0 text-[var(--amber)]" aria-label="Blocked" /> : task.status === 'complete' ? <Check size={20} className="shrink-0 text-[var(--green)]" aria-label="Complete" /> : null}
          </div>

          {task.isBlocked && task.blockedBy.length > 0 && (
            <div className="mt-3 rounded-xl bg-[color-mix(in_srgb,var(--amber)_9%,var(--card))] px-3 py-2 text-xs leading-5 text-[var(--text-2)]">
              <strong className="text-[var(--amber)]">Waiting on:</strong> {task.blockedBy.map((item) => item.title).join(', ')}
            </div>
          )}

          <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <button type="button" onClick={onOpen} className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border-2 border-[var(--border)] bg-[var(--card-2)] px-3 text-xs font-bold text-[var(--text)] hover:border-[var(--accent)] hover:text-[var(--accent)]">
              Details & evidence <ChevronRight size={14} />
            </button>
            <label className="flex min-h-11 items-center gap-2 text-[10px] font-bold uppercase tracking-wider text-[var(--text-3)]">
              Status
              <span className="relative flex-1 sm:flex-none">
                {updating && <Loader2 size={14} className="absolute left-2.5 top-1/2 z-10 -translate-y-1/2 animate-spin text-[var(--accent)]" />}
                <select
                  value={task.status}
                  onChange={(event) => onStatusChange(event.target.value as PlaybookTaskStatus)}
                  disabled={updating}
                  aria-label={`Status for ${task.title}`}
                  className={`min-h-11 w-full appearance-none rounded-xl border-2 py-2 pl-3 pr-8 text-xs font-bold outline-none sm:w-auto ${updating ? 'pl-8' : ''} ${taskStatusClass(task.status)}`}
                >
                  {STATUS_OPTIONS.map((option) => <option key={option.value} value={option.value} disabled={option.value === 'complete' && task.isBlocked}>{option.label}</option>)}
                </select>
              </span>
            </label>
          </div>
        </div>
      </div>
    </article>
  );
}

export function ProjectPlaybook() {
  const { id: projectId = '' } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const addToast = useUI((state) => state.addToast);
  const [project, setProject] = useState<Project | null>(null);
  const [catalog, setCatalog] = useState<PlaybookCatalog | null>(null);
  const [playbook, setPlaybook] = useState<ProjectPlaybookType | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [startDate, setStartDate] = useState(localToday());
  const [scheduleMode, setScheduleMode] = useState<PlaybookScheduleMode>('weekdays');
  const [options, setOptions] = useState<Record<string, PlaybookOptionValue>>({});
  const [confirmingApply, setConfirmingApply] = useState(false);
  const [applying, setApplying] = useState(false);
  const [activeTab, setActiveTab] = useState<BoardTab>('today');
  const [updatingTaskId, setUpdatingTaskId] = useState<string | null>(null);
  const [detailTaskId, setDetailTaskId] = useState<string | null>(null);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [rescheduling, setRescheduling] = useState(false);

  const loadPage = useCallback(async () => {
    if (!projectId) return;
    setLoading(true);
    setLoadError('');
    try {
      const [projectResult, catalogResult, projectPlaybook] = await Promise.all([
        getProject(projectId),
        getPlaybookTemplate(TEMPLATE_KEY),
        getProjectPlaybook(projectId),
      ]);
      setProject(projectResult.project);
      setCatalog(catalogResult.playbook);
      setPlaybook(projectPlaybook);
      if (projectPlaybook) {
        setStartDate(dateOnly(projectPlaybook.startDate));
        setScheduleMode(projectPlaybook.scheduleMode);
        setOptions(projectPlaybook.options);
      } else {
        setStartDate(dateOnly(projectResult.project.startDate) || localToday());
        setOptions(defaultOptions(catalogResult.playbook));
      }
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Could not load the build plan');
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  const reloadPlaybook = useCallback(async () => {
    if (!projectId) return;
    const current = await getProjectPlaybook(projectId);
    setPlaybook(current);
  }, [projectId]);

  useEffect(() => { void loadPage(); }, [loadPage]);

  const today = localToday();
  const taskSets = useMemo(() => {
    const tasks = [...(playbook?.tasks || [])].sort((a, b) => a.day - b.day || a.title.localeCompare(b.title));
    const unfinished = tasks.filter((task) => !isFinished(task));
    return {
      today: unfinished.filter((task) => dateOnly(task.plannedDate) <= today),
      next: unfinished.filter((task) => !task.isBlocked && dateOnly(task.plannedDate) > today),
      blocked: unfinished.filter((task) => task.isBlocked),
      all: tasks,
    };
  }, [playbook?.tasks, today]);

  const visibleTasks = taskSets[activeTab];
  const allGroups = useMemo(() => {
    if (activeTab !== 'all') return [];
    const groups = new Map<string, ProjectPlaybookTask[]>();
    visibleTasks.forEach((task) => {
      const existing = groups.get(task.phaseName) || [];
      existing.push(task);
      groups.set(task.phaseName, existing);
    });
    return [...groups.entries()].sort(([, left], [, right]) => (left[0]?.day || 0) - (right[0]?.day || 0));
  }, [activeTab, visibleTasks]);

  const detailTask = playbook?.tasks.find((task) => task.id === detailTaskId) || null;

  const applySelectedPlaybook = async () => {
    if (!catalog || !projectId || !startDate) return;
    setApplying(true);
    try {
      const result = await applyPlaybook(projectId, {
        templateKey: catalog.key,
        startDate,
        scheduleMode,
        options,
      });
      setPlaybook(result.playbook);
      setConfirmingApply(false);
      addToast('Build plan applied', 'success');
    } catch (error) {
      addToast(error instanceof Error ? error.message : 'Could not apply the build plan', 'error');
    } finally {
      setApplying(false);
    }
  };

  const changeTaskStatus = async (task: ProjectPlaybookTask, status: PlaybookTaskStatus) => {
    if (status === task.status) return;
    if (status === 'complete' && task.isBlocked) {
      addToast(`Complete ${task.blockedBy.map((item) => item.title).join(', ')} first`, 'error');
      return;
    }
    setUpdatingTaskId(task.id);
    try {
      await updateProjectPlaybookTask(projectId, task.id, { status });
      await reloadPlaybook();
      addToast(`Task marked ${statusLabel(status).toLowerCase()}`, 'success');
    } catch (error) {
      addToast(error instanceof Error ? error.message : 'Could not update task', 'error');
    } finally {
      setUpdatingTaskId(null);
    }
  };

  const saveSchedule = async (nextStartDate: string, nextMode: PlaybookScheduleMode) => {
    setRescheduling(true);
    try {
      const result = await updateProjectPlaybookSchedule(projectId, {
        startDate: nextStartDate,
        scheduleMode: nextMode,
      });
      setPlaybook(result.playbook);
      setStartDate(nextStartDate);
      setScheduleMode(nextMode);
      setScheduleOpen(false);
      addToast('Build dates updated', 'success');
    } catch (error) {
      addToast(error instanceof Error ? error.message : 'Could not update build dates', 'error');
    } finally {
      setRescheduling(false);
    }
  };

  if (loading) {
    return <div className="grid min-h-[60vh] place-items-center"><div className="text-center"><Loader2 size={28} className="mx-auto animate-spin text-[var(--accent)]" /><p className="mt-3 text-sm text-[var(--text-3)]">Loading build plan…</p></div></div>;
  }

  if (loadError || !project || !catalog) {
    return (
      <div className="mx-auto max-w-lg py-16 text-center">
        <AlertCircle size={34} className="mx-auto text-[var(--red)]" />
        <h1 className="font-display mt-3 text-3xl font-black uppercase text-[var(--text)]">Build plan unavailable</h1>
        <p className="mt-2 text-sm text-[var(--text-3)]">{loadError || 'The build-plan template could not be loaded.'}</p>
        <div className="mt-5 flex justify-center gap-2"><button type="button" onClick={() => void loadPage()} className="app-btn-primary"><RotateCcw size={17} /> Try again</button><button type="button" onClick={() => navigate(`/project/${projectId}`)} className="app-btn-ghost">Back</button></div>
      </div>
    );
  }

  if (!playbook) {
    return (
      <div className="mx-auto max-w-4xl py-5 sm:py-9">
        <button type="button" onClick={() => navigate(`/project/${projectId}`)} className="mb-5 inline-flex min-h-11 items-center gap-2 text-sm font-bold text-[var(--text-2)] hover:text-[var(--accent)]"><ArrowLeft size={18} /> Back to project</button>
        <header className="relative overflow-hidden rounded-3xl bg-[var(--accent-deep)] p-6 text-white shadow-2xl sm:p-9">
          <div className="absolute -right-16 -top-16 h-52 w-52 rounded-full bg-white/5" />
          <div className="relative max-w-2xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 font-mono text-[9px] font-bold uppercase tracking-[0.14em]"><Sparkles size={13} /> Neutral residential template</div>
            <h1 className="font-display mt-4 text-4xl font-black uppercase tracking-tight sm:text-6xl">{catalog.name}</h1>
            <p className="mt-3 max-w-xl text-sm leading-6 text-white/70">{catalog.description}</p>
            <div className="mt-6 flex flex-wrap gap-5 border-t border-white/15 pt-5 text-sm"><div><strong className="font-mono text-2xl">{catalog.maxDay}</strong><span className="ml-2 text-white/60">planned days</span></div><div><strong className="font-mono text-2xl">{catalog.tasks.length}</strong><span className="ml-2 text-white/60">template tasks</span></div><div><strong className="font-mono text-2xl">{catalog.phases.length}</strong><span className="ml-2 text-white/60">phases</span></div></div>
          </div>
        </header>

        <section className="app-card mt-5 !p-4 sm:!p-6" aria-labelledby="schedule-setup-heading">
          <div className="flex items-start gap-3"><div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[var(--accent-tint)] text-[var(--accent)]"><CalendarDays size={21} /></div><div><h2 id="schedule-setup-heading" className="font-display text-2xl font-extrabold uppercase text-[var(--text)]">Set the schedule</h2><p className="mt-1 text-xs leading-5 text-[var(--text-3)]">Choose the starting point and how elapsed days are counted.</p></div></div>
          <div className="mt-5 grid gap-4 sm:grid-cols-[1fr_1.4fr]">
            <label className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-3)]">Start date<input type="date" required value={startDate} onChange={(event) => setStartDate(event.target.value)} className="mt-1 min-h-12 w-full rounded-xl border-2 border-[var(--border)] bg-[var(--card-2)] px-3 text-sm text-[var(--text)] outline-none focus:border-[var(--accent)]" /></label>
            <fieldset><legend className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-3)]">Count days as</legend><div className="mt-1 grid grid-cols-2 gap-2">{(['weekdays', 'calendar'] as const).map((mode) => <button key={mode} type="button" role="radio" aria-checked={scheduleMode === mode} onClick={() => setScheduleMode(mode)} className={`min-h-12 rounded-xl border-2 px-3 text-sm font-bold ${scheduleMode === mode ? 'border-[var(--accent)] bg-[var(--accent-tint)] text-[var(--accent)]' : 'border-[var(--border)] bg-[var(--card-2)] text-[var(--text-2)]'}`}>{mode === 'weekdays' ? 'Weekdays only' : 'Calendar days'}</button>)}</div></fieldset>
          </div>
        </section>

        <section className="mt-5" aria-labelledby="home-options-heading">
          <div className="mb-3"><h2 id="home-options-heading" className="font-display text-2xl font-extrabold uppercase text-[var(--text)]">Home details</h2><p className="mt-1 text-xs text-[var(--text-3)]">Selections include or remove conditional tasks from the plan.</p></div>
          <div className="grid gap-3 sm:grid-cols-2">
            {catalog.options.map((option) => (
              <div key={option.key} className="app-card !p-4">
                <div className="flex min-h-full items-start justify-between gap-4">
                  <div className="min-w-0"><label htmlFor={`option-${option.key}`} className="text-sm font-extrabold text-[var(--text)]">{option.label}</label><p className="mt-1 text-xs leading-5 text-[var(--text-3)]">{option.description}</p></div>
                  {option.type === 'boolean' ? (
                    <button id={`option-${option.key}`} type="button" role="switch" aria-checked={Boolean(options[option.key])} onClick={() => setOptions((current) => ({ ...current, [option.key]: !current[option.key] }))} className={`relative mt-0.5 h-8 w-14 shrink-0 rounded-full border-2 transition ${options[option.key] ? 'border-[var(--accent)] bg-[var(--accent)]' : 'border-[var(--border-2)] bg-[var(--card-3)]'}`}><span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition ${options[option.key] ? 'left-7' : 'left-1'}`} /></button>
                  ) : (
                    <select id={`option-${option.key}`} value={String(options[option.key] ?? option.defaultValue)} onChange={(event) => setOptions((current) => ({ ...current, [option.key]: event.target.value }))} className="min-h-11 max-w-[45%] shrink-0 rounded-xl border-2 border-[var(--border)] bg-[var(--card-2)] px-2 text-xs font-bold text-[var(--text)] outline-none focus:border-[var(--accent)]">{option.choices?.map((choice) => <option key={choice.value} value={choice.value}>{choice.label}</option>)}</select>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>

        <div className="mt-5 flex items-start gap-3 rounded-2xl border-2 border-[var(--amber)] bg-[color-mix(in_srgb,var(--amber)_9%,var(--card))] p-4"><ShieldAlert size={21} className="mt-0.5 shrink-0 text-[var(--amber)]" /><div><strong className="text-sm text-[var(--text)]">Verify local requirements</strong><p className="mt-1 text-xs leading-5 text-[var(--text-2)]">This is a planning aid, not a substitute for approved plans, permits, inspections, manufacturer instructions, contracts, or local code. Confirm sequencing and required inspections with the responsible professionals and authority for this project.</p></div></div>

        <button type="button" onClick={() => setConfirmingApply(true)} disabled={!startDate} className="app-btn-primary mt-5 w-full !min-h-14 disabled:opacity-45"><ClipboardCheck size={20} /> Review & apply build plan</button>
        {confirmingApply && <ConfirmationDialog catalog={catalog} startDate={startDate} scheduleMode={scheduleMode} options={options} loading={applying} onCancel={() => setConfirmingApply(false)} onConfirm={() => void applySelectedPlaybook()} />}
      </div>
    );
  }

  const summary = playbook.summary;
  const tabs: Array<{ key: BoardTab; label: string; count: number }> = [
    { key: 'today', label: 'Today', count: taskSets.today.length },
    { key: 'next', label: 'Next', count: taskSets.next.length },
    { key: 'blocked', label: 'Blocked', count: taskSets.blocked.length },
    { key: 'all', label: 'All', count: taskSets.all.length },
  ];

  return (
    <div className="mx-auto max-w-6xl py-4 sm:py-8">
      <header className="mb-5 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-3"><button type="button" onClick={() => navigate(`/project/${projectId}`)} aria-label="Back to project" className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border-2 border-[var(--border)] bg-[var(--card)] text-[var(--text)] hover:border-[var(--accent)]"><ArrowLeft size={19} /></button><div className="min-w-0"><div className="font-mono text-[9px] font-bold uppercase tracking-[0.14em] text-[var(--accent)]">{catalog.name}</div><h1 className="font-display truncate text-2xl font-black uppercase text-[var(--text)] sm:text-4xl">{project.address}</h1></div></div>
        <div className="grid grid-cols-2 gap-2 sm:flex"><button type="button" onClick={() => setScheduleOpen(true)} className="app-btn-ghost !min-h-11 !px-3 text-xs"><Settings2 size={16} /> Adjust schedule</button><button type="button" onClick={() => navigate(`/project/${projectId}/walk`)} className="app-btn-primary !min-h-11 !px-3 text-xs"><Camera size={16} /> Open camera walk</button></div>
      </header>

      <section className="app-card !border-[var(--accent-tint-2)] !bg-[var(--accent-tint)] !p-5 sm:!p-6" aria-labelledby="playbook-progress-heading">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div><div className="font-mono text-[9px] font-bold uppercase tracking-[0.14em] text-[var(--accent)]">Build progress</div><h2 id="playbook-progress-heading" className="font-display mt-1 text-4xl font-black uppercase text-[var(--text)]">{summary.percent}% complete</h2><p className="mt-1 text-xs text-[var(--text-3)]">Started {formatDate(playbook.startDate)} · {playbook.scheduleMode === 'weekdays' ? 'Weekdays only' : 'Calendar days'}</p></div>
          <div className="grid grid-cols-4 gap-2 text-center"><div><strong className="font-mono text-lg text-[var(--text)]">{summary.complete}</strong><span className="block text-[8px] font-bold uppercase text-[var(--text-3)]">Complete</span></div><div><strong className="font-mono text-lg text-[var(--accent)]">{summary.inProgress}</strong><span className="block text-[8px] font-bold uppercase text-[var(--text-3)]">Active</span></div><div><strong className="font-mono text-lg text-[var(--amber)]">{summary.blocked}</strong><span className="block text-[8px] font-bold uppercase text-[var(--text-3)]">Blocked</span></div><div><strong className="font-mono text-lg text-[var(--red)]">{summary.overdue}</strong><span className="block text-[8px] font-bold uppercase text-[var(--text-3)]">Overdue</span></div></div>
        </div>
        <div className="mt-5 h-3 overflow-hidden rounded-full border border-[var(--border)] bg-[var(--card)]"><div className="h-full rounded-full bg-gradient-to-r from-[var(--accent-deep)] to-[var(--accent)] transition-[width] duration-500" style={{ width: `${Math.min(100, Math.max(0, summary.percent))}%` }} /></div>
      </section>

      <nav className="sticky top-0 z-20 -mx-[var(--shell-gutter)] mt-5 border-y border-[var(--border)] bg-[var(--bg)]/95 px-[var(--shell-gutter)] py-3 backdrop-blur sm:static sm:mx-0 sm:rounded-2xl sm:border-2 sm:bg-[var(--card)] sm:px-5" aria-label="Build plan views">
        <div className="flex gap-2 overflow-x-auto no-scrollbar">{tabs.map((tab) => <button key={tab.key} type="button" onClick={() => setActiveTab(tab.key)} aria-current={activeTab === tab.key ? 'page' : undefined} className={`inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full border-2 px-4 text-xs font-extrabold uppercase tracking-wider transition ${activeTab === tab.key ? 'border-[var(--accent)] bg-[var(--accent)] text-white' : 'border-[var(--border)] bg-[var(--card-2)] text-[var(--text-2)] hover:border-[var(--accent)]'}`}>{tab.label}<span className={`font-mono ${activeTab === tab.key ? 'text-white/75' : 'text-[var(--text-3)]'}`}>{tab.count}</span></button>)}</div>
      </nav>

      <main className="mt-5">
        {visibleTasks.length === 0 ? (
          <div className="app-card py-14 text-center"><Check size={32} className="mx-auto text-[var(--green)]" /><h2 className="font-display mt-3 text-2xl font-extrabold uppercase text-[var(--text)]">Nothing here right now</h2><p className="mt-1 text-sm text-[var(--text-3)]">{activeTab === 'today' ? 'No overdue or due-today tasks remain.' : activeTab === 'next' ? 'No future unblocked tasks are scheduled.' : activeTab === 'blocked' ? 'No unfinished tasks are blocked.' : 'This plan has no tasks.'}</p></div>
        ) : activeTab === 'all' ? (
          <div className="space-y-8">{allGroups.map(([phaseName, tasks]) => <section key={phaseName} aria-labelledby={`phase-${tasks[0]?.phaseKey}`}><div className="mb-3 flex items-end justify-between border-b-2 border-[var(--border)] pb-2"><div><div className="font-mono text-[9px] font-bold uppercase tracking-[0.14em] text-[var(--accent)]">Days {tasks[0]?.day}–{tasks[tasks.length - 1]?.day}</div><h2 id={`phase-${tasks[0]?.phaseKey}`} className="font-display text-2xl font-black uppercase text-[var(--text)]">{phaseName}</h2></div><span className="font-mono text-xs text-[var(--text-3)]">{tasks.length} tasks</span></div><div className="space-y-3">{tasks.map((task) => <TaskCard key={task.id} task={task} today={today} updating={updatingTaskId === task.id} onOpen={() => setDetailTaskId(task.id)} onStatusChange={(status) => void changeTaskStatus(task, status)} />)}</div></section>)}</div>
        ) : (
          <div className="space-y-3">{visibleTasks.map((task) => <TaskCard key={task.id} task={task} today={today} updating={updatingTaskId === task.id} onOpen={() => setDetailTaskId(task.id)} onStatusChange={(status) => void changeTaskStatus(task, status)} />)}</div>
        )}
      </main>

      {detailTask && <TaskDetailModal projectId={projectId} task={detailTask} onClose={() => setDetailTaskId(null)} onChanged={reloadPlaybook} />}
      {scheduleOpen && <ScheduleDialog playbook={playbook} loading={rescheduling} onCancel={() => setScheduleOpen(false)} onSave={(nextStart, nextMode) => void saveSchedule(nextStart, nextMode)} />}
    </div>
  );
}
