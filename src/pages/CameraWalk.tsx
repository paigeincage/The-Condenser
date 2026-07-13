import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Camera,
  CameraIcon,
  Check,
  CheckCircle2,
  Clock3,
  Glasses,
  ImagePlus,
  Loader2,
  Mail,
  Mic,
  MicOff,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldCheck,
  Sparkles,
  Square,
  Trash2,
  Users,
  Wifi,
  X,
  Zap,
} from 'lucide-react';
import { getProject } from '../api/projects';
import {
  abandonWalk,
  classifyWalkText,
  completeWalk,
  createWalk,
  listProjectWalks,
  uploadWalkCapture,
} from '../api/walks';
import type { WalkSession, WalkSource } from '../api/walks';
import type { Project, PunchItem } from '../types';
import { CaptureReviewCard } from '../components/walk/CaptureReviewCard';
import type { LocalWalkCapture } from '../components/walk/CaptureReviewCard';
import { SendModal } from '../components/send/SendModal';
import { useWalkCamera } from '../hooks/useWalkCamera';
import { useWalkSpeech } from '../hooks/useWalkSpeech';
import { useUI } from '../stores/ui';

type WalkPhase = 'loading' | 'preflight' | 'live' | 'review' | 'summary';

interface CameraWalkProps {
  projectId?: string;
}

const META_SAMPLES = [
  'Drywall ding left of the primary bath vanity at chest height.',
  'Scratch on the lower-left kitchen cabinet door.',
  'Caulk gap on the primary bedroom window trim.',
  'Paint touch-up needed in the upstairs hallway near the light switch.',
  'Tile chip on the primary shower floor near the drain.',
];

const CAMERA_PANEL =
  'relative min-h-[360px] overflow-hidden rounded-2xl border-2 border-white/15 bg-[#0b0c0e] sm:min-h-[500px]';

function formatElapsed(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60).toString().padStart(2, '0');
  const seconds = Math.floor(totalSeconds % 60).toString().padStart(2, '0');
  return `${minutes}:${seconds}`;
}

function normalizeConfidence(value: number | undefined): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  const normalized = value > 1 ? value / 100 : value;
  return Math.min(1, Math.max(0, normalized));
}

function makeMetaPhoto(index: number): Promise<Blob> {
  const palettes = [
    ['#7a7168', '#2f2925', '#d6cfc6'],
    ['#8e8479', '#3f3730', '#a6c2cd'],
    ['#7c7371', '#332d2b', '#e3dbcf'],
  ];
  const palette = palettes[index % palettes.length] ?? ['#7a7168', '#2f2925', '#d6cfc6'];
  const [wall = '#7a7168', floor = '#2f2925', trim = '#d6cfc6'] = palette;
  const canvas = document.createElement('canvas');
  canvas.width = 1200;
  canvas.height = 800;
  const context = canvas.getContext('2d');
  if (!context) return Promise.reject(new Error('Could not create simulated photo'));

  const wallGradient = context.createLinearGradient(0, 0, 0, 540);
  wallGradient.addColorStop(0, wall);
  wallGradient.addColorStop(1, '#3c3936');
  context.fillStyle = wallGradient;
  context.fillRect(0, 0, 1200, 540);
  const floorGradient = context.createLinearGradient(0, 540, 0, 800);
  floorGradient.addColorStop(0, floor);
  floorGradient.addColorStop(1, '#161514');
  context.fillStyle = floorGradient;
  context.fillRect(0, 540, 1200, 260);

  context.fillStyle = '#2b3135';
  context.fillRect(120, 120, 290, 370);
  context.strokeStyle = trim;
  context.lineWidth = 14;
  context.strokeRect(120, 120, 290, 370);
  context.strokeStyle = '#627983';
  context.lineWidth = 7;
  context.beginPath();
  context.moveTo(265, 127);
  context.lineTo(265, 483);
  context.moveTo(127, 305);
  context.lineTo(403, 305);
  context.stroke();
  context.fillStyle = '#403933';
  context.fillRect(520, 285, 560, 300);
  context.fillStyle = trim;
  context.fillRect(500, 265, 600, 38);

  context.strokeStyle = 'rgba(20,19,18,.45)';
  context.lineWidth = 4;
  context.beginPath();
  [[0, 610, 1200, 610], [0, 700, 1200, 700], [180, 800, 470, 540],
    [440, 800, 570, 540], [780, 800, 660, 540], [1050, 800, 790, 540]].forEach((line) => {
    context.moveTo(line[0] ?? 0, line[1] ?? 0);
    context.lineTo(line[2] ?? 0, line[3] ?? 0);
  });
  context.stroke();

  const targetX = 350 + (index % 3) * 240;
  const targetY = 330 + (index % 2) * 90;
  context.strokeStyle = '#ff5f70';
  context.lineWidth = 8;
  context.beginPath();
  context.arc(targetX, targetY, 34, 0, Math.PI * 2);
  context.stroke();
  context.lineWidth = 4;
  context.beginPath();
  context.moveTo(targetX - 48, targetY);
  context.lineTo(targetX + 48, targetY);
  context.moveTo(targetX, targetY - 48);
  context.lineTo(targetX, targetY + 48);
  context.stroke();

  context.fillStyle = 'rgba(9,10,11,.82)';
  context.beginPath();
  context.roundRect(34, 32, 268, 54, 27);
  context.fill();
  context.fillStyle = '#fff';
  context.font = '700 24px Arial, sans-serif';
  context.fillText('META SIMULATION', 62, 68);

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => blob ? resolve(blob) : reject(new Error('Could not encode simulated photo')),
      'image/png',
    );
  });
}

