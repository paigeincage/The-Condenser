import { useEffect, useState } from 'react';
import { Check, Copy, Download, Mail, Layers, MapPin, Image as ImageIcon } from 'lucide-react';
import { apiBlob } from '../../api/client';
import { recordTradeFeedback } from '../../api/files';
import type { ExtractedItem } from '../../types';

function ExtractedPhotoThumb({ url, alt }: { url: string; alt: string }) {
  const [src, setSrc] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;
    apiBlob(url)
      .then((blob) => {
        if (!active) return;
        objectUrl = URL.createObjectURL(blob);
        setSrc(objectUrl);
      })
      .catch(() => {});
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [url]);

  if (!src) {
    return (
      <div className="flex h-14 w-16 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--card-2)] text-[var(--text-3)]">
        <ImageIcon size={14} />
      </div>
    );
  }
  return (
    <img
      src={src}
      alt={alt}
      className="h-14 w-16 rounded-lg border border-[var(--border)] object-cover"
    />
  );
}

const TRADES = [
  'Painting & Touch-Up', 'Trim / Baseboard / Caulk', 'Stairs / Flooring', 'Plumbing',
  'HVAC', 'Door Hardware', 'Drywall', 'Concrete', 'Framing / Siding', 'Windows',
  'Garage', 'Garage Door', 'General Cleaning', 'Landscaping / Irrigation', 'Gutters',
  'Electrical', 'Roofing', 'Insulation', 'Appliances', 'Cabinets / Countertops',
  'Masonry / Stone', 'Mirrors / Shower Glass', 'Stucco / Plastering', 'Fencing',
  'Pest Control', 'Uncategorized',
];

type GroupByMode = 'trade' | 'location' | 'priority';

const PRIORITY_LABELS: Record<ExtractedItem['priority'], string> = {
  hot: 'Hot / Urgent',
  elevated: 'Elevated',
  normal: 'Normal',
};

const PRIORITY_RANK: Record<ExtractedItem['priority'], number> = {
  hot: 0,
  elevated: 1,
  normal: 2,
};

interface ReviewItem extends ExtractedItem {
  selected: boolean;
  fileId: string;
  fileName: string;
}

interface ExtractionReviewProps {
  items: ReviewItem[];
  onItemsChange: (items: ReviewItem[]) => void;
  onCommit: (items: ReviewItem[]) => void;
  loading?: boolean;
}

