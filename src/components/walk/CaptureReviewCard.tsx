import { Camera, CheckCircle2, Loader2, Trash2 } from 'lucide-react';
import type { WalkSource } from '../../api/walks';

const WALK_TRADES = [
  'Painting & Touch-Up',
  'Trim / Baseboard / Caulk',
  'Stairs / Flooring',
  'Plumbing',
  'HVAC',
  'Door Hardware',
  'Drywall',
  'Concrete',
  'Framing / Siding',
  'Windows',
  'Garage',
  'Garage Door',
  'General Cleaning',
  'Landscaping / Irrigation',
  'Gutters',
  'Electrical',
  'Roofing',
  'Insulation',
  'Appliances',
  'Cabinets / Countertops',
  'Masonry / Stone',
  'Mirrors / Shower Glass',
  'Stucco / Plastering',
  'Fencing',
  'Pest Control',
  'Uncategorized',
] as const;

export interface LocalWalkCapture {
  id: string;
  photo: Blob;
  photoUrl: string;
  text: string;
  trade: string;
  priority: 'normal' | 'elevated' | 'hot';
  location: string;
  confidence: number | null;
  captureSource: WalkSource;
  saved: boolean;
  saveError?: string;
}

interface CaptureReviewCardProps {
  capture: LocalWalkCapture;
  index: number;
  saving: boolean;
  onChange: (next: LocalWalkCapture) => void;
  onRemove: () => void;
}

const fieldClass =
  'w-full min-h-11 rounded-xl border-2 border-[var(--border)] bg-[var(--card-2)] px-3 py-2 text-sm text-[var(--text)] outline-none transition focus:border-[var(--accent)] disabled:opacity-60';

export function CaptureReviewCard({
  capture,
  index,
  saving,
  onChange,
  onRemove,
}: CaptureReviewCardProps) {
  const locked = saving || capture.saved;
  return (
    <article className="app-card !p-4" aria-label={`Capture ${index + 1}`}>
      <div className="grid gap-4 sm:grid-cols-[150px_1fr]">
        <div className="relative aspect-[4/3] overflow-hidden rounded-xl border-2 border-[var(--border)] bg-black">
          <img
            src={capture.photoUrl}
            alt={`Photo for capture ${index + 1}`}
            className="h-full w-full object-cover"
          />
          <span className="absolute bottom-2 left-2 inline-flex items-center gap-1 rounded-full bg-black/70 px-2 py-1 font-mono text-[9px] font-bold uppercase tracking-wide text-white">
            <Camera size={11} aria-hidden="true" />
            {capture.captureSource === 'phone' ? 'Phone photo' : 'Simulated POV'}
          </span>
        </div>

        <div className="min-w-0 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--text-3)]">
                Item {index + 1} · {capture.confidence === null
                  ? 'Claude sorted · confirm details'
                  : `${Math.round(capture.confidence * 100)}% confidence`}
              </div>
              {capture.saved && (
                <div className="mt-1 inline-flex items-center gap-1 text-xs font-bold text-[var(--green)]">
                  <CheckCircle2 size={14} aria-hidden="true" /> Saved
                </div>
              )}
              {capture.saveError && !capture.saved && (
                <p className="mt-1 text-xs text-[var(--red)]">{capture.saveError}</p>
              )}
            </div>
            <button
              type="button"
              onClick={onRemove}
              disabled={locked}
              aria-label={`Remove capture ${index + 1}`}
              className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border-2 border-[var(--border)] text-[var(--text-3)] transition hover:border-[var(--red)] hover:text-[var(--red)] disabled:cursor-not-allowed disabled:opacity-40"
            >
              {saving && !capture.saved ? <Loader2 size={18} className="animate-spin" /> : <Trash2 size={18} />}
            </button>
          </div>

          <label className="block text-[10px] font-bold uppercase tracking-wider text-[var(--text-3)]">
            Issue
            <textarea
              value={capture.text}
              onChange={(event) => onChange({ ...capture, text: event.target.value.slice(0, 500) })}
              disabled={locked}
              rows={2}
              className={`${fieldClass} mt-1 resize-y normal-case tracking-normal`}
            />
          </label>

          <div className="grid gap-3 sm:grid-cols-3">
            <label className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-3)]">
              Trade
              <select
                value={capture.trade}
                onChange={(event) => onChange({ ...capture, trade: event.target.value })}
                disabled={locked}
                className={`${fieldClass} mt-1`}
              >
                {!WALK_TRADES.includes(capture.trade as (typeof WALK_TRADES)[number]) && (
                  <option value={capture.trade}>{capture.trade}</option>
                )}
                {WALK_TRADES.map((trade) => <option key={trade}>{trade}</option>)}
              </select>
            </label>
            <label className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-3)]">
              Location
              <input
                value={capture.location}
                onChange={(event) => onChange({ ...capture, location: event.target.value.slice(0, 120) })}
                disabled={locked}
                className={`${fieldClass} mt-1`}
              />
            </label>
            <label className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-3)]">
              Priority
              <select
                value={capture.priority}
                onChange={(event) => onChange({
                  ...capture,
                  priority: event.target.value as LocalWalkCapture['priority'],
                })}
                disabled={locked}
                className={`${fieldClass} mt-1`}
              >
                <option value="normal">Normal</option>
                <option value="elevated">Elevated</option>
                <option value="hot">Priority</option>
              </select>
            </label>
          </div>
        </div>
      </div>
    </article>
  );
}