function normalizePunchItem(item: Partial<PunchItem>, projectId: string): PunchItem {
  const now = new Date().toISOString();
  return {
    id: item.id || crypto.randomUUID(),
    projectId: item.projectId || projectId,
    text: item.text || 'Camera walk item',
    trade: item.trade || 'Uncategorized',
    assignee: item.assignee || '',
    status: item.status || 'pending',
    priority: item.priority || 'normal',
    source: item.source || 'Camera Walk',
    sourceFileId: item.sourceFileId || null,
    location: item.location || '',
    notes: item.notes || '',
    sendDate: item.sendDate || null,
    dueDate: item.dueDate || null,
    createdAt: item.createdAt || now,
    updatedAt: item.updatedAt || now,
    tradeSteps: item.tradeSteps,
  };
}

export function CameraWalk({ projectId: providedProjectId }: CameraWalkProps) {
  const params = useParams<{ id: string }>();
  const projectId = providedProjectId || params.id || '';
  const navigate = useNavigate();
  const addToast = useUI((state) => state.addToast);
  const camera = useWalkCamera();
  const speech = useWalkSpeech();
  const stopCamera = camera.stop;
  const stopSpeech = speech.stop;
  const speechText = speech.text;
  const setSpeechText = speech.setText;
  const fileInputRef = useRef<HTMLInputElement>(null);
  const photoUrlsRef = useRef(new Set<string>());
  const timerRef = useRef<number | null>(null);
  const walkRef = useRef<WalkSession | null>(null);
  const phaseRef = useRef<WalkPhase>('loading');

  const [phase, setPhase] = useState<WalkPhase>('loading');
  const [project, setProject] = useState<Project | null>(null);
  const [recentWalks, setRecentWalks] = useState<WalkSession[]>([]);
  const [source, setSource] = useState<WalkSource>('phone');
  const [dispatchEnabled, setDispatchEnabled] = useState(true);
  const [walk, setWalk] = useState<WalkSession | null>(null);
  const [captures, setCaptures] = useState<LocalWalkCapture[]>([]);
  const [savedItems, setSavedItems] = useState<PunchItem[]>([]);
  const [elapsed, setElapsed] = useState(0);
  const [starting, setStarting] = useState(false);
  const [classifying, setClassifying] = useState(false);
  const [saving, setSaving] = useState(false);
  const [showSend, setShowSend] = useState(false);

  useEffect(() => {
    walkRef.current = walk;
  }, [walk]);

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  const releasePhotoUrl = useCallback((url: string) => {
    URL.revokeObjectURL(url);
    photoUrlsRef.current.delete(url);
  }, []);

  const makePhotoUrl = useCallback((photo: Blob) => {
    const url = URL.createObjectURL(photo);
    photoUrlsRef.current.add(url);
    return url;
  }, []);

  useEffect(() => {
    if (!projectId) {
      setPhase('preflight');
      return;
    }
    let active = true;
    Promise.all([
      getProject(projectId),
      listProjectWalks(projectId).catch(() => ({ walks: [] })),
    ])
      .then(([projectResult, walkResult]) => {
        if (!active) return;
        setProject(projectResult.project);
        setRecentWalks(walkResult.walks);
        setPhase('preflight');
      })
      .catch(() => {
        if (!active) return;
        addToast('Failed to load this project', 'error');
        setPhase('preflight');
      });
    return () => { active = false; };
  }, [addToast, projectId]);

  useEffect(() => {
    if (phase === 'live') {
      timerRef.current = window.setInterval(() => setElapsed((value) => value + 1), 1000);
    } else if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    return () => {
      if (timerRef.current !== null) window.clearInterval(timerRef.current);
    };
  }, [phase]);

  useEffect(() => {
    const photoUrls = photoUrlsRef.current;
    return () => {
      stopCamera();
      stopSpeech(true);
      const currentWalk = walkRef.current;
      if (currentWalk?.status === 'active' && phaseRef.current !== 'summary') {
        void abandonWalk(currentWalk.id).catch(() => {
          // Best-effort cleanup; saved captures remain durable if navigation interrupts this request.
        });
      }
      photoUrls.forEach((url) => URL.revokeObjectURL(url));
      photoUrls.clear();
    };
  }, [stopCamera, stopSpeech]);

  useEffect(() => {
    if (source === 'meta_simulation' && phase === 'live' && !speechText) {
      setSpeechText(META_SAMPLES[captures.length % META_SAMPLES.length] || META_SAMPLES[0] || '');
    }
  }, [captures.length, phase, setSpeechText, source, speechText]);

  const projectLabel = project?.address || 'Project camera walk';
  const metaMode = source === 'meta_simulation';
  const tradeCount = useMemo(
    () => new Set(captures.map((capture) => capture.trade).filter(Boolean)).size,
    [captures],
  );

  const startWalk = async () => {
    if (!projectId) {
      addToast('A project is required to start a camera walk', 'error');
      return;
    }
    setStarting(true);
    try {
      const result = await createWalk({ projectId, source, dispatchEnabled });
      setWalk(result.walk);
      setCaptures([]);
      setSavedItems([]);
      setElapsed(0);
      speech.clear();
      setPhase('live');
      if (source === 'phone') {
        window.requestAnimationFrame(() => void camera.start('environment'));
      }
    } catch (error) {
      addToast(error instanceof Error ? error.message : 'Could not start walk', 'error');
    } finally {
      setStarting(false);
    }
  };

  const addCapture = async (photo: Blob, description: string) => {
    const cleaned = description.trim().replace(/\s+/g, ' ').slice(0, 500);
    if (!cleaned || !photo.size) {
      addToast('Every capture needs both a photo and an issue description', 'error');
      return;
    }
    speech.stop();
    setClassifying(true);
    try {
      let extracted;
      let classified = false;
      try {
        const result = await classifyWalkText(cleaned);
        extracted = result.items[0];
        classified = Boolean(extracted);
      } catch (classificationError) {
        addToast('Claude classification is unavailable. The item is held for review.', 'info');
        console.warn('Walk classification failed', classificationError);
      }
      const capture: LocalWalkCapture = {
        id: crypto.randomUUID(),
        photo,
        photoUrl: makePhotoUrl(photo),
        text: extracted?.text?.trim() || cleaned,
        trade: extracted?.trade?.trim() || 'Uncategorized',
        priority: extracted?.priority || 'normal',
        location: extracted?.location?.trim() || '',
        confidence: normalizeConfidence(extracted?.confidence),
        captureSource: source,
        saved: false,
      };
      setCaptures((current) => [...current, capture]);
      speech.clear();
      addToast(
        classified
          ? 'Photo and issue captured. Claude sorting is ready to review.'
          : 'Photo and issue captured for manual review.',
        'success',
      );
    } finally {
      setClassifying(false);
    }
  };

  const captureNow = async () => {
    const description = `${speech.text} ${speech.interim}`.trim();
    if (!description) {
      addToast('Speak or type the issue before capturing a photo', 'error');
      return;
    }
    if (metaMode) {
      const photo = await makeMetaPhoto(captures.length);
      await addCapture(photo, description);
      return;
    }
    const photo = await camera.capture();
    if (!photo) {
      fileInputRef.current?.click();
      return;
    }
    await addCapture(photo, description);
  };

  const selectFallbackPhoto = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      addToast('Choose an image file', 'error');
      return;
    }
    const supportedTypes = new Set([
      'image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'image/avif',
    ]);
    if (!supportedTypes.has(file.type)) {
      addToast('Choose a JPEG, PNG, WebP, HEIC/HEIF, or AVIF photo', 'error');
      return;
    }
    if (file.size > 12 * 1024 * 1024) {
      addToast('Choose a photo smaller than 12 MB', 'error');
      return;
    }
    const description = `${speech.text} ${speech.interim}`.trim();
    if (!description) {
      addToast('Photo selected. Add an issue description before capturing.', 'info');
      return;
    }
    await addCapture(file, description);
  };

  const removeCapture = (id: string) => {
    setCaptures((current) => {
      const capture = current.find((item) => item.id === id);
      if (capture) releasePhotoUrl(capture.photoUrl);
      return current.filter((item) => item.id !== id);
    });
  };

  const updateCapture = (id: string, next: LocalWalkCapture) => {
    setCaptures((current) => current.map((item) => item.id === id ? next : item));
  };

  const openReview = () => {
    if (!captures.length) {
      addToast('Capture at least one issue before finishing', 'error');
      return;
    }
    camera.stop();
    speech.stop(true);
    setPhase('review');
  };

  const saveReviewedCaptures = async () => {
    if (!walk) return;
    const invalid = captures.find((capture) => !capture.text.trim() || !capture.photo.size);
    if (invalid) {
      addToast('Every reviewed item needs both issue text and a photo', 'error');
      return;
    }
    const unsaved = captures.filter((capture) => !capture.saved);
    setSaving(true);
    let failed = 0;
    const newlySaved: PunchItem[] = [];
    for (const capture of unsaved) {
      try {
        const extension = capture.photo.type === 'image/png'
          ? 'png'
          : 'jpg';
        const result = await uploadWalkCapture(walk.id, {
          photo: capture.photo,
          fileName: `walk-${capture.id}.${extension}`,
          clientCaptureId: capture.id,
          text: capture.text.trim(),
          trade: capture.trade || 'Uncategorized',
          priority: capture.priority,
          location: capture.location.trim(),
          confidence: capture.confidence,
          captureSource: capture.captureSource,
        });
        newlySaved.push(normalizePunchItem(result.item, projectId));
        setCaptures((current) => current.map((item) => item.id === capture.id
          ? { ...item, saved: true, saveError: undefined }
          : item));
      } catch (error) {
        failed += 1;
        const message = error instanceof Error ? error.message : 'Upload failed';
        setCaptures((current) => current.map((item) => item.id === capture.id
          ? { ...item, saveError: message }
          : item));
      }
    }
    setSavedItems((current) => [...current, ...newlySaved]);
    if (failed) {
      addToast(`${failed} capture${failed === 1 ? '' : 's'} could not be saved. Review and retry.`, 'error');
      setSaving(false);
      return;
    }
    try {
      const result = await completeWalk(walk.id);
      setWalk(result.walk);
      setPhase('summary');
      addToast(`${captures.length} camera walk item${captures.length === 1 ? '' : 's'} saved`, 'success');
    } catch (error) {
      addToast(error instanceof Error ? error.message : 'Items saved, but walk completion failed', 'error');
    } finally {
      setSaving(false);
    }
  };

  const resetForNewWalk = () => {
    captures.forEach((capture) => releasePhotoUrl(capture.photoUrl));
    setCaptures([]);
    setSavedItems([]);
    setWalk(null);
    setElapsed(0);
    speech.clear();
    setPhase('preflight');
  };

  if (phase === 'loading') {
    return <div className="py-24 text-center text-sm text-[var(--text-3)]">Loading camera walk…</div>;
  }

  if (phase === 'preflight') {
    return (
      <div className="mx-auto max-w-3xl px-4 py-5 sm:px-6 sm:py-9">
        <button
          type="button"
          onClick={() => navigate(projectId ? `/project/${projectId}` : '/')}
          className="mb-5 inline-flex min-h-11 items-center gap-2 text-sm font-bold text-[var(--text-2)] hover:text-[var(--accent)]"
        >
          <ArrowLeft size={18} /> Back to project
        </button>

        <header className="mb-6">
          <div className="font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--accent)]">
            Camera + voice + Claude
          </div>
          <h1 className="font-display mt-2 text-3xl font-black uppercase tracking-tight text-[var(--text)] sm:text-5xl">
            Start a camera walk
          </h1>
          <p className="mt-2 text-sm text-[var(--text-2)]">{projectLabel}</p>
          {recentWalks.length > 0 && (
            <p className="mt-2 inline-flex items-center gap-1 text-xs font-bold text-[var(--green)]">
              <CheckCircle2 size={14} /> {recentWalks.length} previous walk{recentWalks.length === 1 ? '' : 's'} synced
            </p>
          )}
        </header>

        <section className="app-card !p-4 sm:!p-6" aria-labelledby="source-heading">
          <h2 id="source-heading" className="font-display text-lg font-extrabold uppercase text-[var(--text)]">
            Choose capture source
          </h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Capture source">
            <button
              type="button"
              role="radio"
              aria-checked={source === 'phone'}
              onClick={() => setSource('phone')}
              className={`min-h-40 rounded-2xl border-2 p-4 text-left transition ${source === 'phone' ? 'border-[var(--accent)] bg-[var(--accent-tint)]' : 'border-[var(--border)] bg-[var(--card-2)] hover:border-[var(--border-2)]'}`}
            >
              <span className="flex items-start justify-between gap-3">
                <span className="grid h-12 w-12 place-items-center rounded-xl bg-[var(--accent)] text-white"><Camera size={24} /></span>
                <span className="rounded-full bg-[var(--green)] px-2 py-1 font-mono text-[9px] font-bold uppercase text-white">Use now</span>
              </span>
              <strong className="font-display mt-4 block text-lg uppercase text-[var(--text)]">This phone</strong>
              <span className="mt-1 block text-xs leading-relaxed text-[var(--text-2)]">Real rear/front camera photos with browser speech or typed descriptions.</span>
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={source === 'meta_simulation'}
              onClick={() => setSource('meta_simulation')}
              className={`min-h-40 rounded-2xl border-2 p-4 text-left transition ${source === 'meta_simulation' ? 'border-[var(--amber)] bg-[color-mix(in_srgb,var(--amber)_10%,transparent)]' : 'border-[var(--border)] bg-[var(--card-2)] hover:border-[var(--border-2)]'}`}
            >
              <span className="flex items-start justify-between gap-3">
                <span className="grid h-12 w-12 place-items-center rounded-xl bg-[#17191d] text-white"><Glasses size={26} /></span>
                <span className="rounded-full bg-[var(--amber)] px-2 py-1 font-mono text-[9px] font-bold uppercase text-white">Simulation only</span>
              </span>
              <strong className="font-display mt-4 block text-lg uppercase text-[var(--text)]">Meta glasses</strong>
              <span className="mt-1 block text-xs leading-relaxed text-[var(--text-2)]">Scripted POV prototype. No Meta hardware connection or device camera access.</span>
            </button>
          </div>

          <div className="mt-5 space-y-3">
            <div className="flex items-start gap-3 rounded-xl border border-[var(--border)] bg-[var(--card-2)] p-3">
              <Mic className="mt-0.5 shrink-0 text-[var(--accent)]" size={19} />
              <div><strong className="text-sm text-[var(--text)]">Issue description</strong><p className="mt-1 text-xs text-[var(--text-3)]">{speech.supported ? 'Browser speech recognition plus an editable typed fallback.' : 'Type or use the microphone built into your phone keyboard.'}</p></div>
            </div>
            <div className="flex items-start gap-3 rounded-xl border border-[var(--border)] bg-[var(--card-2)] p-3">
              <Sparkles className="mt-0.5 shrink-0 text-[var(--accent)]" size={19} />
              <div><strong className="text-sm text-[var(--text)]">Real Claude classification</strong><p className="mt-1 text-xs text-[var(--text-3)]">Each description is sent to the existing extraction endpoint for trade, priority, and location.</p></div>
            </div>
          </div>

          <div className="mt-5 flex items-start justify-between gap-4 rounded-2xl border-2 border-[var(--accent-tint-2)] bg-[var(--accent-tint)] p-4">
            <div>
              <strong className="text-sm text-[var(--text)]">Prepare dispatch during walk</strong>
              <p className="mt-1 text-xs leading-relaxed text-[var(--text-2)]">Carry this preference into the session. You still review every item before saving or composing messages.</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={dispatchEnabled}
              aria-label="Prepare dispatch during walk"
              onClick={() => setDispatchEnabled((value) => !value)}
              className={`relative h-8 w-14 shrink-0 rounded-full border-2 transition ${dispatchEnabled ? 'border-[var(--accent)] bg-[var(--accent)]' : 'border-[var(--border-2)] bg-[var(--card-3)]'}`}
            >
              <span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition ${dispatchEnabled ? 'left-7' : 'left-1'}`} />
            </button>
          </div>

          <div className="mt-5 flex items-start gap-2 text-xs leading-relaxed text-[var(--text-3)]">
            <ShieldCheck size={17} className="mt-0.5 shrink-0 text-[var(--green)]" />
            <p>{metaMode ? 'Meta hardware and its point-of-view photo are simulated and clearly labeled. Claude classification and final saving are real.' : 'Camera access is requested only after Start. Photos remain local until you approve them on the review screen.'}</p>
          </div>

          <button type="button" onClick={startWalk} disabled={starting || !projectId} className="app-btn-primary mt-6 w-full !min-h-14">
            {starting ? <Loader2 size={20} className="animate-spin" /> : metaMode ? <Glasses size={20} /> : <Camera size={20} />}
            {starting ? 'Starting…' : metaMode ? 'Start Meta simulation' : 'Start phone camera walk'}
          </button>
        </section>
      </div>
    );
  }

  if (phase === 'live') {
    const displayedText = `${speech.text}${speech.interim ? ` ${speech.interim}` : ''}`;
    return (
      <div className="mx-auto max-w-7xl px-3 py-3 sm:px-6 sm:py-6">
        <header className="mb-3 flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <button type="button" onClick={openReview} aria-label="Finish camera walk" className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border-2 border-[var(--border)] text-[var(--text)]"><X size={20} /></button>
            <div className="min-w-0"><div className="font-mono text-[9px] font-bold uppercase tracking-wider text-[var(--accent)]">{metaMode ? 'Meta simulation · no hardware' : 'Phone camera walk'}</div><h1 className="font-display truncate text-lg font-extrabold uppercase text-[var(--text)]">{projectLabel}</h1></div>
          </div>
          <div className="flex shrink-0 items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--card)] px-3 py-2 font-mono text-xs font-bold text-[var(--text)]"><Clock3 size={14} /><span aria-label="Elapsed time">{formatElapsed(elapsed)}</span></div>
        </header>

        {metaMode && (
          <div role="status" className="mb-3 flex items-center gap-2 rounded-xl border-2 border-[var(--amber)] bg-[color-mix(in_srgb,var(--amber)_10%,var(--card))] px-4 py-3 text-xs font-bold text-[var(--text)]">
            <AlertCircle size={18} className="shrink-0 text-[var(--amber)]" /> Meta glasses, POV imagery, and narration are simulated. Claude classification and saving remain real.
          </div>
        )}

        <div className="grid gap-3 lg:grid-cols-[minmax(0,1.5fr)_minmax(330px,.7fr)]">
          <section className={CAMERA_PANEL} aria-label={metaMode ? 'Simulated Meta point of view' : 'Live phone camera'}>
            {metaMode ? (
              <div className="absolute inset-0 bg-[radial-gradient(circle_at_40%_35%,#7b7066_0,#423c37_38%,#17191c_100%)]">
                <div className="absolute inset-x-[8%] top-[16%] h-[52%] border-[12px] border-[#d2c8bb] bg-[linear-gradient(180deg,#879da7,#394951)] shadow-2xl" />
                <div className="absolute inset-x-0 bottom-0 h-[34%] bg-[linear-gradient(180deg,#433c35,#171512)]" />
                <div className="absolute left-1/2 top-1/2 h-20 w-20 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[#ff6573]"><span className="absolute left-1/2 top-1/2 h-px w-24 -translate-x-1/2 bg-[#ff6573]" /><span className="absolute left-1/2 top-1/2 h-24 w-px -translate-y-1/2 bg-[#ff6573]" /></div>
              </div>
            ) : (
              <video ref={camera.videoRef} autoPlay muted playsInline className={`absolute inset-0 h-full w-full object-cover ${camera.facingMode === 'user' ? '-scale-x-100' : ''}`} />
            )}

            <div className="absolute left-3 top-3 flex items-center gap-2 rounded-full bg-black/70 px-3 py-2 font-mono text-[9px] font-bold uppercase tracking-wider text-white backdrop-blur">
              {metaMode ? <Glasses size={14} /> : camera.status === 'live' ? <Wifi size={14} /> : <CameraIcon size={14} />}
              {metaMode ? 'Simulation' : camera.status === 'live' ? `${camera.facingMode === 'environment' ? 'Rear' : 'Front'} camera live` : 'Phone mode'}
            </div>

            {!metaMode && camera.status !== 'live' && (
              <div className="absolute inset-0 grid place-items-center bg-black/80 p-5 text-center text-white backdrop-blur-sm">
                <div className="max-w-sm">
                  <Camera size={40} className="mx-auto mb-3" />
                  <h2 className="font-display text-2xl font-extrabold uppercase">{camera.status === 'starting' ? 'Starting camera…' : 'Use your phone camera'}</h2>
                  <p className="mt-2 text-xs leading-relaxed text-white/65">{camera.error || 'Start the live preview, or use the device camera/file picker for one photo.'}</p>
                  <div className="mt-4 grid gap-2 sm:grid-cols-2">
                    <button type="button" onClick={() => void camera.start(camera.facingMode)} disabled={camera.status === 'starting'} className="app-btn-primary !min-h-11"><RefreshCw size={16} /> Try camera</button>
                    <button type="button" onClick={() => fileInputRef.current?.click()} className="app-btn-ghost !min-h-11 !border-white/20 !bg-white/10 !text-white"><ImagePlus size={16} /> Take / choose</button>
                  </div>
                </div>
              </div>
            )}

            {displayedText && (
              <div aria-live="polite" className="absolute inset-x-4 bottom-4 rounded-xl border-l-4 border-[#ff6573] bg-black/75 p-3 text-sm leading-relaxed text-white backdrop-blur sm:inset-x-10">
                <span className="mb-1 block font-mono text-[9px] font-bold uppercase tracking-wider text-[#ff8d98]">{metaMode ? 'Simulated narration' : speech.listening ? 'Live transcript' : 'Issue description'}</span>
                {displayedText}
              </div>
            )}

            {!metaMode && camera.status === 'live' && (
              <button type="button" onClick={() => void camera.flip()} aria-label="Switch front and rear camera" className="absolute right-3 top-3 grid h-11 w-11 place-items-center rounded-full bg-black/70 text-white backdrop-blur"><RotateCcw size={19} /></button>
            )}
          </section>

          <aside className="app-card !p-4" aria-label="Capture controls and feed">
            <div className="flex items-center justify-between gap-3 border-b border-[var(--border)] pb-3">
              <div><div className="font-mono text-[9px] font-bold uppercase tracking-wider text-[var(--text-3)]">Walk progress</div><div className="mt-1 flex gap-4 text-sm font-bold text-[var(--text)]"><span>{captures.length} items</span><span>{tradeCount} trades</span></div></div>
              <Sparkles size={22} className="text-[var(--accent)]" />
            </div>

            <div className="mt-4">
              <label htmlFor="walk-description" className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-3)]">{metaMode ? 'Simulation narration' : 'Describe the issue'}</label>
              <div className="mt-1 flex gap-2">
                <textarea
                  id="walk-description"
                  value={speech.text}
                  onChange={(event) => speech.setText(event.target.value)}
                  placeholder="Example: Drywall ding left of the bath vanity…"
                  rows={4}
                  className="min-h-28 min-w-0 flex-1 resize-y rounded-xl border-2 border-[var(--border)] bg-[var(--card-2)] p-3 text-sm text-[var(--text)] outline-none focus:border-[var(--accent)]"
                />
                {!metaMode && (
                  <button
                    type="button"
                    onClick={() => speech.listening ? speech.stop() : speech.start()}
                    disabled={!speech.supported || classifying}
                    aria-pressed={speech.listening}
                    aria-label={speech.listening ? 'Stop speech recognition' : 'Start speech recognition'}
                    className={`grid h-14 w-14 shrink-0 place-items-center rounded-xl border-2 transition ${speech.listening ? 'border-[var(--red)] bg-[var(--red)] text-white animate-pulse' : 'border-[var(--accent)] bg-[var(--accent)] text-white'} disabled:cursor-not-allowed disabled:opacity-45`}
                  >
                    {speech.listening ? <Square size={20} fill="currentColor" /> : speech.supported ? <Mic size={22} /> : <MicOff size={22} />}
                  </button>
                )}
              </div>
              <p className={`mt-2 text-xs ${speech.error ? 'text-[var(--red)]' : 'text-[var(--text-3)]'}`}>{metaMode ? 'Editable demo text. The generated POV photo is always marked simulated.' : speech.error || (speech.supported ? 'Tap the mic or type. Both remain editable before capture.' : 'Live recognition is unavailable. Type or use keyboard dictation.')}</p>
            </div>

            <button type="button" onClick={() => void captureNow()} disabled={classifying} className="app-btn-primary mt-4 w-full !min-h-14">
              {classifying ? <Loader2 size={20} className="animate-spin" /> : metaMode ? <Glasses size={20} /> : <Camera size={20} />}
              {classifying ? 'Claude is classifying…' : metaMode ? 'Run simulated capture' : camera.status === 'live' ? 'Capture photo + issue' : 'Take / choose photo + issue'}
            </button>
            {!metaMode && camera.status === 'live' && (
              <button type="button" onClick={() => fileInputRef.current?.click()} disabled={classifying} className="app-btn-ghost mt-2 w-full !min-h-11"><ImagePlus size={17} /> Use a different photo</button>
            )}

            <div className="mt-5 max-h-[300px] space-y-2 overflow-y-auto" aria-live="polite">
              {!captures.length ? (
                <div className="rounded-xl border border-dashed border-[var(--border-2)] p-5 text-center"><Camera size={24} className="mx-auto text-[var(--text-3)]" /><p className="mt-2 text-xs leading-relaxed text-[var(--text-3)]">Each capture must include a photo and issue text. Claude will classify it before local review.</p></div>
              ) : captures.map((capture, index) => (
                <div key={capture.id} className="grid grid-cols-[58px_1fr_auto] gap-3 rounded-xl border border-[var(--border)] bg-[var(--card-2)] p-2">
                  <img src={capture.photoUrl} alt="" className="h-14 w-14 rounded-lg object-cover" />
                  <div className="min-w-0"><div className="truncate text-xs font-bold text-[var(--text)]">{capture.text}</div><div className="mt-1 font-mono text-[9px] uppercase text-[var(--text-3)]">{capture.trade} · {capture.location || 'No location'}</div></div>
                  <button type="button" onClick={() => removeCapture(capture.id)} aria-label={`Remove capture ${index + 1}`} className="grid h-10 w-10 place-items-center text-[var(--text-3)] hover:text-[var(--red)]"><Trash2 size={16} /></button>
                </div>
              ))}
            </div>

            <button type="button" onClick={openReview} disabled={!captures.length || classifying} className="mt-5 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border-2 border-[var(--red)] bg-[var(--red)] px-4 font-display text-sm font-extrabold uppercase text-white disabled:cursor-not-allowed disabled:opacity-45"><Check size={18} /> Finish & review</button>
          </aside>
        </div>

        <input ref={fileInputRef} type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif,image/avif" capture="environment" onChange={(event) => void selectFallbackPhoto(event)} hidden />
      </div>
    );
  }

  if (phase === 'review') {
    const unsavedCount = captures.filter((capture) => !capture.saved).length;
    return (
      <div className="mx-auto max-w-4xl px-4 py-5 sm:px-6 sm:py-9">
        <header className="mb-6 flex items-start justify-between gap-4">
          <div><div className="font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--accent)]">Local review · nothing sends automatically</div><h1 className="font-display mt-2 text-3xl font-black uppercase text-[var(--text)] sm:text-5xl">Review walk</h1><p className="mt-2 text-sm text-[var(--text-2)]">Edit or remove items before their photo and final text are saved.</p></div>
          <div className="shrink-0 rounded-xl border border-[var(--border)] bg-[var(--card)] px-3 py-2 text-center"><strong className="font-mono text-lg text-[var(--text)]">{captures.length}</strong><span className="block text-[9px] font-bold uppercase text-[var(--text-3)]">captures</span></div>
        </header>

        <div className="space-y-3">
          {captures.map((capture, index) => (
            <CaptureReviewCard
              key={capture.id}
              capture={capture}
              index={index}
              saving={saving && !capture.saved}
              onChange={(next) => updateCapture(capture.id, next)}
              onRemove={() => removeCapture(capture.id)}
            />
          ))}
        </div>

        <div className="sticky bottom-0 -mx-4 mt-6 grid gap-2 border-t-2 border-[var(--border)] bg-[var(--card)]/95 p-4 backdrop-blur sm:mx-0 sm:grid-cols-[1fr_1.6fr] sm:rounded-2xl sm:border-2">
          <button type="button" onClick={() => setPhase('live')} disabled={saving || captures.some((capture) => capture.saved)} className="app-btn-ghost !min-h-12"><Camera size={18} /> Keep walking</button>
          <button type="button" onClick={() => void saveReviewedCaptures()} disabled={saving || !captures.length} className="app-btn-primary !min-h-12">
            {saving ? <Loader2 size={19} className="animate-spin" /> : <Check size={19} />}
            {saving
              ? 'Saving reviewed captures…'
              : unsavedCount
                ? `Save ${unsavedCount} item${unsavedCount === 1 ? '' : 's'} & complete`
                : 'Retry walk completion'}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6 sm:py-10">
      <section className="relative overflow-hidden rounded-3xl bg-[var(--accent-deep)] p-6 text-white shadow-2xl sm:p-9">
        <div className="absolute -right-16 -top-16 h-52 w-52 rounded-full bg-white/5" />
        <div className="relative">
          <div className="grid h-14 w-14 place-items-center rounded-2xl bg-white/10"><CheckCircle2 size={30} /></div>
          <p className="mt-5 text-sm text-white/65">Saved to {projectLabel}</p>
          <h1 className="font-display mt-1 text-4xl font-black uppercase tracking-tight sm:text-6xl">Walk complete</h1>
          <div className="mt-7 grid grid-cols-2 gap-y-5 border-t border-white/15 pt-5 sm:grid-cols-4">
            <div className="border-r border-white/15 text-center"><strong className="font-mono text-2xl">{captures.length}</strong><span className="mt-1 block text-[9px] font-bold uppercase tracking-wider text-white/55">Captured</span></div>
            <div className="sm:border-r border-white/15 text-center"><strong className="font-mono text-2xl">{tradeCount}</strong><span className="mt-1 block text-[9px] font-bold uppercase tracking-wider text-white/55">Trades</span></div>
            <div className="border-r border-white/15 text-center"><strong className="font-mono text-2xl">{savedItems.length}</strong><span className="mt-1 block text-[9px] font-bold uppercase tracking-wider text-white/55">Items saved</span></div>
            <div className="text-center"><strong className="font-mono text-2xl">{formatElapsed(elapsed)}</strong><span className="mt-1 block text-[9px] font-bold uppercase tracking-wider text-white/55">Elapsed</span></div>
          </div>
        </div>
      </section>

      <section className="app-card mt-5 !p-5">
        <div className="flex items-start gap-3">
          <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[var(--accent-tint)] text-[var(--accent)]"><Send size={21} /></div>
          <div><h2 className="font-display text-lg font-extrabold uppercase text-[var(--text)]">Items are ready to send</h2><p className="mt-1 text-xs leading-relaxed text-[var(--text-3)]">Open the existing Condenser composer to review recipients and choose email or text. Nothing was sent automatically.</p></div>
        </div>
        <button type="button" onClick={() => setShowSend(true)} disabled={!savedItems.length} className="app-btn-primary mt-4 w-full !min-h-12"><Mail size={18} /> Compose email / text</button>
      </section>

      <div className="mt-4 grid gap-2 sm:grid-cols-2">
        <button type="button" onClick={resetForNewWalk} className="app-btn-ghost !min-h-12"><Zap size={18} /> New walk</button>
        <button type="button" onClick={() => navigate(`/project/${projectId}`)} className="app-btn-primary !min-h-12"><Users size={18} /> View project</button>
      </div>

      {showSend && project && (
        <SendModal
          items={savedItems}
          projectAddress={project.address}
          onClose={() => setShowSend(false)}
        />
      )}
    </div>
  );
}
