import { useEffect, useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import {
  AlertCircle,
  Camera,
  Check,
  FileImage,
  ImagePlus,
  Loader2,
  Mic,
  MicOff,
  Save,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import {
  addPlaybookTaskEvidence,
  deletePlaybookTaskEvidence,
  getPlaybookEvidenceContent,
  updateProjectPlaybookTask,
} from '../../api/playbooks';
import type { PlaybookEvidence, ProjectPlaybookTask } from '../../api/playbooks';
import { useWalkSpeech } from '../../hooks/useWalkSpeech';
import { useUI } from '../../stores/ui';

interface TaskDetailModalProps {
  projectId: string;
  task: ProjectPlaybookTask;
  onClose: () => void;
  onChanged: () => Promise<void> | void;
}

function formatDateTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
}

function formatBytes(value: number | null): string {
  if (!value) return '';
  if (value < 1024 * 1024) return `${Math.max(1, Math.round(value / 1024))} KB`;
  return `${(value / (1024 * 1024)).toFixed(1)} MB`;
}

function sourceLabel(source: PlaybookEvidence['source']): string {
  if (source === 'camera') return 'Camera';
  if (source === 'voice') return 'Voice note';
  return 'Manual note';
}

export function TaskDetailModal({
  projectId,
  task,
  onClose,
  onChanged,
}: TaskDetailModalProps) {
  const addToast = useUI((state) => state.addToast);
  const speech = useWalkSpeech();
  const clearSpeech = speech.clear;
  const dialogRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const usedSpeechRef = useRef(false);
  const [taskNotes, setTaskNotes] = useState(task.notes || '');
  const [selectedPhoto, setSelectedPhoto] = useState<File | null>(null);
  const [savingNotes, setSavingNotes] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [evidenceUrls, setEvidenceUrls] = useState<Record<string, string>>({});

  useEffect(() => setTaskNotes(task.notes || ''), [task.id, task.notes]);

  useEffect(() => {
    clearSpeech();
    setSelectedPhoto(null);
    usedSpeechRef.current = false;
  }, [clearSpeech, task.id]);

  useEffect(() => {
    const previousFocus = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    requestAnimationFrame(() => dialogRef.current?.focus());
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
      requestAnimationFrame(() => previousFocus?.focus());
    };
  }, [onClose]);

  useEffect(() => {
    let cancelled = false;
    const createdUrls: string[] = [];
    setEvidenceUrls({});

    const loadImages = async () => {
      const imageEvidence = task.evidence.filter((item) => item.mimeType?.startsWith('image/'));
      const entries = await Promise.all(
        imageEvidence.map(async (item): Promise<[string, string] | null> => {
          try {
            const blob = await getPlaybookEvidenceContent(projectId, task.id, item);
            const url = URL.createObjectURL(blob);
            createdUrls.push(url);
            return [item.id, url];
          } catch {
            return null;
          }
        }),
      );
      if (!cancelled) {
        setEvidenceUrls(Object.fromEntries(entries.filter((entry): entry is [string, string] => entry !== null)));
      }
    };
    void loadImages();

    return () => {
      cancelled = true;
      createdUrls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [projectId, task.evidence, task.id]);

  const choosePhoto = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] || null;
    event.target.value = '';
    if (file && !file.type.startsWith('image/')) {
      addToast('Choose an image file', 'error');
      return;
    }
    setSelectedPhoto(file);
  };

  const toggleDictation = () => {
    if (speech.listening) {
      speech.stop();
      return;
    }
    usedSpeechRef.current = true;
    speech.start();
  };

  const saveNotes = async () => {
    setSavingNotes(true);
    try {
      await updateProjectPlaybookTask(projectId, task.id, { notes: taskNotes.trim() });
      await onChanged();
      addToast('Task notes saved', 'success');
    } catch (error) {
      addToast(error instanceof Error ? error.message : 'Could not save notes', 'error');
    } finally {
      setSavingNotes(false);
    }
  };

  const addEvidence = async () => {
    const note = `${speech.text} ${speech.interim}`.trim();
    if (!selectedPhoto && !note) {
      addToast('Add a photo, a note, or both', 'error');
      return;
    }
    speech.stop();
    setUploading(true);
    try {
      await addPlaybookTaskEvidence(projectId, task.id, {
        photo: selectedPhoto || undefined,
        note: note || undefined,
        source: selectedPhoto ? 'camera' : usedSpeechRef.current ? 'voice' : 'manual',
      });
      setSelectedPhoto(null);
      speech.clear();
      usedSpeechRef.current = false;
      await onChanged();
      addToast('Evidence added', 'success');
    } catch (error) {
      addToast(error instanceof Error ? error.message : 'Could not add evidence', 'error');
    } finally {
      setUploading(false);
    }
  };

  const removeEvidence = async (evidence: PlaybookEvidence) => {
    if (!window.confirm('Remove this evidence from the task?')) return;
    setDeletingId(evidence.id);
    try {
      await deletePlaybookTaskEvidence(projectId, task.id, evidence.id);
      await onChanged();
      addToast('Evidence removed', 'success');
    } catch (error) {
      addToast(error instanceof Error ? error.message : 'Could not remove evidence', 'error');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[80] flex items-end justify-center bg-black/65 p-0 backdrop-blur-sm sm:items-center sm:p-5"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="playbook-task-title"
        tabIndex={-1}
        className="flex max-h-[94dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl border-2 border-[var(--border)] bg-[var(--card)] shadow-2xl outline-none sm:rounded-3xl"
      >
        <header className="flex items-start justify-between gap-4 border-b border-[var(--border)] p-5 sm:p-6">
          <div className="min-w-0">
            <div className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--accent)]">
              Day {task.day} · {task.phaseName}
            </div>
            <h2 id="playbook-task-title" className="font-display mt-1 text-2xl font-black uppercase leading-tight text-[var(--text)] sm:text-3xl">
              {task.title}
            </h2>
            <p className="mt-1 text-xs text-[var(--text-3)]">{task.trade} · {task.taskType.replaceAll('_', ' ')}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close task details"
            className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border-2 border-[var(--border)] text-[var(--text-2)] transition hover:border-[var(--accent)] hover:text-[var(--accent)]"
          >
            <X size={20} />
          </button>
        </header>

        <div className="flex-1 space-y-6 overflow-y-auto p-5 sm:p-6">
          <section aria-labelledby="task-description-heading">
            <h3 id="task-description-heading" className="text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--text-3)]">Task details</h3>
            <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-[var(--text-2)]">{task.description}</p>
          </section>

          {(task.prerequisiteTasks.length > 0 || task.blockedBy.length > 0) && (
            <section className={`rounded-2xl border p-4 ${task.isBlocked ? 'border-[var(--amber)] bg-[color-mix(in_srgb,var(--amber)_9%,var(--card))]' : 'border-[var(--border)] bg-[var(--card-2)]'}`}>
              <h3 className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[var(--text)]">
                {task.isBlocked && <AlertCircle size={16} className="text-[var(--amber)]" />}
                {task.isBlocked ? 'Waiting on prerequisites' : 'Prerequisites'}
              </h3>
              <ul className="mt-3 space-y-2">
                {task.prerequisiteTasks.map((item) => {
                  const complete = item.status === 'complete' || item.status === 'skipped';
                  return (
                    <li key={item.key} className="flex items-start gap-2 text-xs text-[var(--text-2)]">
                      <span className={`mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full border ${complete ? 'border-[var(--green)] bg-[var(--green)] text-white' : 'border-[var(--border-2)]'}`}>
                        {complete && <Check size={10} strokeWidth={3} />}
                      </span>
                      <span>{item.title} <span className="text-[var(--text-3)]">({item.status.replaceAll('_', ' ')})</span></span>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          <section aria-labelledby="task-notes-heading">
            <div className="flex items-center justify-between gap-3">
              <h3 id="task-notes-heading" className="text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--text-3)]">Working notes</h3>
              <button
                type="button"
                onClick={() => void saveNotes()}
                disabled={savingNotes || taskNotes.trim() === (task.notes || '').trim()}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-bold text-[var(--accent)] disabled:opacity-40"
              >
                {savingNotes ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                Save notes
              </button>
            </div>
            <textarea
              value={taskNotes}
              onChange={(event) => setTaskNotes(event.target.value.slice(0, 4000))}
              rows={3}
              placeholder="Add coordination details, field observations, or follow-up notes…"
              className="mt-2 w-full resize-y rounded-xl border-2 border-[var(--border)] bg-[var(--card-2)] p-3 text-sm text-[var(--text)] outline-none transition focus:border-[var(--accent)]"
            />
          </section>

          <section aria-labelledby="task-evidence-heading">
            <div className="flex items-end justify-between gap-3">
              <div>
                <h3 id="task-evidence-heading" className="text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--text-3)]">Evidence</h3>
                <p className="mt-1 text-xs text-[var(--text-3)]">
                  {task.requiresEvidence ? 'Evidence is required before completion.' : 'Add an optional field photo or note.'}
                </p>
              </div>
              <span className="font-mono text-xs text-[var(--text-3)]">{task.evidence.length}</span>
            </div>

            {task.evidence.length > 0 && (
              <div className="mt-3 space-y-2">
                {task.evidence.map((item) => (
                  <article key={item.id} className="grid grid-cols-[64px_1fr_auto] gap-3 rounded-xl border border-[var(--border)] bg-[var(--card-2)] p-2.5">
                    <div className="grid h-16 w-16 place-items-center overflow-hidden rounded-lg bg-[var(--card-3)] text-[var(--text-3)]">
                      {evidenceUrls[item.id] ? (
                        <img src={evidenceUrls[item.id]} alt={item.note || item.originalName || 'Task evidence'} className="h-full w-full object-cover" />
                      ) : item.mimeType?.startsWith('image/') ? (
                        <Loader2 size={18} className="animate-spin" />
                      ) : (
                        <FileImage size={20} />
                      )}
                    </div>
                    <div className="min-w-0 py-1">
                      <div className="text-xs font-bold text-[var(--text)]">{sourceLabel(item.source)}</div>
                      {item.note && <p className="mt-1 whitespace-pre-wrap text-xs leading-5 text-[var(--text-2)]">{item.note}</p>}
                      <div className="mt-1 font-mono text-[9px] uppercase text-[var(--text-3)]">
                        {formatDateTime(item.createdAt)}{item.sizeBytes ? ` · ${formatBytes(item.sizeBytes)}` : ''}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void removeEvidence(item)}
                      disabled={deletingId === item.id}
                      aria-label="Remove evidence"
                      className="grid h-10 w-10 place-items-center rounded-lg text-[var(--text-3)] hover:bg-[var(--card-3)] hover:text-[var(--red)] disabled:opacity-50"
                    >
                      {deletingId === item.id ? <Loader2 size={16} className="animate-spin" /> : <Trash2 size={16} />}
                    </button>
                  </article>
                ))}
              </div>
            )}

            <div className="mt-3 rounded-2xl border-2 border-dashed border-[var(--border-2)] bg-[var(--card-2)] p-3 sm:p-4">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploading}
                  className="app-btn-ghost !min-h-11 !px-3 !py-2 text-xs"
                >
                  {selectedPhoto ? <Check size={16} /> : <Camera size={16} />}
                  {selectedPhoto ? 'Photo ready' : 'Take or choose photo'}
                </button>
                <button
                  type="button"
                  onClick={toggleDictation}
                  disabled={!speech.supported || uploading}
                  aria-pressed={speech.listening}
                  className={`inline-flex min-h-11 items-center gap-2 rounded-xl border-2 px-3 text-xs font-bold transition ${speech.listening ? 'border-[var(--red)] bg-[var(--red)] text-white' : 'border-[var(--border)] bg-[var(--card)] text-[var(--text)]'} disabled:opacity-45`}
                >
                  {speech.listening ? <Square size={15} fill="currentColor" /> : speech.supported ? <Mic size={16} /> : <MicOff size={16} />}
                  {speech.listening ? 'Stop listening' : 'Dictate note'}
                </button>
              </div>
              {selectedPhoto && (
                <div className="mt-2 flex items-center justify-between gap-2 rounded-lg bg-[var(--card)] px-3 py-2 text-xs text-[var(--text-2)]">
                  <span className="min-w-0 truncate"><ImagePlus size={14} className="mr-1.5 inline" />{selectedPhoto.name}</span>
                  <button type="button" onClick={() => setSelectedPhoto(null)} className="shrink-0 font-bold text-[var(--red)]">Remove</button>
                </div>
              )}
              <textarea
                value={speech.text}
                onChange={(event) => speech.setText(event.target.value)}
                rows={3}
                placeholder="Describe what the photo proves, or add a note without a photo…"
                className="mt-2 w-full resize-y rounded-xl border-2 border-[var(--border)] bg-[var(--card)] p-3 text-sm text-[var(--text)] outline-none transition focus:border-[var(--accent)]"
              />
              {speech.interim && <p aria-live="polite" className="mt-1 text-xs italic text-[var(--text-3)]">{speech.interim}</p>}
              {speech.error && <p className="mt-1 text-xs text-[var(--red)]">{speech.error}</p>}
              <button
                type="button"
                onClick={() => void addEvidence()}
                disabled={uploading || (!selectedPhoto && !speech.text.trim() && !speech.interim.trim())}
                className="app-btn-primary mt-3 w-full !min-h-11 disabled:cursor-not-allowed disabled:opacity-45"
              >
                {uploading ? <Loader2 size={17} className="animate-spin" /> : <ImagePlus size={17} />}
                {uploading ? 'Adding evidence…' : 'Add evidence'}
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={choosePhoto}
                hidden
              />
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
