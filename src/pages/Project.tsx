import { useEffect, useState, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ChevronDown, ChevronUp, ChevronRight, ChevronLeft, Send, Plus, X, FileText, Check, Mic, Camera,
  Loader2, Search, MapPin, Zap, Pencil, Copy, Trash2, SlidersHorizontal, ListPlus,
  ClipboardList, MoreHorizontal, Clock3, CheckSquare2, Square, FileDown, Printer, GitMerge,
  CalendarClock, Download, History,
} from 'lucide-react';
import { getProject, updateProject } from '../api/projects';
import { updateItem, deleteItem, createItemsBulk, saveTradeSteps } from '../api/items';
import { listContacts } from '../api/contacts';
import { ThemeToggle } from '../components/layout/ThemeToggle';
import { SendModal } from '../components/send/SendModal';
import { PhotoAttachments } from '../components/items/PhotoAttachments';
import { DuplicateReviewModal } from '../components/items/DuplicateReviewModal';
import { VoiceCapture } from '../components/voice/VoiceCapture';
import { useDialogFocus } from '../hooks/useDialogFocus';
import { useProfile } from '../hooks/useProfile';
import { sendTradeFeedback } from '../api/items';
import { deleteFile, downloadSourceFile } from '../api/files';
import { printPunchReport } from '../services/communication';
import { generatePunchListPdf, loadItemPhotoDataUrls } from '../services/pdfExport';
import { findDuplicateGroups, isOpenItem, isOverdueItem, isStaleItem } from '../utils/duplicates';
import { useUI } from '../stores/ui';
import { BUILD_STAGES } from '../types';
import type { Project as ProjectType, PunchItem, Contact, TradeStep } from '../types';

const TRADES = [
  'Painting & Touch-Up', 'Trim / Baseboard / Caulk', 'Stairs / Flooring', 'Plumbing',
  'HVAC', 'Door Hardware', 'Drywall', 'Concrete', 'Framing / Siding', 'Windows',
  'Garage', 'Garage Door', 'General Cleaning', 'Landscaping / Irrigation', 'Gutters',
  'Electrical', 'Roofing', 'Insulation', 'Appliances', 'Cabinets / Countertops',
  'Masonry / Stone', 'Mirrors / Shower Glass', 'Stucco / Plastering', 'Fencing',
  'Pest Control', 'Uncategorized',
];

type Filter = 'all' | 'open' | 'pending' | 'wip' | 'done' | 'na';
type GroupBy = 'trade' | 'room' | 'priority';
type SourceFilter = 'all' | 'spec' | 'conf';

const PRIORITY_RANK: Record<string, number> = { Priority: 0, Elevated: 1, Standard: 2 };

function sourceLabel(source: string): string | null {
  const s = (source || '').toLowerCase();
  if (s.includes('spec')) return 'Spec Checklist';
  if (s.includes('conf')) return 'Confirmation';
  if (!source || s === 'manual') return null;
  return source;
}