export function ExtractionReview({ items, onItemsChange, onCommit, loading }: ExtractionReviewProps) {
  const [editingId, setEditingId] = useState<number | null>(null);
  const [groupBy, setGroupBy] = useState<GroupByMode>('trade');
  const [activeGroup, setActiveGroup] = useState('all');
  const [bulkTrade, setBulkTrade] = useState<string>('Trim / Baseboard / Caulk');

  const toggleSelect = (index: number) => {
    onItemsChange(items.map((item, i) => (i === index ? { ...item, selected: !item.selected } : item)));
  };

  const toggleAll = () => {
    const allSelected = items.every((i) => i.selected);
    onItemsChange(items.map((item) => ({ ...item, selected: !allSelected })));
  };

  const updateItem = (index: number, updates: Partial<ReviewItem>) => {
    const previous = items[index];
    if (previous && updates.trade && updates.trade !== previous.trade) {
      void recordTradeFeedback(previous.text, previous.trade, updates.trade).catch(() => {});
    }
    onItemsChange(items.map((item, i) => (i === index ? Object.assign({}, item, updates) : item)));
  };

  const applyBulkTrade = (onlyUncategorized: boolean) => {
    const updated = items.map((item) => {
      const matches = onlyUncategorized
        ? (item.trade || 'Uncategorized') === 'Uncategorized'
        : item.selected;
      if (!matches || item.trade === bulkTrade) return item;
      void recordTradeFeedback(item.text, item.trade || 'Uncategorized', bulkTrade).catch(() => {});
      return { ...item, trade: bulkTrade };
    });
    onItemsChange(updated);
  };

  const selectedCount = items.filter((i) => i.selected).length;
  const uncategorizedCount = items.filter((i) => (i.trade || 'Uncategorized') === 'Uncategorized').length;

  const groupKeyFor = (item: ReviewItem): string => {
    if (groupBy === 'location') return item.location?.trim() || 'Unspecified Area';
    if (groupBy === 'priority') return PRIORITY_LABELS[item.priority] || 'Normal';
    return item.trade || 'Uncategorized';
  };

  const grouped = items.reduce<Record<string, { items: ReviewItem[]; indices: number[] }>>(
    (acc, item, i) => {
      const key = groupKeyFor(item);
      if (!acc[key]) acc[key] = { items: [], indices: [] };
      acc[key].items.push(item);
      acc[key].indices.push(i);
      return acc;
    },
    {},
  );

  const groupEntries = Object.entries(grouped).sort(([a], [b]) => {
    if (groupBy === 'priority') {
      const rankA = PRIORITY_RANK[(a.startsWith('Hot') ? 'hot' : a.startsWith('Elevated') ? 'elevated' : 'normal')];
      const rankB = PRIORITY_RANK[(b.startsWith('Hot') ? 'hot' : b.startsWith('Elevated') ? 'elevated' : 'normal')];
      return rankA - rankB;
    }
    if (a === 'Uncategorized') return 1;
    if (b === 'Uncategorized') return -1;
    return a.localeCompare(b);
  });

  const effectiveActiveGroup =
    activeGroup === 'all' || grouped[activeGroup] ? activeGroup : 'all';
  const visibleGroupEntries =
    effectiveActiveGroup === 'all'
      ? groupEntries
      : groupEntries.filter(([key]) => key === effectiveActiveGroup);

  const copyList = () => {
    const selected = items.filter((i) => i.selected);
    const text = selected
      .map((item, i) => `${i + 1}. [${item.trade}] ${item.text}${item.location ? ` (${item.location})` : ''}`)
      .join('\n');
    navigator.clipboard.writeText(text).then(() => alert('Copied to clipboard!'));
  };

  const downloadList = () => {
    const selected = items.filter((i) => i.selected);
    const text = selected
      .map((item, i) => `${i + 1}. [${item.trade}] ${item.text}${item.location ? ` (${item.location})` : ''}`)
      .join('\n');
    const blob = new Blob([text], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `punch-list-${new Date().toISOString().slice(0, 10)}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const emailList = () => {
    const selected = items.filter((i) => i.selected);
    const text = selected
      .map((item, i) => `${i + 1}. [${item.trade}] ${item.text}${item.location ? ` (${item.location})` : ''}`)
      .join('\n');
    const subject = `Punch List — ${selectedCount} Items`;
    window.location.href = `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}`;
  };

  return (
    <div className="space-y-4 pb-6">
      {items.length === 0 ? (
        <div className="app-card text-center py-10">
          <p className="mb-1 text-base font-semibold text-[var(--text)]">No items extracted</p>
          <p className="text-xs leading-relaxed text-[var(--text-2)]">
            No punch items were found. Upload a different file, or go back and
            add items manually from the project page.
          </p>
        </div>
      ) : (
        <div className="app-card space-y-3 !p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              onClick={toggleAll}
              className="min-h-10 rounded-lg px-2 text-xs font-semibold text-[var(--accent)] hover:bg-[var(--accent-tint)]"
            >
              {items.every((i) => i.selected) ? 'Deselect all' : 'Select all'}
            </button>

            <div className="flex items-center gap-1.5" role="group" aria-label="Group extracted items by">
              <Layers size={13} className="text-[var(--text-3)]" />
              {(['trade', 'location', 'priority'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => {
                    setGroupBy(mode);
                    setActiveGroup('all');
                  }}
                  aria-pressed={groupBy === mode}
                  className={`min-h-8 rounded-lg border px-2.5 text-[11px] font-semibold capitalize ${
                    groupBy === mode
                      ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                      : 'border-[var(--border)] bg-[var(--card-2)] text-[var(--text-2)]'
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>

            <span className="font-mono text-xs tabular-nums text-[var(--text-2)]">
              {selectedCount}/{items.length} selected
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2 border-t border-[var(--border)] pt-2.5">
            <select
              aria-label="Bulk assign trade"
              value={bulkTrade}
              onChange={(e) => setBulkTrade(e.target.value)}
              className="min-h-9 flex-1 min-w-[160px] rounded-lg border border-[var(--border)] bg-[var(--bg)] px-2.5 text-xs text-[var(--text)] outline-none focus:border-[var(--accent)]"
            >
              {TRADES.filter((t) => t !== 'Uncategorized').map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => applyBulkTrade(false)}
              disabled={selectedCount === 0}
              className="app-btn-ghost !min-h-9 px-3 text-xs disabled:opacity-40"
            >
              Assign to selected ({selectedCount})
            </button>
            {uncategorizedCount > 0 && (
              <button
                type="button"
                onClick={() => applyBulkTrade(true)}
                className="app-btn-ghost !min-h-9 px-3 text-xs text-[var(--accent)]"
              >
                Assign uncategorized ({uncategorizedCount})
              </button>
            )}
          </div>
        </div>
      )}

      {items.length > 0 && (
        <div
          className="flex gap-2 overflow-x-auto pb-1"
          role="group"
          aria-label={`Filter extracted items by ${groupBy}`}
        >
          <button
            type="button"
            onClick={() => setActiveGroup('all')}
            aria-pressed={effectiveActiveGroup === 'all'}
            className={`min-h-10 shrink-0 rounded-full border px-3.5 text-xs font-semibold ${
              effectiveActiveGroup === 'all'
                ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                : 'border-[var(--border)] bg-[var(--card)] text-[var(--text-2)]'
            }`}
          >
            All {items.length}
          </button>
          {groupEntries.map(([label, group]) => (
            <button
              key={label}
              type="button"
              onClick={() => setActiveGroup(label)}
              aria-pressed={effectiveActiveGroup === label}
              className={`min-h-10 shrink-0 rounded-full border px-3.5 text-xs font-semibold ${
                effectiveActiveGroup === label
                  ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                  : 'border-[var(--border)] bg-[var(--card)] text-[var(--text-2)]'
              }`}
            >
              {label} {group.items.length}
            </button>
          ))}
        </div>
      )}

      {visibleGroupEntries.map(([label, group]) => (
        <div key={label} className="app-card !p-0 overflow-hidden">
          <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3">
            <span className="text-sm font-bold text-[var(--text)]">
              {label}
            </span>
            <span className="rounded-md bg-[var(--card-2)] px-2 py-1 font-mono text-[0.625rem] tabular-nums text-[var(--text-2)]">
              {group.items.length}
            </span>
          </div>

          <div className="divide-y divide-[var(--border)]">
            {group.items.map((item, j) => {
              const globalIndex = group.indices[j]!;
              const isEditing = editingId === globalIndex;
              return (
                <div
                  key={globalIndex}
                  className={`px-4 py-3 transition-colors ${
                    item.selected ? 'bg-[var(--card)]' : 'bg-[var(--card-2)]/50 opacity-60'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <button
                      onClick={() => toggleSelect(globalIndex)}
                      className={`mt-0.5 flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-lg border-2 transition-colors ${
                        item.selected
                          ? 'bg-[var(--accent)] border-[var(--accent)]'
                          : 'border-[var(--border-2)] hover:border-[var(--accent)]'
                      }`}
                      aria-label={item.selected ? 'Deselect' : 'Select'}
                    >
                      {item.selected && <Check size={12} strokeWidth={3} className="text-white" />}
                    </button>

                    <div className="flex-1 min-w-0">
                      {isEditing ? (
                        <textarea
                          className="w-full resize-none rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-[0.9375rem] text-[var(--text)] outline-none focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-tint)]"
                          rows={2}
                          value={item.text}
                          onChange={(e) => updateItem(globalIndex, { text: e.target.value })}
                          onBlur={() => setEditingId(null)}
                          autoFocus
                        />
                      ) : (
                        <button
                          type="button"
                          className="w-full cursor-pointer text-left text-[0.9375rem] font-semibold leading-6 text-[var(--text)] hover:text-[var(--accent)]"
                          onClick={() => setEditingId(globalIndex)}
                          aria-label={`Edit item: ${item.text}`}
                        >
                          {item.text}
                        </button>
                      )}

                      <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
                        {item.priority !== 'normal' && (
                          <span
                            className={`text-[0.625rem] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border ${
                              item.priority === 'hot'
                                ? 'bg-[var(--red)]/10 text-[var(--red)] border-[var(--red)]/30'
                                : 'bg-[var(--amber)]/10 text-[var(--amber)] border-[var(--amber)]/30'
                            }`}
                          >
                            {item.priority}
                          </span>
                        )}
                        {item.repaired && (
                          <span className="text-[0.625rem] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-[var(--green)]/10 text-[var(--green)] border border-[var(--green)]/30">
                            repaired
                          </span>
                        )}
                        {item.location && (
                          <span className="inline-flex items-center gap-1 font-mono text-[0.625rem] text-[var(--text-2)]">
                            <MapPin size={10} className="shrink-0" />
                            {item.location}
                          </span>
                        )}
                        <span className="max-w-[100px] truncate font-mono text-[0.625rem] text-[var(--text-3)]">
                          {item.fileName}
                        </span>

                        <select
                          className="ml-auto min-h-11 rounded-lg border border-[var(--border)] bg-[var(--card-2)] px-2 text-[0.6875rem] text-[var(--text-2)] outline-none focus:border-[var(--accent)]"
                          value={item.trade}
                          onChange={(e) => updateItem(globalIndex, { trade: e.target.value })}
                        >
                          {TRADES.map((t) => (
                            <option key={t} value={t}>
                              {t}
                            </option>
                          ))}
                        </select>

                        <button
                          onClick={() => {
                            const next =
                              item.priority === 'normal'
                                ? 'hot'
                                : item.priority === 'hot'
                                  ? 'elevated'
                                  : 'normal';
                            updateItem(globalIndex, { priority: next as ExtractedItem['priority'] });
                          }}
                          className={`flex h-8 w-8 items-center justify-center rounded-lg text-xs font-bold transition-colors ${
                            item.priority === 'hot'
                              ? 'bg-[var(--red)] text-white'
                              : item.priority === 'elevated'
                                ? 'bg-[var(--amber)] text-white'
                                : 'bg-[var(--card-2)] text-[var(--text-3)] border border-[var(--border)] hover:border-[var(--accent)]'
                          }`}
                          title="Toggle priority"
                        >
                          !
                        </button>
                      </div>

                      {item.extractedPhotos && item.extractedPhotos.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {item.extractedPhotos.slice(0, 3).map((photo) => (
                            <ExtractedPhotoThumb
                              key={photo.name}
                              url={photo.url}
                              alt={`Report photo for ${item.text}`}
                            />
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ))}

      {items.length > 0 && (
        <div
          className="app-card sticky z-20 space-y-2 !p-3.5 shadow-[0_-8px_24px_rgba(26,26,34,0.08)]"
          style={{ bottom: 'calc(58px + max(8px, env(safe-area-inset-bottom)) + 10px)' }}
        >
          <button
            onClick={() => onCommit(items.filter((i) => i.selected))}
            disabled={selectedCount === 0 || loading}
            className="app-btn-primary w-full disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {loading
              ? 'Adding…'
              : selectedCount === 0
                ? 'Select items above'
                : `Add ${selectedCount} item${selectedCount !== 1 ? 's' : ''} to project`}
          </button>

          <div className="grid grid-cols-3 gap-2">
            <button
              onClick={copyList}
              disabled={selectedCount === 0}
              className="app-btn-ghost text-xs py-2 disabled:opacity-40"
            >
              <Copy size={12} strokeWidth={2.5} />
              Copy
            </button>
            <button
              onClick={downloadList}
              disabled={selectedCount === 0}
              className="app-btn-ghost text-xs py-2 disabled:opacity-40"
            >
              <Download size={12} strokeWidth={2.5} />
              Download
            </button>
            <button
              onClick={emailList}
              disabled={selectedCount === 0}
              className="app-btn-ghost text-xs py-2 disabled:opacity-40"
            >
              <Mail size={12} strokeWidth={2.5} />
              Email
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export type { ReviewItem };
