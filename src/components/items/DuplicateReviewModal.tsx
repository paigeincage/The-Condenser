import { useMemo, useRef, useState } from 'react';
import { Check, GitMerge, X } from 'lucide-react';
import { mergeItems } from '../../api/items';
import { useDialogFocus } from '../../hooks/useDialogFocus';
import { useUI } from '../../stores/ui';
import type { PunchItem } from '../../types';
import { findDuplicateGroups } from '../../utils/duplicates';

interface DuplicateReviewModalProps {
  items: PunchItem[];
  onClose: () => void;
  onMerged: () => void;
}

export function DuplicateReviewModal({
  items,
  onClose,
  onMerged,
}: DuplicateReviewModalProps) {
  const addToast = useUI((s) => s.addToast);
  const groups = useMemo(() => findDuplicateGroups(items), [items]);
  const [primaryByGroup, setPrimaryByGroup] = useState<Record<string, string>>({});
  const [mergingKey, setMergingKey] = useState<string | null>(null);
  const [dismissedKeys, setDismissedKeys] = useState<Set<string>>(new Set());
  const closeRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useDialogFocus<HTMLDivElement>({
    onClose,
    initialFocusRef: closeRef,
  });

  const visibleGroups = groups.filter((g) => !dismissedKeys.has(g.key));

  const handleMerge = async (groupKey: string, allItemsInGroup: PunchItem[]) => {
    const primaryId = primaryByGroup[groupKey] || allItemsInGroup[0]!.id;
    const duplicateIds = allItemsInGroup
      .map((i) => i.id)
      .filter((id) => id !== primaryId);
    if (duplicateIds.length === 0) return;

    setMergingKey(groupKey);
    try {
      await mergeItems(primaryId, duplicateIds);
      addToast(
        `Merged ${duplicateIds.length} duplicate item${duplicateIds.length > 1 ? 's' : ''} (photos & notes preserved)`,
        'success',
      );
      onMerged();
    } catch (err) {
      addToast(`Merge failed: ${err}`, 'error');
    } finally {
      setMergingKey(null);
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
        aria-labelledby="dup-modal-title"
        tabIndex={-1}
        className="flex max-h-[90dvh] w-full flex-col overflow-hidden rounded-t-[20px] border border-[var(--border)] bg-[var(--bg)] shadow-2xl sm:max-w-xl sm:rounded-[20px]"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="flex items-center justify-between gap-3 border-b border-[var(--border)] bg-[var(--card)] px-4 py-3.5 sm:px-5">
          <div>
            <h3
              id="dup-modal-title"
              className="text-base font-bold text-[var(--text)]"
            >
              Review &amp; Merge Duplicates
            </h3>
            <p className="mt-0.5 text-xs text-[var(--text-2)]">
              {visibleGroups.length === 0
                ? 'No overlapping items detected'
                : `${visibleGroups.length} potential duplicate group${visibleGroups.length === 1 ? '' : 's'} found`}
            </p>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Close duplicate review"
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border)] text-[var(--text-2)] hover:text-[var(--accent)]"
          >
            <X size={18} />
          </button>
        </header>

        <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
          {visibleGroups.length === 0 ? (
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] px-6 py-10 text-center">
              <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-[var(--green)]/10 text-[var(--green)]">
                <Check size={20} />
              </div>
              <p className="text-sm font-semibold text-[var(--text)]">
                Your punch list looks clean
              </p>
              <p className="mt-1 text-xs text-[var(--text-2)]">
                No overlapping items were found to combine right now.
              </p>
            </div>
          ) : (
            visibleGroups.map((group) => {
              const groupItems = [group.primary, ...group.duplicates];
              const chosenPrimary = primaryByGroup[group.key] || group.primary.id;

              return (
                <section
                  key={group.key}
                  className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4 shadow-sm"
                >
                  <div className="mb-2.5 flex items-center justify-between gap-2">
                    <span className="rounded-full bg-[var(--accent-tint)] px-2.5 py-0.5 text-[0.6875rem] font-bold text-[var(--accent)]">
                      {group.similarity}% match · {groupItems.length} items
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setDismissedKeys((prev) => new Set([...prev, group.key]))
                      }
                      className="text-xs font-semibold text-[var(--text-3)] hover:text-[var(--text)]"
                    >
                      Keep separate
                    </button>
                  </div>

                  <p className="mb-2 text-[0.75rem] text-[var(--text-2)]">
                    Select the primary item to keep. Notes, photos, and trade steps
                    from the others will be merged into it.
                  </p>

                  <div className="space-y-2">
                    {groupItems.map((item) => {
                      const isPrimary = chosenPrimary === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() =>
                            setPrimaryByGroup((prev) => ({
                              ...prev,
                              [group.key]: item.id,
                            }))
                          }
                          className={`w-full rounded-xl border p-3 text-left transition-colors ${
                            isPrimary
                              ? 'border-[var(--accent)] bg-[var(--accent-tint)]/35'
                              : 'border-[var(--border)] bg-[var(--bg)] hover:border-[var(--border-2)]'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className="text-sm font-semibold text-[var(--text)]">
                              {item.text}
                            </span>
                            <span className="shrink-0 rounded-md border border-[var(--border)] bg-[var(--card)] px-2 py-0.5 text-[0.625rem] font-bold uppercase text-[var(--text-2)]">
                              {isPrimary ? 'Keep' : 'Merge'}
                            </span>
                          </div>
                          <div className="mt-1 text-xs text-[var(--text-2)]">
                            {item.trade}
                            {item.location ? ` · ${item.location}` : ''}
                            {item.dueDate ? ` · Due ${item.dueDate}` : ''}
                            {item.photos?.length
                              ? ` · ${item.photos.length} photo${item.photos.length > 1 ? 's' : ''}`
                              : ''}
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    disabled={mergingKey === group.key}
                    onClick={() => handleMerge(group.key, groupItems)}
                    className="app-btn-primary mt-3 w-full text-sm disabled:opacity-50"
                  >
                    <GitMerge size={15} />
                    {mergingKey === group.key
                      ? 'Merging…'
                      : `Merge into primary (${groupItems.length - 1} removed)`}
                  </button>
                </section>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