export function Project() {
  const { id } = useParams<{ id: string }>();
  const nav = useNavigate();
  const addToast = useUI((s) => s.addToast);
  const [project, setProject] = useState<ProjectType | null>(null);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<Filter>('all');
  const [groupBy, setGroupBy] = useState<GroupBy>('trade');
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>('all');
  const [search, setSearch] = useState('');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [detailItemId, setDetailItemId] = useState<string | null>(null);
  const [editingItem, setEditingItem] = useState<PunchItem | null>(null);
  const [editingOriginalTrade, setEditingOriginalTrade] = useState<string>('');
  const [showDuplicates, setShowDuplicates] = useState(false);
  const profile = useProfile();
  const [stepsItem, setStepsItem] = useState<PunchItem | null>(null);
  const [showSend, setShowSend] = useState(false);
  const [sendItems, setSendItems] = useState<PunchItem[] | null>(null);
  const [showVoice, setShowVoice] = useState(false);
  const [quickAdd, setQuickAdd] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);

  const load = () => {
    if (!id) return;
    getProject(id)
      .then((r) => setProject(r.project))
      .catch(() => addToast('Failed to load project', 'error'))
      .finally(() => setLoading(false));
  };

  useEffect(load, [id, addToast]);

  // ⌘K → focus search
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchRef.current?.focus();
      }
      if (e.key === 'Escape') {
        setFiltersOpen(false);
        setDetailItemId(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  if (loading)
    return (
      <div className="text-center py-20 text-[var(--text-3)] text-sm">Loading…</div>
    );
  if (!project)
    return (
      <div className="text-center py-20 text-[var(--text-3)] text-sm">Project not found</div>
    );

  const allItems = project.items || [];
  const detailItem = detailItemId
    ? allItems.find((item) => item.id === detailItemId) ?? null
    : null;

  const statusCounts = {
    all: allItems.length,
    open: allItems.filter(isOpenItem).length,
    pending: allItems.filter((i) => i.status === 'pending').length,
    wip: allItems.filter((i) => i.status === 'wip').length,
    done: allItems.filter((i) => i.status === 'done').length,
    na: allItems.filter((i) => i.status === 'na').length,
  };
  const priorityCount = allItems.filter((i) => isOpenItem(i) && i.priority === 'hot').length;
  const duplicateCount = findDuplicateGroups(allItems).length;
  const sourceCounts = {
    all: allItems.length,
    spec: allItems.filter((i) => sourceLabel(i.source) === 'Spec Checklist').length,
    conf: allItems.filter((i) => sourceLabel(i.source) === 'Confirmation').length,
  };
  const activeDenominator = Math.max(0, allItems.length - statusCounts.na);
  const completionPct =
    activeDenominator > 0 ? Math.round((statusCounts.done / activeDenominator) * 100) : 0;
  const activeFilterCount =
    (filter !== 'all' ? 1 : 0) +
    (groupBy !== 'trade' ? 1 : 0) +
    (sourceFilter !== 'all' ? 1 : 0);

  const q = search.trim().toLowerCase();
  const visible = allItems.filter((i) => {
    if (filter === 'open' && !isOpenItem(i)) return false;
    if (filter !== 'all' && filter !== 'open' && i.status !== filter) return false;
    if (sourceFilter === 'spec' && sourceLabel(i.source) !== 'Spec Checklist') return false;
    if (sourceFilter === 'conf' && sourceLabel(i.source) !== 'Confirmation') return false;
    if (q && !`${i.text} ${i.location} ${i.trade}`.toLowerCase().includes(q)) return false;
    return true;
  });

  const groupKey = (i: PunchItem): string => {
    if (groupBy === 'room') return i.location?.trim() || 'No location';
    if (groupBy === 'priority')
      return i.priority === 'hot' ? 'Priority' : i.priority === 'elevated' ? 'Elevated' : 'Standard';
    return i.trade || 'Uncategorized';
  };

  const groups: Record<string, PunchItem[]> = {};
  for (const i of visible) {
    const k = groupKey(i);
    (groups[k] ||= []).push(i);
  }
  const groupOrder = Object.keys(groups).sort((a, b) => {
    if (groupBy === 'priority') return (PRIORITY_RANK[a] ?? 9) - (PRIORITY_RANK[b] ?? 9);
    return a.localeCompare(b);
  });

  const groupProgress = (items: PunchItem[]) => {
    const active = items.filter((i) => i.status !== 'na');
    const done = active.filter((i) => i.status === 'done').length;
    return active.length ? Math.round((done / active.length) * 100) : 0;
  };

  const selectedItems = allItems.filter((i) => selected.has(i.id));

  const toggleSelect = (itemId: string) =>
    setSelected((prev) => {
      const n = new Set(prev);
      if (n.has(itemId)) n.delete(itemId);
      else n.add(itemId);
      return n;
    });
  const clearSelected = () => setSelected(new Set());

  const patchProject = async (data: Partial<ProjectType>) => {
    try {
      const { project: updated } = await updateProject(project.id, data);
      setProject((p) => (p ? { ...p, ...updated } : p));
    } catch {
      addToast('Failed to update home', 'error');
    }
  };

  const cycleStatus = async (item: PunchItem) => {
    const next: PunchItem['status'] =
      item.status === 'pending'
        ? 'wip'
        : item.status === 'wip'
          ? 'done'
          : item.status === 'done'
            ? 'na'
            : 'pending';
    try {
      await updateItem(item.id, { status: next });
      load();
    } catch {
      addToast('Failed to update', 'error');
    }
  };

  const togglePriority = async (item: PunchItem) => {
    const next = item.priority === 'hot' ? 'normal' : 'hot';
    try {
      await updateItem(item.id, { priority: next });
      load();
    } catch {
      addToast('Failed to update', 'error');
    }
  };

  const copyItem = async (item: PunchItem) => {
    const text = item.location ? `${item.text} (${item.location})` : item.text;
    try {
      await navigator.clipboard.writeText(text);
      addToast('Copied to clipboard', 'success');
    } catch {
      addToast('Copy failed', 'error');
    }
  };

  const handleDelete = async (item: PunchItem) => {
    try {
      await deleteItem(item.id);
      setSelected((prev) => {
        const n = new Set(prev);
        n.delete(item.id);
        return n;
      });
      load();
    } catch {
      addToast('Failed to delete', 'error');
    }
  };

  const bulkMarkDone = async () => {
    try {
      await Promise.all(selectedItems.map((i) => updateItem(i.id, { status: 'done' })));
      addToast(`Marked ${selectedItems.length} done`, 'success');
      clearSelected();
      load();
    } catch {
      addToast('Bulk update failed', 'error');
    }
  };

  const bulkDelete = async () => {
    try {
      await Promise.all(selectedItems.map((i) => deleteItem(i.id)));
      addToast(`Deleted ${selectedItems.length} items`, 'success');
      clearSelected();
      load();
    } catch {
      addToast('Bulk delete failed', 'error');
    }
  };

  const openSend = (items: PunchItem[] | null) => {
    setSendItems(items);
    setShowSend(true);
  };

  const handleQuickAdd = async () => {
    if (!quickAdd.trim() || !id) return;
    try {
      await createItemsBulk([
        {
          projectId: id,
          text: quickAdd.trim(),
          trade: 'Uncategorized',
          location: '',
          priority: 'normal',
          source: 'Manual',
        },
      ]);
      setQuickAdd('');
      load();
    } catch {
      addToast('Failed to add', 'error');
    }
  };

  const handleSaveEdit = async () => {
    if (!editingItem) return;
    try {
      await updateItem(editingItem.id, {
        text: editingItem.text,
        trade: editingItem.trade,
        status: editingItem.status,
        location: editingItem.location,
        priority: editingItem.priority,
        notes: editingItem.notes,
        assignee: editingItem.assignee,
        dueDate: editingItem.dueDate || null,
        etaDate: editingItem.etaDate || null,
      });
      if (editingOriginalTrade && editingItem.trade && editingItem.trade !== editingOriginalTrade) {
        void sendTradeFeedback(editingItem.text, editingOriginalTrade, editingItem.trade).catch(() => {});
      }
      setEditingItem(null);
      setEditingOriginalTrade('');
      load();
      addToast('Item updated', 'success');
    } catch {
      addToast('Failed to save', 'error');
    }
  };

  const handleExportSitePdf = async () => {
    const exportItems = visible.length ? visible : allItems;
    const photoDataUrls = await loadItemPhotoDataUrls(exportItems);
    generatePunchListPdf({
      siteAddress: project.address,
      subtitle: [project.community, project.stage].filter(Boolean).join(' · '),
      companyName: profile.companyName || 'The Condenser · BuildCore',
      preparedBy: [profile.firstName, profile.lastName].filter(Boolean).join(' '),
      items: exportItems,
      photoDataUrls,
    });
    addToast('PDF report downloaded', 'success');
  };

  const handlePrintSite = async () => {
    const exportItems = visible.length ? visible : allItems;
    const photoDataUrls = await loadItemPhotoDataUrls(exportItems);
    const ok = printPunchReport({
      siteAddress: project.address,
      subtitle: [project.community, project.stage].filter(Boolean).join(' · '),
      companyName: profile.companyName || 'The Condenser · BuildCore',
      preparedBy: [profile.firstName, profile.lastName].filter(Boolean).join(' '),
      items: exportItems,
      photoDataUrls,
    });
    if (!ok) addToast('Allow popups to open print view', 'error');
  };

  const handleDeleteSourceFile = async (fileId: string) => {
    try {
      await deleteFile(fileId);
      addToast('File deleted', 'success');
      load();
    } catch {
      addToast('Failed to delete file', 'error');
    }
  };

  const toggleCollapse = (key: string) => setCollapsed((c) => ({ ...c, [key]: !c[key] }));

  return (
    <div className="pb-48">
      {/* Compact project header — mirrors the Claude mobile punch-list header. */}
      <header className="mb-4 border-b border-[var(--border)] pb-3 pt-3">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => nav(-1)}
            aria-label="Go back"
            className="grid h-11 w-11 shrink-0 place-items-center rounded-[11px] border border-[var(--border)] bg-[var(--card)] text-[var(--text)] transition-colors hover:border-[var(--border-2)] hover:text-[var(--accent)]"
          >
            <ChevronLeft size={19} strokeWidth={2.2} />
          </button>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-[1.0625rem] font-bold leading-tight tracking-[-0.01em] text-[var(--text)]">
              {project.lot
                ? `Site ${project.lot}${project.community ? ` · ${project.community}` : ''}`
                : project.address}
            </h1>
            <p className="mt-0.5 truncate text-xs text-[var(--text-3)]">
              {project.lot ? project.address : project.community || 'Punch list'}
              {project.date ? ` · ${project.date}` : ''}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            {duplicateCount > 0 && (
              <button
                type="button"
                onClick={() => setShowDuplicates(true)}
                aria-label="Review duplicates"
                title={`${duplicateCount} duplicate group(s)`}
                className="grid h-11 w-11 place-items-center rounded-[11px] border border-[var(--amber)]/40 bg-[var(--status-wip-bg)] text-[var(--amber)] transition-colors hover:border-[var(--amber)]"
              >
                <GitMerge size={17} strokeWidth={2.2} />
              </button>
            )}
            {allItems.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={handlePrintSite}
                  aria-label="Print punch list"
                  className="hidden h-11 w-11 place-items-center rounded-[11px] border border-[var(--border)] bg-[var(--card)] text-[var(--text-2)] transition-colors hover:border-[var(--border-2)] hover:text-[var(--accent)] sm:grid"
                >
                  <Printer size={17} strokeWidth={2} />
                </button>
                <button
                  type="button"
                  onClick={handleExportSitePdf}
                  aria-label="Export PDF report"
                  className="grid h-11 w-11 place-items-center rounded-[11px] border border-[var(--border)] bg-[var(--card)] text-[var(--text-2)] transition-colors hover:border-[var(--border-2)] hover:text-[var(--accent)]"
                >
                  <FileDown size={17} strokeWidth={2} />
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => nav('/trades?tab=log')}
              aria-label="Communication log"
              className="hidden h-11 w-11 place-items-center rounded-[11px] border border-[var(--border)] bg-[var(--card)] text-[var(--text-2)] transition-colors hover:border-[var(--border-2)] hover:text-[var(--accent)] sm:grid"
            >
              <History size={17} strokeWidth={2} />
            </button>
            <ThemeToggle className="!h-11 !w-11 !rounded-[11px] !border" />
            {allItems.length > 0 && (
              <button
                type="button"
                onClick={() => openSend(null)}
                aria-label="Send punch list"
                className="grid h-11 w-11 place-items-center rounded-[11px] bg-[var(--accent)] text-white shadow-sm shadow-[var(--accent-glow)] transition-colors hover:bg-[var(--accent-hover)]"
              >
                <Send size={17} strokeWidth={2.3} />
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Progress summary */}
      {allItems.length > 0 && (
        <section
          aria-label="Punch list progress"
          className="mb-3 overflow-hidden rounded-[14px] border border-[var(--border)] bg-[var(--card)] shadow-sm"
        >
          <div className="p-4">
            <div className="flex items-baseline justify-between gap-3">
              <div className="font-mono text-[1.375rem] font-semibold leading-none tabular-nums text-[var(--text)]">
                {statusCounts.done}
                <span className="text-[0.9375rem] text-[var(--text-3)]">/{allItems.length}</span>
                <span className="ml-2 font-sans text-xs font-medium text-[var(--text-3)]">complete</span>
              </div>
              <div className="font-mono text-[0.8125rem] font-semibold tabular-nums text-[var(--accent)]">
                {completionPct}%
              </div>
            </div>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-[var(--card-2)]">
              <div
                className="h-full rounded-full bg-[var(--accent)] transition-all duration-500"
                style={{ width: `${completionPct}%` }}
              />
            </div>
          </div>
          <div className="grid grid-cols-3 border-t border-[var(--border)]">
            <button
              type="button"
              onClick={() => setGroupBy('priority')}
              aria-pressed={groupBy === 'priority'}
              className={`min-h-11 px-2 py-2 text-left transition-colors ${
                groupBy === 'priority' ? 'bg-[var(--accent-tint)]' : 'hover:bg-[var(--card-2)]'
              }`}
            >
              <span className="block font-mono text-sm font-semibold tabular-nums text-[var(--red)]">{priorityCount}</span>
              <span className="block text-[0.625rem] font-bold uppercase tracking-[0.06em] text-[var(--text-3)]">Priority</span>
            </button>
            <button
              type="button"
              onClick={() => setFilter(filter === 'wip' ? 'all' : 'wip')}
              aria-pressed={filter === 'wip'}
              className={`min-h-11 border-x border-[var(--border)] px-2 py-2 text-left transition-colors ${
                filter === 'wip' ? 'bg-[var(--accent-tint)]' : 'hover:bg-[var(--card-2)]'
              }`}
            >
              <span className="block font-mono text-sm font-semibold tabular-nums text-[var(--amber)]">{statusCounts.wip}</span>
              <span className="block text-[0.625rem] font-bold uppercase tracking-[0.06em] text-[var(--text-3)]">In progress</span>
            </button>
            <button
              type="button"
              onClick={() => setFilter(filter === 'done' ? 'all' : 'done')}
              aria-pressed={filter === 'done'}
              className={`min-h-11 px-2 py-2 text-left transition-colors ${
                filter === 'done' ? 'bg-[var(--accent-tint)]' : 'hover:bg-[var(--card-2)]'
              }`}
            >
              <span className="block font-mono text-sm font-semibold tabular-nums text-[var(--green)]">{statusCounts.done}</span>
              <span className="block text-[0.625rem] font-bold uppercase tracking-[0.06em] text-[var(--text-3)]">Done</span>
            </button>
          </div>
        </section>
      )}

      {/* Build stage + schedule — feeds the dashboard. */}
      <div className="project-schedule-grid mb-3 grid grid-cols-2 gap-2 rounded-[14px] border border-[var(--border)] bg-[var(--card)] p-3 sm:grid-cols-3">
        <label className="col-span-2 block sm:col-span-1">
          <span className="mb-1 block text-[0.625rem] font-bold uppercase tracking-[0.08em] text-[var(--text-3)]">Build stage</span>
          <span className="relative block">
            <select
              value={project.stage}
              onChange={(e) => patchProject({ stage: e.target.value })}
              aria-label="Build stage"
              className={`h-11 w-full appearance-none rounded-[10px] border pl-3 pr-8 text-xs font-bold uppercase tracking-[0.05em] outline-none transition-colors ${
                project.stage === 'Complete'
                  ? 'border-[var(--green)]/40 bg-[var(--green)]/10 text-[var(--green)]'
                  : 'border-[var(--accent-tint-2)] bg-[var(--accent-tint)] text-[var(--accent)]'
              }`}
            >
              {BUILD_STAGES.map((stage) => (
                <option key={stage} value={stage}>{stage}</option>
              ))}
            </select>
            <ChevronDown size={14} strokeWidth={2.3} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 opacity-70" />
          </span>
        </label>
        <label className="block">
          <span className="mb-1 block text-[0.625rem] font-bold uppercase tracking-[0.08em] text-[var(--text-3)]">Start</span>
          <input
            type="date"
            value={project.startDate ?? ''}
            onChange={(e) => patchProject({ startDate: e.target.value || null })}
            className="h-11 w-full rounded-[10px] border border-[var(--border)] bg-[var(--card-2)] px-2 text-xs text-[var(--text)] outline-none transition-colors focus:border-[var(--accent)]"
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-[0.625rem] font-bold uppercase tracking-[0.08em] text-[var(--text-3)]">Target</span>
          <input
            type="date"
            value={project.targetDate ?? ''}
            onChange={(e) => patchProject({ targetDate: e.target.value || null })}
            className="h-11 w-full rounded-[10px] border border-[var(--border)] bg-[var(--card-2)] px-2 text-xs text-[var(--text)] outline-none transition-colors focus:border-[var(--accent)]"
          />
        </label>
      </div>

      {/* Project build plan */}
      <button
        type="button"
        onClick={() => nav(`/project/${id}/playbook`)}
        className="group mb-4 flex min-h-16 w-full items-center gap-3 rounded-[14px] border border-[var(--accent-tint-2)] bg-[var(--accent-tint)] p-3 text-left transition-colors hover:border-[var(--accent-glow)]"
      >
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-[11px] bg-[var(--accent)] text-white shadow-sm shadow-[var(--accent-glow)]">
          <ClipboardList size={20} strokeWidth={2.2} />
        </span>
        <span className="min-w-0 flex-1">
          <strong className="block text-[0.9375rem] font-bold text-[var(--text)]">Build plan</strong>
          <span className="mt-0.5 block truncate text-xs text-[var(--text-3)]">
            89-day playbook, dependencies, and field evidence
          </span>
        </span>
        <ChevronRight size={18} className="shrink-0 text-[var(--accent)] transition-transform group-hover:translate-x-0.5" />
      </button>

      {/* Search + filter control */}
      <div className="mb-3 flex items-center gap-2">
        <div className="flex h-11 min-w-0 flex-1 items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--card)] px-3.5 transition-colors focus-within:border-[var(--accent)]">
          <Search size={16} strokeWidth={2} className="shrink-0 text-[var(--text-3)]" />
          <input
            ref={searchRef}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={`Search ${allItems.length || ''} items…`}
            aria-label="Search punch items"
            className="min-w-0 flex-1 bg-transparent text-sm text-[var(--text)] outline-none placeholder:text-[var(--text-3)]"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              aria-label="Clear search"
              className="grid h-11 w-11 shrink-0 place-items-center text-[var(--text-3)] transition-colors hover:text-[var(--text)]"
            >
              <X size={16} strokeWidth={2} />
            </button>
          )}
        </div>

        <div className="relative shrink-0">
          <button
            type="button"
            onClick={() => setFiltersOpen((open) => !open)}
            aria-label="Open filters"
            aria-expanded={filtersOpen}
            className={`relative grid h-11 w-11 place-items-center rounded-xl border bg-[var(--card)] transition-colors ${
              filtersOpen || activeFilterCount > 0
                ? 'border-[var(--accent)] text-[var(--accent)]'
                : 'border-[var(--border)] text-[var(--text-2)] hover:border-[var(--border-2)]'
            }`}
          >
            <SlidersHorizontal size={17} strokeWidth={2.3} />
            {activeFilterCount > 0 && (
              <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-[var(--accent)] px-1 font-mono text-[0.5625rem] font-bold text-white">
                {activeFilterCount}
              </span>
            )}
          </button>

          {filtersOpen && (
            <>
              <div className="fixed inset-0 z-10" onClick={() => setFiltersOpen(false)} />
              <div className="absolute right-0 top-[calc(100%+8px)] z-20 w-[320px] max-w-[calc(100vw-32px)] rounded-[16px] border border-[var(--border-2)] bg-[var(--card)] p-4 shadow-2xl animate-fade-up">
                <div className="mb-4">
                  <div className="mb-2 text-[0.625rem] font-bold uppercase tracking-[0.08em] text-[var(--text-3)]">Status</div>
                  <div className="flex flex-wrap gap-2">
                    {([
                      ['all', 'All', statusCounts.all],
                      ['open', 'Open', statusCounts.open],
                      ['pending', 'Pending', statusCounts.pending],
                      ['wip', 'In progress', statusCounts.wip],
                      ['done', 'Done', statusCounts.done],
                      ['na', 'N/A', statusCounts.na],
                    ] as const).map(([key, label, count]) => (
                      <button
                        type="button"
                        key={key}
                        onClick={() => setFilter(key)}
                        className={`min-h-11 rounded-full border px-3 text-xs font-semibold transition-colors ${
                          filter === key
                            ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                            : 'border-[var(--border)] text-[var(--text-2)] hover:border-[var(--border-2)]'
                        }`}
                      >
                        {label} <span className="ml-1 font-mono opacity-70">{count}</span>
                      </button>
                    ))}
                  </div>
                </div>
                <div className="mb-4">
                  <div className="mb-2 text-[0.625rem] font-bold uppercase tracking-[0.08em] text-[var(--text-3)]">Source</div>
                  <div className="flex flex-wrap gap-2">
                    {([
                      ['all', 'All', sourceCounts.all],
                      ['spec', 'Spec checklist', sourceCounts.spec],
                      ['conf', 'Confirmation', sourceCounts.conf],
                    ] as const).map(([key, label, count]) => (
                      <button
                        type="button"
                        key={key}
                        onClick={() => setSourceFilter(key)}
                        className={`min-h-11 rounded-full border px-3 text-xs font-semibold transition-colors ${
                          sourceFilter === key
                            ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                            : 'border-[var(--border)] text-[var(--text-2)] hover:border-[var(--border-2)]'
                        }`}
                      >
                        {label} <span className="ml-1 font-mono opacity-70">{count}</span>
                      </button>
                    ))}
                  </div>
                </div>
                <div className="flex justify-between gap-2 border-t border-[var(--border)] pt-3">
                  <button
                    type="button"
                    onClick={() => {
                      setFilter('all');
                      setGroupBy('trade');
                      setSourceFilter('all');
                    }}
                    className="min-h-11 px-2 text-xs font-semibold text-[var(--text-3)] transition-colors hover:text-[var(--text)]"
                  >
                    Reset
                  </button>
                  <button
                    type="button"
                    onClick={() => setFiltersOpen(false)}
                    className="min-h-11 rounded-[10px] bg-[var(--accent)] px-5 text-xs font-bold text-white transition-colors hover:bg-[var(--accent-hover)]"
                  >
                    Done
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Claude's primary grouping chips. */}
      <div className="no-scrollbar mb-4 flex gap-2 overflow-x-auto pb-1">
        {([
          ['trade', 'By trade'],
          ['room', 'By room'],
          ['priority', 'Priority'],
        ] as const).map(([key, label]) => (
          <button
            type="button"
            key={key}
            onClick={() => setGroupBy(key)}
            aria-pressed={groupBy === key}
            className={`h-11 shrink-0 rounded-full border px-4 text-xs font-semibold transition-colors ${
              groupBy === key
                ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                : 'border-[var(--border)] bg-[var(--card)] text-[var(--text-2)] hover:border-[var(--border-2)]'
            }`}
          >
            {label}
          </button>
        ))}
        <button
          type="button"
          onClick={() => setFilter(filter === 'open' ? 'all' : 'open')}
          aria-pressed={filter === 'open'}
          className={`h-11 shrink-0 rounded-full border px-4 text-xs font-semibold transition-colors ${
            filter === 'open'
              ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
              : 'border-[var(--border)] bg-[var(--card)] text-[var(--text-2)] hover:border-[var(--border-2)]'
          }`}
        >
          Open <span className="ml-1 font-mono opacity-75">{statusCounts.open}</span>
        </button>
      </div>

      {/* Files */}
      {project.files && project.files.length > 0 && (
        <FilesCollapse
          files={project.files}
          open={!collapsed.__files}
          onToggle={() => setCollapsed((current) => ({ ...current, __files: !current.__files }))}
          onDownload={(file) => void downloadSourceFile(file).catch(() => addToast('Download failed', 'error'))}
          onDelete={(fileId) => void handleDeleteSourceFile(fileId)}
        />
      )}

      {/* Bulk action bar */}
      {selected.size > 0 && (
        <div className="mb-4 flex items-center gap-2 overflow-x-auto rounded-[14px] border border-[var(--accent)] bg-[var(--accent-tint)] p-2 animate-fade-up">
          <span className="shrink-0 px-2 text-sm font-bold text-[var(--accent)]">{selected.size} selected</span>
          <div className="ml-auto flex shrink-0 items-center gap-1.5">
            <button type="button" onClick={() => openSend(selectedItems)} className="h-11 rounded-[10px] border border-[var(--accent)] px-3 text-xs font-semibold text-[var(--accent)] transition-colors hover:bg-[var(--accent)] hover:text-white">
              Send
            </button>
            <button type="button" onClick={bulkMarkDone} className="h-11 rounded-[10px] border border-[var(--accent)] px-3 text-xs font-semibold text-[var(--accent)] transition-colors hover:bg-[var(--accent)] hover:text-white">
              Mark done
            </button>
            <button type="button" onClick={bulkDelete} className="h-11 rounded-[10px] border border-[var(--red)] px-3 text-xs font-semibold text-[var(--red)] transition-colors hover:bg-[var(--red)] hover:text-white">
              Delete
            </button>
            <button type="button" onClick={clearSelected} aria-label="Clear selection" className="grid h-11 w-11 place-items-center text-[var(--text-3)] transition-colors hover:text-[var(--text)]">
              <X size={16} strokeWidth={2} />
            </button>
          </div>
        </div>
      )}

      {/* Items */}
      {groupOrder.length === 0 ? (
        <div className="rounded-[14px] border border-[var(--border)] bg-[var(--card)] px-4 py-10 text-center shadow-sm">
          <FileText size={28} className="mx-auto text-[var(--text-4)] mb-3" strokeWidth={1.5} />
          <p className="text-sm font-semibold text-[var(--text-2)]">
            {allItems.length === 0 ? 'No items yet' : 'No items match your filters'}
          </p>
          <p className="text-xs text-[var(--text-3)] mt-1">
            {allItems.length === 0 ? 'Add files or type below to get started' : 'Try clearing search or filters'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {groupOrder.map((key) => {
            const groupItems = groups[key] ?? [];
            const pct = groupProgress(groupItems);
            const doneCount = groupItems.filter((item) => item.status === 'done').length;
            const isCollapsed = collapsed[key];
            return (
              <section key={key}>
                <button
                  type="button"
                  onClick={() => toggleCollapse(key)}
                  aria-expanded={!isCollapsed}
                  className="group w-full overflow-hidden rounded-[14px] border border-l-4 border-[var(--border)] bg-[var(--card)] text-left shadow-sm transition-colors hover:border-[var(--border-2)]"
                  style={{
                    borderLeftColor:
                      pct === 100 ? 'var(--green)' : key === 'Priority' ? 'var(--red)' : 'var(--accent)',
                  }}
                >
                  <span className="flex min-h-16 items-center gap-3 px-3.5 py-3">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[0.9375rem] font-bold text-[var(--text)]">{key}</span>
                      <span className="mt-0.5 block text-xs text-[var(--text-3)]">
                        {doneCount} of {groupItems.length} complete
                      </span>
                    </span>
                    <span className="font-mono text-xs font-semibold tabular-nums text-[var(--text-3)]">
                      {doneCount}/{groupItems.length}
                    </span>
                    <ChevronDown
                      size={16}
                      strokeWidth={2}
                      className={`text-[var(--text-3)] transition-transform ${isCollapsed ? '-rotate-90' : ''}`}
                    />
                  </span>
                  <span className="block h-1 bg-[var(--card-2)]">
                    <span
                      className="block h-full bg-[var(--accent)] transition-all duration-500"
                      style={{ width: `${pct}%` }}
                    />
                  </span>
                </button>
                {!isCollapsed && (
                  <div className="mt-2 space-y-2.5">
                    {groupItems.map((item) => (
                      <PunchItemRow
                        key={item.id}
                        item={item}
                        projectId={project.id}
                        selected={selected.has(item.id)}
                        onToggleSelect={() => toggleSelect(item.id)}
                        onCycleStatus={() => cycleStatus(item)}
                        onTogglePriority={() => togglePriority(item)}
                        onCopy={() => copyItem(item)}
                        onSend={() => openSend([item])}
                        onOpenDetail={() => setDetailItemId(item.id)}
                        onEdit={() => {
                          setEditingOriginalTrade(item.trade);
                          setEditingItem({ ...item });
                        }}
                        onDelete={() => handleDelete(item)}
                        onTradeSteps={() => setStepsItem(item)}
                      />
                    ))}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}

      {/* Existing project capture and import actions, restyled as field-ready cards. */}
      <div className="mt-5 grid gap-2 sm:grid-cols-2">
        <button
          type="button"
          onClick={() => nav(`/project/${id}/walk`)}
          className="group flex min-h-16 w-full items-center gap-3 rounded-[14px] border border-[var(--accent-tint-2)] bg-[var(--accent-tint)] p-3 text-left transition-colors hover:border-[var(--accent-glow)]"
        >
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-[11px] bg-[var(--accent)] text-white">
            <Camera size={20} strokeWidth={2.3} />
          </span>
          <span className="min-w-0 flex-1">
            <strong className="block text-sm font-bold text-[var(--text)]">Start camera walk</strong>
            <span className="mt-0.5 block truncate text-xs text-[var(--text-3)]">Photo + voice field capture</span>
          </span>
          <ChevronRight size={17} className="shrink-0 text-[var(--accent)] transition-transform group-hover:translate-x-0.5" />
        </button>
        <button
          type="button"
          onClick={() => nav(`/project/${id}/intake`)}
          className="flex min-h-16 w-full items-center gap-3 rounded-[14px] border border-dashed border-[var(--border-2)] bg-[var(--card)] p-3 text-left text-[var(--text-2)] transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)]"
        >
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-[11px] bg-[var(--card-2)]">
            <FileText size={19} strokeWidth={2.1} />
          </span>
          <span className="min-w-0 flex-1">
            <strong className="block text-sm font-bold">Add files</strong>
            <span className="mt-0.5 block truncate text-xs text-[var(--text-3)]">Extract punch items from PDF</span>
          </span>
        </button>
      </div>

      {/* Sticky bottom bar */}
      <div
        className="no-print pointer-events-none fixed left-0 right-0 z-30 bg-gradient-to-t from-[var(--bg)] via-[var(--bg)] to-transparent px-4 pb-2 pt-5 lg:left-[224px] lg:bottom-0"
        style={{ bottom: 'calc(58px + max(8px, env(safe-area-inset-bottom)))' }}
      >
        <div className="pointer-events-auto mx-auto flex h-14 max-w-[680px] items-center gap-1.5 rounded-[16px] border border-[var(--border)] bg-[var(--card)] p-1.5 shadow-[0_4px_18px_rgba(0,0,0,0.16)] lg:max-w-[880px]">
          <input
            value={quickAdd}
            onChange={(e) => setQuickAdd(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleQuickAdd()}
            placeholder="Add punch item…"
            aria-label="Add punch item"
            className="h-11 min-w-0 flex-1 bg-transparent px-2.5 text-sm text-[var(--text)] outline-none placeholder:text-[var(--text-3)]"
          />
          <button
            type="button"
            onClick={() => setShowVoice(true)}
            aria-label="Voice capture"
            className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[var(--accent-tint)] text-[var(--accent)] transition-colors hover:bg-[var(--accent-tint-2)]"
          >
            <Mic size={18} strokeWidth={2.5} />
          </button>
          <button
            type="button"
            onClick={() => nav(`/project/${id}/walk`)}
            aria-label="Start camera walk"
            className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[var(--card-2)] text-[var(--accent)] transition-colors hover:bg-[var(--card-3)]"
          >
            <Camera size={18} strokeWidth={2.5} />
          </button>
          <button
            type="button"
            onClick={handleQuickAdd}
            disabled={!quickAdd.trim()}
            aria-label="Add item"
            className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[var(--accent)] text-white transition-colors hover:bg-[var(--accent-hover)] disabled:cursor-not-allowed disabled:opacity-35"
          >
            <Plus size={18} strokeWidth={2.5} />
          </button>
        </div>
      </div>

      {showSend && (
        <SendModal
          items={sendItems ?? allItems}
          projectId={project.id}
          projectAddress={project.address}
          onSent={load}
          onClose={() => {
            setShowSend(false);
            setSendItems(null);
          }}
        />
      )}

      {showDuplicates && (
        <DuplicateReviewModal
          items={allItems}
          onClose={() => setShowDuplicates(false)}
          onMerged={() => {
            setShowDuplicates(false);
            load();
          }}
        />
      )}

      {showVoice && (
        <VoiceCapture projectId={project.id} onClose={() => setShowVoice(false)} onCommitted={load} />
      )}

      {detailItem && (
        <ItemDetailSheet
          item={detailItem}
          project={project}
          itemNumber={Math.max(1, allItems.findIndex((item) => item.id === detailItem.id) + 1)}
          itemCount={allItems.length}
          onClose={() => setDetailItemId(null)}
          onEdit={() => {
            setDetailItemId(null);
            setEditingOriginalTrade(detailItem.trade);
            setEditingItem({ ...detailItem });
          }}
          onTradeSteps={() => {
            setDetailItemId(null);
            setStepsItem(detailItem);
          }}
          onCycleStatus={() => cycleStatus(detailItem)}
          onTogglePriority={() => togglePriority(detailItem)}
          onCopy={() => copyItem(detailItem)}
          onSend={() => {
            setDetailItemId(null);
            openSend([detailItem]);
          }}
          onDelete={() => {
            setDetailItemId(null);
            void handleDelete(detailItem);
          }}
        />
      )}

      {editingItem && (
        <EditItemModal
          item={editingItem}
          projectId={project.id}
          onChange={setEditingItem}
          onSave={handleSaveEdit}
          onClose={() => setEditingItem(null)}
        />
      )}

      {stepsItem && (
        <TradeStepsModal
          item={stepsItem}
          onClose={() => setStepsItem(null)}
          onSaved={() => {
            setStepsItem(null);
            load();
          }}
        />
      )}
    </div>
  );
}

function formatCompactDate(value: string | null | undefined): string {
  if (!value) return '';
  const normalized = /^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T12:00:00` : value;
  const parsed = new Date(normalized);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function PunchItemRow({
  item, projectId, selected, onToggleSelect, onCycleStatus, onTogglePriority,
  onCopy, onSend, onOpenDetail, onEdit, onDelete, onTradeSteps,
}: {
  item: PunchItem;
  projectId: string;
  selected: boolean;
  onToggleSelect: () => void;
  onCycleStatus: () => void;
  onTogglePriority: () => void;
  onCopy: () => void;
  onSend: () => void;
  onOpenDetail: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onTradeSteps: () => void;
}) {
  const [actionsOpen, setActionsOpen] = useState(false);
  const done = item.status === 'done';
  const wip = item.status === 'wip';
  const isNa = item.status === 'na';
  const overdue = isOverdueItem(item);
  const stale = isStaleItem(item);

  return (
    <article
      className={`rounded-[14px] border bg-[var(--card)] shadow-[var(--shadow-card)] transition-colors ${
        selected
          ? 'border-[var(--accent)] ring-1 ring-[var(--accent)]'
          : item.priority === 'hot' || overdue
            ? 'border-[var(--red)]/40'
            : 'border-[var(--border)]'
      } ${done || isNa ? 'opacity-65' : ''}`}
    >
      <div className="p-3.5 sm:p-4">
        <div className="flex items-start gap-2.5">
          <button
            type="button"
            onClick={onCycleStatus}
            className="grid h-11 w-11 shrink-0 place-items-center rounded-[10px] transition-colors hover:bg-[var(--card-2)]"
            aria-label={`Status: ${item.status}. Activate to cycle status.`}
          >
            <span
              className={`grid h-[26px] w-[26px] place-items-center rounded-[8px] border-2 transition-colors ${
                done
                  ? 'border-[var(--green)] bg-[var(--green)] text-white'
                  : wip
                    ? 'border-[var(--amber)] bg-[var(--status-wip-bg)] text-[var(--amber)]'
                    : isNa
                      ? 'border-[var(--border-2)] bg-[var(--card-2)] text-[var(--text-3)]'
                      : 'border-[var(--border-2)] bg-[var(--card)] text-[var(--text-3)]'
              }`}
            >
              {done ? (
                <Check size={14} strokeWidth={3} />
              ) : wip ? (
                <span className="h-2 w-2 rounded-full bg-[var(--amber)]" />
              ) : isNa ? (
                <span className="text-[9px] font-extrabold">N/A</span>
              ) : null}
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenDetail}
            className="min-h-11 min-w-0 flex-1 text-left"
            aria-label={`Open details for ${item.text}`}
          >
            <span
              className={`block break-words text-[1rem] font-semibold leading-[1.4] ${
                done || isNa ? 'text-[var(--text-3)] line-through' : 'text-[var(--text)]'
              }`}
            >
              {item.text}
            </span>
            <span className="mt-1 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-[0.78125rem] font-medium text-[var(--text-2)]">
              {item.location && (
                <>
                  <MapPin size={13} strokeWidth={2} className="shrink-0" />
                  <span className="truncate">{item.location}</span>
                </>
              )}
              {item.dueDate && (
                <span className={overdue ? 'font-bold text-[var(--red)]' : 'text-[var(--text-2)]'}>
                  {overdue ? 'Overdue' : 'Due'} {formatCompactDate(item.dueDate)}
                </span>
              )}
              {item.etaDate ? (
                <span className="inline-flex items-center gap-1 font-semibold text-[var(--green)]">
                  <CalendarClock size={12} />
                  ETA {formatCompactDate(item.etaDate)}
                </span>
              ) : item.etaStatus === 'requested' ? (
                <span className="inline-flex items-center gap-1 font-semibold text-[var(--amber)]">
                  <CalendarClock size={12} />
                  ETA requested
                </span>
              ) : null}
              {stale && (
                <span className="font-semibold text-[var(--amber)]">&gt;72h stale</span>
              )}
              {item.priority === 'hot' && (
                <span className="font-semibold text-[var(--red)]">priority</span>
              )}
              {item.priority === 'elevated' && (
                <span className="font-semibold text-[var(--amber)]">elevated</span>
              )}
              {isNa && (
                <span className="font-semibold text-[var(--text-3)]">N/A</span>
              )}
            </span>
          </button>

          <div className="punch-item-photo h-11 w-11 shrink-0 overflow-hidden rounded-lg">
            <PhotoAttachments itemId={item.id} projectId={projectId} compact />
          </div>
        </div>

        <SequenceChip item={item} onEdit={onTradeSteps} />

        <div className="relative mt-2 border-t border-[var(--divider)] pt-1">
          <button
            type="button"
            onClick={() => setActionsOpen((open) => !open)}
            aria-expanded={actionsOpen}
            className="flex min-h-11 w-full items-center justify-end gap-2 rounded-[10px] px-2 text-xs font-semibold text-[var(--text-2)] transition-colors hover:bg-[var(--card-2)] hover:text-[var(--text)]"
          >
            {selected ? (
              <span className="mr-auto inline-flex items-center gap-1.5 text-[var(--accent)]">
                <CheckSquare2 size={15} strokeWidth={2.2} />
                Selected
              </span>
            ) : null}
            More actions
            <ChevronDown
              size={14}
              strokeWidth={2.2}
              className={`transition-transform ${actionsOpen ? 'rotate-180' : ''}`}
            />
          </button>
          {actionsOpen && (
            <div className="grid grid-cols-3 gap-1 rounded-[12px] border border-[var(--border)] bg-[var(--card-2)] p-1.5 animate-fade-up">
              <CardAction
                icon={selected ? CheckSquare2 : Square}
                label={selected ? 'Deselect' : 'Select'}
                onClick={onToggleSelect}
                pressed={selected}
              />
              <CardAction
                icon={Zap}
                label={item.priority === 'hot' ? 'Unflag' : 'Priority'}
                onClick={onTogglePriority}
                accent={item.priority !== 'hot'}
              />
              <CardAction icon={Pencil} label="Edit" onClick={onEdit} />
              <CardAction icon={Copy} label="Copy" onClick={onCopy} />
              <CardAction icon={Send} label="Send" onClick={onSend} accent />
              <CardAction icon={Trash2} label="Delete" onClick={onDelete} danger />
            </div>
          )}
        </div>
      </div>
    </article>
  );
}

function SequenceChip({ item, onEdit }: { item: PunchItem; onEdit: () => void }) {
  const steps = (item.tradeSteps ?? []).slice().sort((a, b) => a.sequence - b.sequence);
  if (steps.length === 0) {
    return (
      <div className="mt-3 border-t border-[var(--divider)] pt-2.5">
        <button
          type="button"
          onClick={onEdit}
          className="flex min-h-11 w-full items-center justify-center gap-2 rounded-[10px] border border-dashed border-[var(--border-2)] px-3 text-[0.78125rem] font-semibold text-[var(--text-2)] transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)]"
        >
          <ListPlus size={15} strokeWidth={2.2} />
          Add trade sequence
        </button>
      </div>
    );
  }

  const firstOpenIndex = steps.findIndex((step) => step.status !== 'done');
  const currentIndex = firstOpenIndex === -1 ? steps.length - 1 : firstOpenIndex;
  const current = steps[currentIndex]!;
  const next = steps[currentIndex + 1];
  const allDone = firstOpenIndex === -1;
  const isActive = current.status === 'active';
  const statusText = allDone
    ? 'complete'
    : isActive
      ? 'active'
      : current.status === 'waiting'
        ? 'waiting'
        : current.status;
  const dueLabel = current.dueDate ? formatCompactDate(current.dueDate) : '';

  return (
    <div className="mt-3 flex items-center gap-2 border-t border-[var(--divider)] pt-2.5">
      <button
        type="button"
        onClick={onEdit}
        aria-label={`Edit ${steps.length}-step trade sequence`}
        className={`flex min-h-11 min-w-0 flex-1 items-center gap-2 overflow-hidden rounded-[10px] border px-3 py-1.5 text-left transition-colors ${
          allDone
            ? 'border-[var(--status-done-bg)] bg-[var(--status-done-bg)]'
            : 'border-[var(--accent-tint-2)] bg-[var(--accent-tint)] hover:border-[var(--accent-glow)]'
        }`}
      >
        <span
          className={`grid h-[22px] w-[22px] shrink-0 place-items-center rounded-full font-mono text-[0.65625rem] font-bold ${
            allDone
              ? 'bg-[var(--green)] text-white'
              : isActive
                ? 'bg-[var(--accent)] text-white'
                : 'border-2 border-[var(--border-2)] bg-[var(--card)] text-[var(--text-2)]'
          }`}
        >
          {allDone ? <Check size={11} strokeWidth={3} /> : currentIndex + 1}
        </span>
        <span className="min-w-0 shrink">
          <span className="block truncate text-xs font-bold text-[var(--text)]">
            {current.trade || item.trade}
          </span>
          <span
            className={`block truncate text-[0.6875rem] font-semibold ${
              allDone
                ? 'text-[var(--green)]'
                : isActive
                  ? 'text-[var(--accent)]'
                  : 'text-[var(--status-queued)]'
            }`}
          >
            {dueLabel || statusText}
          </span>
        </span>
        {next && (
          <>
            <ChevronRight size={13} strokeWidth={2} className="shrink-0 text-[var(--text-3)]" />
            <span className="grid h-[22px] w-[22px] shrink-0 place-items-center rounded-full border-2 border-[var(--border-2)] bg-[var(--card)] font-mono text-[0.65625rem] font-bold text-[var(--text-2)]">
              {currentIndex + 2}
            </span>
            <span className="min-w-0">
              <span className="block truncate text-xs font-bold text-[var(--text-2)]">
                {next.trade || item.trade}
              </span>
              <span className="block truncate text-[0.6875rem] font-semibold text-[var(--text-3)]">
                {next.dueDate ? formatCompactDate(next.dueDate) : next.status}
              </span>
            </span>
          </>
        )}
        {!next && !allDone && steps.length > 1 && (
          <span className="ml-auto shrink-0 text-[0.6875rem] font-semibold text-[var(--text-3)]">
            {currentIndex + 1}/{steps.length}
          </span>
        )}
      </button>
      <button
        type="button"
        onClick={onEdit}
        className="min-h-11 shrink-0 rounded-[10px] px-1.5 text-xs font-semibold text-[var(--accent)] transition-colors hover:bg-[var(--accent-tint)]"
      >
        Edit
      </button>
    </div>
  );
}

function CardAction({
  icon: Icon, label, onClick, accent, danger, pressed,
}: {
  icon: typeof Pencil;
  label: string;
  onClick: () => void;
  accent?: boolean;
  danger?: boolean;
  pressed?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={pressed}
      className={`flex min-h-[52px] min-w-0 flex-col items-center justify-center gap-1 rounded-[9px] px-1 text-[0.65625rem] font-semibold transition-colors ${
        danger
          ? 'text-[var(--red)] hover:bg-[var(--status-danger-bg)]'
          : accent || pressed
            ? 'text-[var(--accent)] hover:bg-[var(--accent-tint)]'
            : 'text-[var(--text-2)] hover:bg-[var(--card)] hover:text-[var(--text)]'
      }`}
    >
      <Icon size={16} strokeWidth={2.2} />
      <span className="truncate">{label}</span>
    </button>
  );
}

function FilesCollapse({
  files, open, onToggle, onDownload, onDelete,
}: {
  files: NonNullable<ProjectType['files']>;
  open: boolean;
  onToggle: () => void;
  onDownload: (file: NonNullable<ProjectType['files']>[number]) => void;
  onDelete: (fileId: string) => void;
}) {
  return (
    <div className="mb-4">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="flex min-h-11 w-full items-center justify-between rounded-[12px] border border-[var(--border)] bg-[var(--card)] px-3 py-2 transition-colors hover:border-[var(--border-2)]"
      >
        <div className="flex items-center gap-2">
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-[var(--accent-tint)] text-[var(--accent)]">
            <FileText size={14} strokeWidth={2} />
          </span>
          <span className="text-xs font-bold text-[var(--text-2)]">Uploaded files</span>
          <span className="rounded-full bg-[var(--card-2)] px-2 py-0.5 font-mono text-[0.625rem] text-[var(--text-3)]">
            {files.length}
          </span>
        </div>
        <ChevronDown size={14} strokeWidth={2} className={`text-[var(--text-3)] transition-transform ${open ? '' : '-rotate-90'}`} />
      </button>
      {open && (
        <div className="mt-2 space-y-2">
          {files.map((f) => (
            <div key={f.id} className="flex min-h-14 items-center justify-between gap-2 rounded-[12px] border border-[var(--border)] bg-[var(--card)] p-3 shadow-sm">
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-[var(--text)]">{f.originalName}</p>
                <p className="font-mono text-[0.625rem] uppercase tracking-wider text-[var(--text-3)]">
                  {(f.sizeBytes / 1024).toFixed(0)} KB
                  {f.pageCount ? ` · ${f.pageCount}P` : ''}
                  {f.extractedItemCount ? ` · ${f.extractedItemCount} ITEMS` : ''}
                </p>
              </div>
              <span
                className={`shrink-0 rounded-md border px-2 py-1 text-[0.5625rem] font-bold uppercase tracking-wider ${
                  f.extractionStatus === 'done'
                    ? 'bg-[var(--green)]/10 text-[var(--green)] border-[var(--green)]/30'
                    : f.extractionStatus === 'processing'
                      ? 'bg-[var(--amber)]/10 text-[var(--amber)] border-[var(--amber)]/30'
                      : f.extractionStatus === 'failed'
                        ? 'bg-[var(--red)]/10 text-[var(--red)] border-[var(--red)]/30'
                        : 'bg-[var(--card)] text-[var(--text-3)] border-[var(--border)]'
                }`}
              >
                {f.extractionStatus}
              </span>
              <button
                type="button"
                onClick={() => onDownload(f)}
                aria-label={`Download ${f.originalName}`}
                className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-[var(--border)] text-[var(--text-2)] hover:border-[var(--accent)] hover:text-[var(--accent)]"
              >
                <Download size={14} />
              </button>
              <button
                type="button"
                onClick={() => onDelete(f.id)}
                aria-label={`Delete ${f.originalName}`}
                className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-[var(--border)] text-[var(--text-3)] hover:border-[var(--red)] hover:text-[var(--red)]"
              >
                <Trash2 size={14} />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function ItemDetailSheet({
  item,
  project,
  itemNumber,
  itemCount,
  onClose,
  onEdit,
  onTradeSteps,
  onCycleStatus,
  onTogglePriority,
  onCopy,
  onSend,
  onDelete,
}: {
  item: PunchItem;
  project: ProjectType;
  itemNumber: number;
  itemCount: number;
  onClose: () => void;
  onEdit: () => void;
  onTradeSteps: () => void;
  onCycleStatus: () => void;
  onTogglePriority: () => void;
  onCopy: () => void;
  onSend: () => void;
  onDelete: () => void;
}) {
  const dialogRef = useDialogFocus<HTMLElement>({ onClose });
  const source = sourceLabel(item.source);
  const projectLabel = project.lot
    ? `Site ${project.lot}${project.community ? ` · ${project.community}` : ''}`
    : project.community || project.address;
  const nextStatusLabel =
    item.status === 'pending'
      ? 'Start work'
      : item.status === 'wip'
        ? 'Mark done'
        : item.status === 'done'
          ? 'Mark N/A'
          : 'Reopen item';
  const updatedAt = new Date(item.updatedAt);
  const updatedLabel = Number.isNaN(updatedAt.getTime())
    ? 'Recently updated'
    : `Updated ${updatedAt.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
      })} at ${updatedAt.toLocaleTimeString('en-US', {
        hour: 'numeric',
        minute: '2-digit',
      })}`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-0 sm:items-center sm:p-4"
      onClick={onClose}
    >
      <section
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="item-detail-title"
        className="flex max-h-[94dvh] w-full flex-col overflow-hidden rounded-t-[24px] border border-[var(--border)] bg-[var(--bg)] shadow-2xl sm:max-w-2xl sm:rounded-[24px]"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex shrink-0 justify-center pb-0 pt-2.5 sm:hidden">
          <div className="h-1 w-10 rounded-full bg-[var(--border-2)]" />
        </div>
        <header className="flex shrink-0 items-center gap-3 border-b border-[var(--border)] bg-[var(--card)] px-4 pb-3 pt-3">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close item details"
            className="grid h-11 w-11 shrink-0 place-items-center rounded-[11px] border border-[var(--border)] bg-[var(--card)] text-[var(--text)] transition-colors hover:border-[var(--border-2)] hover:text-[var(--accent)]"
          >
            <ChevronLeft size={18} strokeWidth={2.2} />
          </button>
          <div className="min-w-0 flex-1">
            <div className="text-[0.9375rem] font-bold text-[var(--text)]">
              Item {itemNumber} of {itemCount}
            </div>
            <div className="truncate text-xs text-[var(--text-2)]">{projectLabel}</div>
          </div>
          <button
            type="button"
            onClick={onEdit}
            aria-label="Edit item"
            className="grid h-11 w-11 shrink-0 place-items-center rounded-[11px] border border-[var(--border)] bg-[var(--card)] text-[var(--text-2)] transition-colors hover:border-[var(--border-2)] hover:text-[var(--accent)]"
          >
            <MoreHorizontal size={19} strokeWidth={2.2} />
          </button>
        </header>

        <div className="flex-1 space-y-4 overflow-y-auto overscroll-contain px-4 py-4 sm:px-5">
          <section aria-labelledby="item-detail-title">
            <div className="flex flex-wrap gap-1.5">
              {item.priority === 'hot' && (
                <span className="rounded-md bg-[var(--status-danger-bg)] px-2.5 py-1 text-[0.65625rem] font-bold uppercase tracking-[0.04em] text-[var(--red)]">
                  Priority
                </span>
              )}
              {item.priority === 'elevated' && (
                <span className="rounded-md bg-[var(--status-wip-bg)] px-2.5 py-1 text-[0.65625rem] font-bold uppercase tracking-[0.04em] text-[var(--amber)]">
                  Elevated
                </span>
              )}
              <span
                className={`rounded-md px-2.5 py-1 text-[0.65625rem] font-bold uppercase tracking-[0.04em] ${
                  item.status === 'done'
                    ? 'bg-[var(--status-done-bg)] text-[var(--green)]'
                    : item.status === 'wip'
                      ? 'bg-[var(--status-wip-bg)] text-[var(--amber)]'
                      : 'bg-[var(--status-queued-bg)] text-[var(--status-queued)]'
                }`}
              >
                {item.status === 'wip' ? 'In progress' : item.status}
              </span>
              {source && (
                <span className="rounded-md bg-[var(--status-queued-bg)] px-2.5 py-1 text-[0.65625rem] font-bold uppercase tracking-[0.04em] text-[var(--status-queued)]">
                  {source}
                </span>
              )}
            </div>
            <h2
              id="item-detail-title"
              className="mt-2 text-[1.25rem] font-bold leading-[1.35] tracking-[-0.01em] text-[var(--text)]"
            >
              {item.text}
            </h2>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.8125rem] text-[var(--text-2)]">
              {item.location && (
                <span className="inline-flex items-center gap-1">
                  <MapPin size={13} strokeWidth={2} />
                  {item.location}
                </span>
              )}
              {item.trade && <span>{item.trade}</span>}
              {item.dueDate && <span>Complete by {formatCompactDate(item.dueDate)}</span>}
            </div>
          </section>

          <section aria-label="Item photos" className="no-scrollbar overflow-x-auto">
            <PhotoAttachments itemId={item.id} projectId={project.id} />
          </section>

          {item.notes && (
            <section className="rounded-[12px] border border-[var(--border)] bg-[var(--card)] px-4 py-3">
              <div className="text-[0.65625rem] font-bold uppercase tracking-[0.08em] text-[var(--text-3)]">
                Notes
              </div>
              <p className="mt-1.5 whitespace-pre-wrap text-[0.8125rem] leading-relaxed text-[var(--text-2)]">
                {item.notes}
              </p>
            </section>
          )}

          <PersistedTradeTimeline item={item} onEdit={onTradeSteps} />

          <section className="flex items-start gap-2.5 rounded-[12px] border border-[var(--border)] bg-[var(--card)] px-4 py-3">
            <Clock3 size={15} strokeWidth={1.8} className="mt-0.5 shrink-0 text-[var(--text-3)]" />
            <div className="min-w-0 text-[0.78125rem] leading-relaxed text-[var(--text-2)]">
              <div>{updatedLabel}</div>
              {(item.sendDate || item.dueDate || item.assignee) && (
                <div className="mt-0.5">
                  {[
                    item.assignee ? `Assigned to ${item.assignee}` : '',
                    item.sendDate ? `request ${formatCompactDate(item.sendDate)}` : '',
                    item.dueDate ? `due ${formatCompactDate(item.dueDate)}` : '',
                  ].filter(Boolean).join(' · ')}
                </div>
              )}
            </div>
          </section>

          <section aria-label="Item actions" className="grid grid-cols-4 gap-1 rounded-[12px] border border-[var(--border)] bg-[var(--card)] p-1.5">
            <CardAction icon={Check} label={nextStatusLabel} onClick={onCycleStatus} />
            <CardAction
              icon={Zap}
              label={item.priority === 'hot' ? 'Unflag' : 'Priority'}
              onClick={onTogglePriority}
              pressed={item.priority === 'hot'}
            />
            <CardAction icon={Copy} label="Copy" onClick={onCopy} />
            <CardAction icon={Trash2} label="Delete" onClick={onDelete} danger />
          </section>
        </div>

        <footer className="flex shrink-0 gap-2.5 border-t border-[var(--border)] bg-[var(--card)] px-4 pb-[max(20px,env(safe-area-inset-bottom))] pt-3 sm:px-5 sm:pb-4">
          <button
            type="button"
            onClick={onEdit}
            className="h-[52px] flex-1 rounded-[14px] border border-[var(--border)] bg-[var(--card)] text-sm font-semibold text-[var(--text)] transition-colors hover:bg-[var(--card-2)]"
          >
            Edit item
          </button>
          <button
            type="button"
            onClick={onSend}
            className="flex h-[52px] flex-1 items-center justify-center gap-2 rounded-[14px] bg-[var(--accent)] text-sm font-bold text-white shadow-[var(--shadow-accent)] transition-colors hover:bg-[var(--accent-hover)]"
          >
            <Send size={16} strokeWidth={2.2} />
            Send item
          </button>
        </footer>
      </section>
    </div>
  );
}

function PersistedTradeTimeline({ item, onEdit }: { item: PunchItem; onEdit: () => void }) {
  const steps = (item.tradeSteps ?? []).slice().sort((a, b) => a.sequence - b.sequence);

  return (
    <section className="rounded-[14px] border border-[var(--border)] bg-[var(--card)] px-4 py-3.5 shadow-[var(--shadow-card)]">
      <div className="flex min-h-11 items-center justify-between gap-3 border-b border-[var(--divider)] pb-2">
        <div className="text-[0.6875rem] font-bold uppercase tracking-[0.08em] text-[var(--accent)]">
          Trade sequence · {steps.length} {steps.length === 1 ? 'step' : 'steps'}
        </div>
        <button
          type="button"
          onClick={onEdit}
          className="min-h-11 shrink-0 rounded-[9px] px-2 text-xs font-semibold text-[var(--accent)] transition-colors hover:bg-[var(--accent-tint)]"
        >
          {steps.length ? 'Edit' : 'Add'}
        </button>
      </div>

      {steps.length === 0 ? (
        <button
          type="button"
          onClick={onEdit}
          className="mt-3 flex min-h-[60px] w-full items-center justify-center gap-2 rounded-[12px] border border-dashed border-[var(--border-2)] bg-[var(--card-2)] px-4 text-sm font-semibold text-[var(--text-2)] transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)]"
        >
          <ListPlus size={17} strokeWidth={2.1} />
          Add an ordered trade sequence
        </button>
      ) : (
        <div className="pt-3">
          {steps.map((step, index) => {
            const isDone = step.status === 'done';
            const isActive = step.status === 'active';
            const statusLabel = isDone ? 'Done' : isActive ? 'Active' : 'Waiting';
            return (
              <div
                key={step.id || `${step.sequence}-${step.note}`}
                className={`flex gap-3 ${!isDone && !isActive ? 'opacity-75' : ''}`}
              >
                <div className="flex shrink-0 flex-col items-center">
                  <div
                    className={`grid h-8 w-8 place-items-center rounded-full font-mono text-xs font-bold ${
                      isDone
                        ? 'bg-[var(--green)] text-white'
                        : isActive
                          ? 'bg-[var(--accent)] text-white'
                          : 'border-2 border-[var(--border-2)] bg-[var(--card)] text-[var(--text-2)]'
                    }`}
                  >
                    {isDone ? <Check size={14} strokeWidth={3} /> : index + 1}
                  </div>
                  {index < steps.length - 1 && (
                    <div
                      className={`min-h-4 w-0.5 flex-1 ${
                        isDone ? 'bg-[var(--green)]' : 'bg-[var(--border)]'
                      }`}
                    />
                  )}
                </div>
                <div className="min-w-0 flex-1 pb-3">
                  <div
                    className={`rounded-[14px] border px-3.5 py-3 ${
                      isActive
                        ? 'border-[var(--accent)] bg-[var(--accent-tint)]'
                        : 'border-[var(--border)] bg-[var(--card)]'
                    }`}
                  >
                    <div className="flex items-start gap-2">
                      <div className="min-w-0 flex-1">
                        <div
                          className={`text-[0.90625rem] font-bold leading-snug text-[var(--text)] ${
                            isDone ? 'line-through' : ''
                          }`}
                        >
                          {step.trade || item.trade}
                          {step.note ? ` — ${step.note}` : ''}
                        </div>
                        {(item.assignee || step.dueDate) && (
                          <div className="mt-1 text-xs text-[var(--text-2)]">
                            {[
                              item.assignee,
                              step.dueDate ? `due ${formatCompactDate(step.dueDate)}` : '',
                            ].filter(Boolean).join(' · ')}
                          </div>
                        )}
                      </div>
                      <span
                        className={`shrink-0 rounded-md px-2 py-1 text-[0.65625rem] font-bold uppercase ${
                          isDone
                            ? 'bg-[var(--status-done-bg)] text-[var(--green)]'
                            : isActive
                              ? 'bg-[var(--status-wip-bg)] text-[var(--amber)]'
                              : 'bg-[var(--status-queued-bg)] text-[var(--status-queued)]'
                        }`}
                      >
                        {statusLabel}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

function EditItemModal({
  item, projectId, onChange, onSave, onClose,
}: {
  item: PunchItem;
  projectId: string;
  onChange: (next: PunchItem) => void;
  onSave: () => void;
  onClose: () => void;
}) {
  const dialogRef = useDialogFocus<HTMLDivElement>({ onClose });
  const source = sourceLabel(item.source);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 sm:items-center sm:p-4" onClick={onClose}>
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="edit-item-title"
        className="flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-[24px] border border-[var(--border)] bg-[var(--card)] shadow-2xl sm:max-w-lg sm:rounded-[20px]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 justify-center pb-0 pt-2.5 sm:hidden">
          <div className="h-1 w-10 rounded-full bg-[var(--border-2)]" />
        </div>
        <div className="flex shrink-0 items-start gap-3 border-b border-[var(--border)] px-4 pb-3 pt-3 sm:px-5">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap gap-1.5">
              <span
                className={`rounded-md px-2 py-1 text-[0.625rem] font-bold uppercase tracking-[0.04em] ${
                  item.status === 'done'
                    ? 'bg-[var(--green)]/10 text-[var(--green)]'
                    : item.status === 'wip'
                      ? 'bg-[var(--amber)]/10 text-[var(--amber)]'
                      : 'bg-[var(--card-2)] text-[var(--text-2)]'
                }`}
              >
                {item.status === 'wip' ? 'In progress' : item.status}
              </span>
              {item.priority === 'hot' && (
                <span className="rounded-md bg-[var(--red)]/10 px-2 py-1 text-[0.625rem] font-bold uppercase tracking-[0.04em] text-[var(--red)]">
                  Priority
                </span>
              )}
              {source && (
                <span className="rounded-md bg-[var(--card-3)] px-2 py-1 text-[0.625rem] font-bold uppercase tracking-[0.04em] text-[var(--text-2)]">
                  {source}
                </span>
              )}
            </div>
            <h3 id="edit-item-title" className="mt-2 text-[1.25rem] font-bold leading-[1.35] tracking-[-0.01em] text-[var(--text)]">
              {item.text}
            </h3>
            {item.location && (
              <p className="mt-1 flex items-center gap-1 text-[0.78125rem] text-[var(--text-3)]">
                <MapPin size={13} strokeWidth={2} />
                {item.location}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close item details"
            className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-[var(--border)] bg-[var(--card-2)] text-[var(--text-3)] transition-colors hover:text-[var(--text)]"
          >
            <X size={18} strokeWidth={2} />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-5">
          <Field label="Description">
            <textarea
              className="w-full resize-none rounded-[12px] border border-[var(--border)] bg-[var(--card-2)] px-3 py-3 text-sm text-[var(--text)] outline-none transition-colors focus:border-[var(--accent)]"
              rows={3}
              value={item.text}
              onChange={(e) => onChange({ ...item, text: e.target.value })}
              autoFocus
            />
          </Field>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Trade">
              <select
                className="h-11 w-full rounded-[10px] border border-[var(--border)] bg-[var(--card-2)] px-3 text-sm text-[var(--text)] outline-none transition-colors focus:border-[var(--accent)]"
                value={item.trade}
                onChange={(e) => onChange({ ...item, trade: e.target.value })}
              >
                {TRADES.map((trade) => (
                  <option key={trade} value={trade}>{trade}</option>
                ))}
              </select>
            </Field>
            <Field label="Priority">
              <select
                className="h-11 w-full rounded-[10px] border border-[var(--border)] bg-[var(--card-2)] px-3 text-sm text-[var(--text)] outline-none transition-colors focus:border-[var(--accent)]"
                value={item.priority}
                onChange={(e) => onChange({ ...item, priority: e.target.value as PunchItem['priority'] })}
              >
                <option value="normal">Normal</option>
                <option value="elevated">Elevated</option>
                <option value="hot">Priority</option>
              </select>
            </Field>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <Field label="Status">
              <select
                className="h-11 w-full rounded-[10px] border border-[var(--border)] bg-[var(--card-2)] px-2.5 text-sm text-[var(--text)] outline-none transition-colors focus:border-[var(--accent)]"
                value={item.status}
                onChange={(e) => onChange({ ...item, status: e.target.value as PunchItem['status'] })}
              >
                <option value="pending">Open</option>
                <option value="wip">WIP</option>
                <option value="done">Done</option>
                <option value="na">N/A</option>
              </select>
            </Field>
            <Field label="Due Date">
              <input
                type="date"
                className="h-11 w-full rounded-[10px] border border-[var(--border)] bg-[var(--card-2)] px-2 text-xs text-[var(--text)] outline-none transition-colors focus:border-[var(--accent)]"
                value={item.dueDate || ''}
                onChange={(e) => onChange({ ...item, dueDate: e.target.value || null })}
              />
            </Field>
            <Field label="Trade ETA">
              <input
                type="date"
                className="h-11 w-full rounded-[10px] border border-[var(--border)] bg-[var(--card-2)] px-2 text-xs text-[var(--text)] outline-none transition-colors focus:border-[var(--accent)]"
                value={item.etaDate || ''}
                onChange={(e) =>
                  onChange({
                    ...item,
                    etaDate: e.target.value || null,
                    etaStatus: e.target.value ? 'confirmed' : item.etaStatus,
                  })
                }
              />
            </Field>
          </div>

          <Field label="Location">
            <input
              className="h-11 w-full rounded-[10px] border border-[var(--border)] bg-[var(--card-2)] px-3 text-sm text-[var(--text)] outline-none transition-colors focus:border-[var(--accent)]"
              placeholder="e.g. Kitchen"
              value={item.location}
              onChange={(e) => onChange({ ...item, location: e.target.value })}
            />
          </Field>
          <Field label="Assign to trade partner">
            <input
              className="h-11 w-full rounded-[10px] border border-[var(--border)] bg-[var(--card-2)] px-3 text-sm text-[var(--text)] outline-none transition-colors focus:border-[var(--accent)]"
              placeholder="Trade partner name"
              value={item.assignee}
              onChange={(e) => onChange({ ...item, assignee: e.target.value })}
            />
          </Field>
          <Field label="Notes">
            <textarea
              className="w-full resize-none rounded-[12px] border border-[var(--border)] bg-[var(--card-2)] px-3 py-3 text-sm text-[var(--text)] outline-none transition-colors focus:border-[var(--accent)]"
              rows={2}
              value={item.notes}
              onChange={(e) => onChange({ ...item, notes: e.target.value })}
            />
          </Field>

          <section className="rounded-[14px] border border-[var(--border)] bg-[var(--card-2)] p-3">
            <div className="mb-2 text-[0.625rem] font-bold uppercase tracking-[0.08em] text-[var(--text-3)]">Photos</div>
            <PhotoAttachments itemId={item.id} projectId={projectId} />
          </section>
        </div>

        <div className="flex shrink-0 gap-2 border-t border-[var(--border)] bg-[var(--card)] px-4 pb-[max(20px,env(safe-area-inset-bottom))] pt-3 sm:px-5 sm:pb-4">
          <button
            type="button"
            onClick={onClose}
            className="h-[52px] flex-1 rounded-[14px] border border-[var(--border)] bg-[var(--card)] text-sm font-semibold text-[var(--text)] transition-colors hover:bg-[var(--card-2)]"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onSave}
            className="h-[52px] flex-1 rounded-[14px] bg-[var(--accent)] text-sm font-bold text-white shadow-sm shadow-[var(--accent-glow)] transition-colors hover:bg-[var(--accent-hover)]"
          >
            Save item
          </button>
        </div>
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <div className="mb-1.5 text-[0.625rem] font-bold uppercase tracking-[0.08em] text-[var(--text-3)]">{label}</div>
      {children}
    </label>
  );
}

const MANUAL = '__manual__';

interface TradeStepDraft {
  draftKey: string;
  id?: string;
  trade: string;
  note: string;
  dueDate: string;
  status?: TradeStep['status'];
}

function TradeStepsModal({
  item, onClose, onSaved,
}: {
  item: PunchItem;
  onClose: () => void;
  onSaved: () => void;
}) {
  const addToast = useUI((s) => s.addToast);
  const dialogRef = useDialogFocus<HTMLDivElement>({ onClose });
  const [contacts, setContacts] = useState<Contact[]>([]);
  const nextDraftKey = useRef(0);
  const [steps, setSteps] = useState<TradeStepDraft[]>(() =>
    (item.tradeSteps ?? [])
      .slice()
      .sort((a, b) => a.sequence - b.sequence)
      .map((step) => ({
        draftKey: step.id,
        id: step.id,
        trade: step.trade || item.trade || 'Uncategorized',
        note: step.note,
        dueDate: step.dueDate || '',
        status: step.status,
      })),
  );
  const [newStepTrade, setNewStepTrade] = useState(item.trade || 'Uncategorized');
  const [newStep, setNewStep] = useState('');
  const [newStepDueDate, setNewStepDueDate] = useState('');
  const [assignee, setAssignee] = useState(item.assignee || '');
  const [manualMode, setManualMode] = useState(false);
  const [sendDate, setSendDate] = useState(item.sendDate || '');
  const [dueDate, setDueDate] = useState(item.dueDate || '');
  const [notes, setNotes] = useState(item.notes || '');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    listContacts()
      .then((r) => {
        setContacts(r.contacts);
        // If the current assignee isn't a known contact, treat it as manual entry.
        if (item.assignee && !r.contacts.some((c) => c.name === item.assignee)) setManualMode(true);
      })
      .catch(() => {});
  }, [item.assignee]);

  const addStep = () => {
    const note = newStep.trim();
    if (!note) return;
    const trade = newStepTrade.trim() || item.trade || 'Uncategorized';
    const draftKey = `new-step-${nextDraftKey.current}`;
    nextDraftKey.current += 1;
    setSteps((current) => [
      ...current,
      {
        draftKey,
        trade,
        note,
        dueDate: newStepDueDate,
      },
    ]);
    setNewStep('');
    setNewStepDueDate('');
  };
  const updateStep = (index: number, patch: Partial<TradeStepDraft>) => {
    setSteps((current) =>
      current.map((step, stepIndex) =>
        stepIndex === index ? { ...step, ...patch } : step,
      ),
    );
  };
  const removeStep = (i: number) => setSteps((s) => s.filter((_, idx) => idx !== i));
  const moveStep = (i: number, dir: -1 | 1) => {
    setSteps((s) => {
      const j = i + dir;
      if (j < 0 || j >= s.length) return s;
      const next = s.slice();
      const tmp = next[i]!;
      next[i] = next[j]!;
      next[j] = tmp;
      return next;
    });
  };

  const save = async () => {
    if (steps.some((step) => !step.trade.trim() || !step.note.trim())) {
      addToast('Every sequence step needs a trade and work note', 'error');
      return;
    }
    setSaving(true);
    try {
      await saveTradeSteps(item.id, {
        steps: steps.map((step) => ({
          ...(step.id ? { id: step.id } : {}),
          trade: step.trade.trim(),
          note: step.note.trim(),
          dueDate: step.dueDate || null,
        })),
        assignee,
        notes,
        sendDate: sendDate || null,
        dueDate: dueDate || null,
      });
      addToast('Trade steps saved', 'success');
      onSaved();
    } catch {
      addToast('Failed to save trade steps', 'error');
      setSaving(false);
    }
  };

  const selectValue = manualMode ? MANUAL : assignee || '';

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 sm:items-center sm:p-4" onClick={onClose}>
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="trade-steps-title"
        className="flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-[24px] border border-[var(--border)] bg-[var(--card)] shadow-2xl sm:max-w-lg sm:rounded-[20px]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 justify-center pb-0 pt-2.5 sm:hidden">
          <div className="h-1 w-10 rounded-full bg-[var(--border-2)]" />
        </div>
        <div className="flex shrink-0 items-start gap-3 border-b border-[var(--border)] px-4 pb-3 pt-3 sm:px-5">
          <div className="min-w-0 flex-1">
            <div className="text-[0.625rem] font-bold uppercase tracking-[0.08em] text-[var(--accent)]">
              Trade steps · {steps.length || 'New'} {steps.length === 1 ? 'step' : 'steps'}
            </div>
            <h3 id="trade-steps-title" className="mt-1 text-[1.125rem] font-bold leading-[1.35] tracking-[-0.01em] text-[var(--text)]">
              {item.text}
            </h3>
            <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.78125rem] text-[var(--text-3)]">
              <span>
                {new Set(steps.map((step) => step.trade).filter(Boolean)).size || 1}{' '}
                {new Set(steps.map((step) => step.trade).filter(Boolean)).size === 1
                  ? 'trade'
                  : 'trades'}
              </span>
              {item.location && (
                <span className="inline-flex items-center gap-1">
                  <MapPin size={12} strokeWidth={2} />
                  {item.location}
                </span>
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close trade steps"
            className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-[var(--border)] bg-[var(--card-2)] text-[var(--text-3)] transition-colors hover:text-[var(--text)]"
          >
            <X size={18} strokeWidth={2} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-4 sm:px-5">
          {/* Ordered sequence editor. Persisted status is displayed but never rewritten here. */}
          <section aria-label="Work sequence">
            {steps.length === 0 && (
              <div className="mb-3 rounded-[14px] border border-dashed border-[var(--border-2)] bg-[var(--card-2)] px-4 py-5 text-center">
                <ListPlus size={22} strokeWidth={1.8} className="mx-auto mb-2 text-[var(--text-3)]" />
                <p className="text-sm font-semibold text-[var(--text-2)]">No trade steps yet</p>
                <p className="mt-1 text-xs text-[var(--text-3)]">Add the work in the order it should be completed.</p>
              </div>
            )}
            {steps.map((step, index) => {
              const isDone = step.status === 'done';
              const isActive = step.status === 'active';
              const statusLabel = isDone ? 'Done' : isActive ? 'Active' : 'Waiting';
              return (
              <div key={step.draftKey} className="flex gap-3">
                <div className="flex shrink-0 flex-col items-center">
                  <div
                    className={`grid h-8 w-8 place-items-center rounded-full font-mono text-xs font-bold ${
                      isDone
                        ? 'bg-[var(--green)] text-white'
                        : isActive
                          ? 'bg-[var(--accent)] text-white'
                          : 'border-2 border-[var(--border-2)] bg-[var(--card)] text-[var(--text-2)]'
                    }`}
                  >
                    {isDone ? <Check size={14} strokeWidth={3} /> : index + 1}
                  </div>
                  {index < steps.length - 1 && (
                    <div
                      className={`min-h-4 w-0.5 flex-1 ${
                        isDone ? 'bg-[var(--green)]' : 'bg-[var(--border)]'
                      }`}
                    />
                  )}
                </div>
                <div className="min-w-0 flex-1 pb-3">
                  <div
                    className={`rounded-[14px] border p-3 ${
                      isActive
                        ? 'border-[var(--accent)] bg-[var(--accent-tint)]'
                        : 'border-[var(--border)] bg-[var(--card)]'
                    }`}
                  >
                    <div className="flex min-h-7 items-center justify-between gap-2">
                      <div className="text-[0.625rem] font-bold uppercase tracking-[0.07em] text-[var(--text-3)]">
                        Step {index + 1}
                      </div>
                      {step.status && (
                        <span
                          className={`rounded-md px-2 py-1 text-[0.625rem] font-bold uppercase tracking-[0.04em] ${
                            isDone
                              ? 'bg-[var(--status-done-bg)] text-[var(--green)]'
                              : isActive
                                ? 'bg-[var(--status-wip-bg)] text-[var(--amber)]'
                                : 'bg-[var(--status-queued-bg)] text-[var(--status-queued)]'
                          }`}
                        >
                          {statusLabel}
                        </span>
                      )}
                    </div>
                    <div className="mt-2 grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(9rem,0.65fr)]">
                      <label className="block">
                        <span className="mb-1.5 block text-xs font-semibold text-[var(--text-2)]">
                          Trade
                        </span>
                        <select
                          value={step.trade}
                          onChange={(event) => updateStep(index, { trade: event.target.value })}
                          className="h-11 w-full rounded-[10px] border border-[var(--border)] bg-[var(--card-2)] px-3 text-sm text-[var(--text)] outline-none transition-colors focus:border-[var(--accent)]"
                        >
                          {step.trade && !TRADES.includes(step.trade) && (
                            <option value={step.trade}>{step.trade}</option>
                          )}
                          {TRADES.map((trade) => (
                            <option key={trade} value={trade}>{trade}</option>
                          ))}
                        </select>
                      </label>
                      <label className="block">
                        <span className="mb-1.5 block text-xs font-semibold text-[var(--text-2)]">
                          Step due date
                        </span>
                        <input
                          type="date"
                          value={step.dueDate}
                          onChange={(event) => updateStep(index, { dueDate: event.target.value })}
                          className="h-11 w-full rounded-[10px] border border-[var(--border)] bg-[var(--card-2)] px-2 text-sm text-[var(--text)] outline-none transition-colors focus:border-[var(--accent)]"
                        />
                      </label>
                    </div>
                    <label className="mt-3 block">
                      <span className="mb-1.5 block text-xs font-semibold text-[var(--text-2)]">
                        Work note
                      </span>
                      <textarea
                        value={step.note}
                        onChange={(event) => updateStep(index, { note: event.target.value })}
                        rows={2}
                        className="min-h-[72px] w-full resize-y rounded-[10px] border border-[var(--border)] bg-[var(--card-2)] px-3 py-2.5 text-sm leading-relaxed text-[var(--text)] outline-none transition-colors focus:border-[var(--accent)]"
                      />
                    </label>
                    <div className="mt-2 flex justify-end gap-1 border-t border-[var(--border)] pt-1.5">
                      <button
                        type="button"
                        onClick={() => moveStep(index, -1)}
                        disabled={index === 0}
                        aria-label={`Move step ${index + 1} up`}
                        className="grid h-11 w-11 place-items-center rounded-[10px] text-[var(--text-3)] transition-colors hover:bg-[var(--card-2)] hover:text-[var(--text)] disabled:opacity-25"
                      >
                        <ChevronUp size={16} strokeWidth={2.3} />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveStep(index, 1)}
                        disabled={index === steps.length - 1}
                        aria-label={`Move step ${index + 1} down`}
                        className="grid h-11 w-11 place-items-center rounded-[10px] text-[var(--text-3)] transition-colors hover:bg-[var(--card-2)] hover:text-[var(--text)] disabled:opacity-25"
                      >
                        <ChevronDown size={16} strokeWidth={2.3} />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeStep(index)}
                        aria-label={`Remove step ${index + 1}`}
                        className="grid h-11 w-11 place-items-center rounded-[10px] text-[var(--text-3)] transition-colors hover:bg-[var(--red)]/10 hover:text-[var(--red)]"
                      >
                        <Trash2 size={16} strokeWidth={2.2} />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
              );
            })}
            <div className="flex gap-2">
              <span className="grid h-11 w-8 shrink-0 place-items-center self-start">
                <span className="grid h-8 w-8 place-items-center rounded-full border border-dashed border-[var(--border-2)] text-[var(--text-3)]">
                  <Plus size={14} strokeWidth={2.2} />
                </span>
              </span>
              <div className="min-w-0 flex-1 rounded-[14px] border border-dashed border-[var(--border-2)] bg-[var(--card-2)] p-3">
                <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(9rem,0.65fr)]">
                  <label className="block">
                    <span className="mb-1.5 block text-xs font-semibold text-[var(--text-2)]">
                      Next trade
                    </span>
                    <select
                      value={newStepTrade}
                      onChange={(event) => setNewStepTrade(event.target.value)}
                      className="h-11 w-full rounded-[10px] border border-[var(--border)] bg-[var(--card)] px-3 text-sm text-[var(--text)] outline-none transition-colors focus:border-[var(--accent)]"
                    >
                      {newStepTrade && !TRADES.includes(newStepTrade) && (
                        <option value={newStepTrade}>{newStepTrade}</option>
                      )}
                      {TRADES.map((trade) => (
                        <option key={trade} value={trade}>{trade}</option>
                      ))}
                    </select>
                  </label>
                  <label className="block">
                    <span className="mb-1.5 block text-xs font-semibold text-[var(--text-2)]">
                      Step due date
                    </span>
                    <input
                      type="date"
                      value={newStepDueDate}
                      onChange={(event) => setNewStepDueDate(event.target.value)}
                      className="h-11 w-full rounded-[10px] border border-[var(--border)] bg-[var(--card)] px-2 text-sm text-[var(--text)] outline-none transition-colors focus:border-[var(--accent)]"
                    />
                  </label>
                </div>
                <label className="mt-3 block">
                  <span className="mb-1.5 block text-xs font-semibold text-[var(--text-2)]">
                    Work note
                  </span>
                  <textarea
                    value={newStep}
                    onChange={(event) => setNewStep(event.target.value)}
                    rows={2}
                    placeholder="Describe the work this trade should complete…"
                    className="min-h-[72px] w-full resize-y rounded-[10px] border border-[var(--border)] bg-[var(--card)] px-3 py-2.5 text-sm leading-relaxed text-[var(--text)] outline-none placeholder:text-[var(--text-3)] focus:border-[var(--accent)]"
                  />
                </label>
                <div className="mt-3 flex justify-end">
                <button
                  type="button"
                  onClick={addStep}
                  disabled={!newStep.trim()}
                    className="h-11 rounded-[10px] bg-[var(--accent)] px-4 text-sm font-semibold text-white transition-colors hover:bg-[var(--accent-hover)] disabled:opacity-40"
                >
                    Add step
                </button>
                </div>
              </div>
            </div>
          </section>

          <div className="my-4 h-px bg-[var(--border)]" />

          <section className="space-y-4 rounded-[14px] border border-[var(--border)] bg-[var(--card-2)] p-3.5">
            <Field label="Assign to trade partner">
              <select
                value={selectValue}
                onChange={(e) => {
                  if (e.target.value === MANUAL) {
                    setManualMode(true);
                    setAssignee('');
                  } else {
                    setManualMode(false);
                    setAssignee(e.target.value);
                  }
                }}
                className="h-11 w-full rounded-[10px] border border-[var(--border)] bg-[var(--card)] px-3 text-sm text-[var(--text)] outline-none transition-colors focus:border-[var(--accent)]"
              >
                <option value="">— Choose a trade partner —</option>
                {contacts.map((contact) => (
                  <option key={contact.id} value={contact.name}>
                    {contact.name}{contact.trade ? ` (${contact.trade})` : ''}
                  </option>
                ))}
                <option value={MANUAL}>Someone else (enter manually)</option>
              </select>
              {manualMode && (
                <input
                  value={assignee}
                  onChange={(e) => setAssignee(e.target.value)}
                  placeholder="Trade partner name"
                  autoFocus
                  className="mt-2 h-11 w-full rounded-[10px] border border-[var(--border)] bg-[var(--card)] px-3 text-sm text-[var(--text)] outline-none placeholder:text-[var(--text-3)] focus:border-[var(--accent)]"
                />
              )}
            </Field>

            <div className="grid grid-cols-2 gap-3">
              <Field label="Send request on">
                <input
                  type="date"
                  value={sendDate}
                  onChange={(e) => setSendDate(e.target.value)}
                  className="h-11 w-full rounded-[10px] border border-[var(--border)] bg-[var(--card)] px-2 text-sm text-[var(--text)] outline-none transition-colors focus:border-[var(--accent)]"
                />
              </Field>
              <Field label="Item complete by">
                <input
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="h-11 w-full rounded-[10px] border border-[var(--border)] bg-[var(--card)] px-2 text-sm text-[var(--text)] outline-none transition-colors focus:border-[var(--accent)]"
                />
              </Field>
            </div>
          </section>

          <div className="mt-4">
            <Field label="Notes for the trade (optional)">
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={2}
                placeholder="e.g. Homeowner walk-through Friday — please prioritize"
                className="w-full resize-none rounded-[12px] border border-[var(--border)] bg-[var(--card-2)] px-3 py-3 text-sm text-[var(--text)] outline-none placeholder:text-[var(--text-3)] focus:border-[var(--accent)]"
              />
            </Field>
          </div>
        </div>

        <div className="flex shrink-0 gap-2 border-t border-[var(--border)] bg-[var(--card)] px-4 pb-[max(20px,env(safe-area-inset-bottom))] pt-3 sm:px-5 sm:pb-4">
          <button
            type="button"
            onClick={onClose}
            className="h-[52px] flex-1 rounded-[14px] border border-[var(--border)] bg-[var(--card)] text-sm font-semibold text-[var(--text)] transition-colors hover:bg-[var(--card-2)]"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={save}
            disabled={saving || steps.some((step) => !step.trade.trim() || !step.note.trim())}
            className="flex h-[52px] flex-1 items-center justify-center gap-2 rounded-[14px] bg-[var(--accent)] text-sm font-bold text-white shadow-sm shadow-[var(--accent-glow)] transition-colors hover:bg-[var(--accent-hover)] disabled:opacity-50"
          >
            {saving ? <Loader2 size={17} className="animate-spin" /> : 'Save sequence'}
          </button>
        </div>
      </div>
    </div>
  );
}
