import { useState } from 'react';
import { Check, Copy, Download, Mail } from 'lucide-react';
import type { ExtractedItem } from '../../types';

const TRADES = [
  'Painting & Touch-Up', 'Trim / Baseboard / Caulk', 'Stairs / Flooring', 'Plumbing',
  'HVAC', 'Door Hardware', 'Drywall', 'Concrete', 'Framing / Siding', 'Windows',
  'Garage', 'Garage Door', 'General Cleaning', 'Landscaping / Irrigation', 'Gutters',
  'Electrical', 'Roofing', 'Insulation', 'Appliances', 'Cabinets / Countertops',
  'Masonry / Stone', 'Mirrors / Shower Glass', 'Stucco / Plastering', 'Fencing',
  'Pest Control', 'Uncategorized',
];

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
  const [activeTrade, setActiveTrade] = useState('all');

  const toggleSelect = (index: number) => {
    onItemsChange(items.map((item, i) => (i === index ? { ...item, selected: !item.selected } : item)));
  };

  const toggleAll = () => {
    const allSelected = items.every((i) => i.selected);
    onItemsChange(items.map((item) => ({ ...item, selected: !allSelected })));
  };

  const updateItem = (index: number, updates: Partial<ReviewItem>) => {
    onItemsChange(items.map((item, i) => (i === index ? Object.assign({}, item, updates) : item)));
  };

  const selectedCount = items.filter((i) => i.selected).length;

  const byTrade = items.reduce<Record<string, { items: ReviewItem[]; indices: number[] }>>(
    (acc, item, i) => {
      const trade = item.trade || 'Uncategorized';
      if (!acc[trade]) acc[trade] = { items: [], indices: [] };
      acc[trade].items.push(item);
      acc[trade].indices.push(i);
      return acc;
    },
    {}
  );
  const tradeEntries = Object.entries(byTrade);
  const effectiveActiveTrade =
    activeTrade === 'all' || byTrade[activeTrade] ? activeTrade : 'all';
  const visibleTradeEntries =
    effectiveActiveTrade === 'all'
      ? tradeEntries
      : tradeEntries.filter(([trade]) => trade === effectiveActiveTrade);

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
            Claude didn't find any punch items. Upload a different file, or go back and
            add items manually from the project page.
          </p>
        </div>
      ) : (
        <div className="app-card flex items-center justify-between !p-3.5">
          <button
            onClick={toggleAll}
            className="min-h-11 rounded-lg px-2 text-xs font-semibold text-[var(--accent)] hover:bg-[var(--accent-tint)]"
          >
            {items.every((i) => i.selected) ? 'Deselect all' : 'Select all'}
          </button>
          <span className="font-mono text-xs tabular-nums text-[var(--text-2)]">
            {selectedCount}/{items.length} selected
          </span>
        </div>
      )}

      {items.length > 0 && (
        <div
          className="flex gap-2 overflow-x-auto pb-1"
          role="group"
          aria-label="Filter extracted items by trade"
        >
          <button
            type="button"
            onClick={() => setActiveTrade('all')}
            aria-pressed={effectiveActiveTrade === 'all'}
            className={`min-h-10 shrink-0 rounded-full border px-3.5 text-xs font-semibold ${
              effectiveActiveTrade === 'all'
                ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                : 'border-[var(--border)] bg-[var(--card)] text-[var(--text-2)]'
            }`}
          >
            All {items.length}
          </button>
          {tradeEntries.map(([trade, group]) => (
            <button
              key={trade}
              type="button"
              onClick={() => setActiveTrade(trade)}
              aria-pressed={effectiveActiveTrade === trade}
              className={`min-h-10 shrink-0 rounded-full border px-3.5 text-xs font-semibold ${
                effectiveActiveTrade === trade
                  ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                  : 'border-[var(--border)] bg-[var(--card)] text-[var(--text-2)]'
              }`}
            >
              {trade} {group.items.length}
            </button>
          ))}
        </div>
      )}

      {visibleTradeEntries.map(([trade, group]) => (
        <div key={trade} className="app-card !p-0 overflow-hidden">
          <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3">
            <span className="text-sm font-bold text-[var(--text)]">
              {trade}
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
                          <span className="font-mono text-[0.625rem] text-[var(--text-2)]">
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
