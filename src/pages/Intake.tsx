import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { CheckCircle2, FileSearch, Sparkles } from 'lucide-react';
import { uploadFiles, extractFile } from '../api/files';
import { getProject } from '../api/projects';
import { createItemsBulk } from '../api/items';
import { TopBar } from '../components/layout/TopBar';
import { DropZone } from '../components/intake/DropZone';
import { ExtractionReview, type ReviewItem } from '../components/intake/ExtractionReview';
import { useExtractionPreference } from '../hooks/useExtractionPreference';
import { useUI } from '../stores/ui';
import type { SourceFile } from '../types';

export function Intake() {
  const { id: projectId } = useParams<{ id: string }>();
  const nav = useNavigate();
  const addToast = useUI((s) => s.addToast);
  const { preference, setPreference } = useExtractionPreference();

  const [projectAddress, setProjectAddress] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [lastUploadedFiles, setLastUploadedFiles] = useState<SourceFile[]>([]);
  const [failedFiles, setFailedFiles] = useState<SourceFile[]>([]);
  const [usedAiExtraction, setUsedAiExtraction] = useState(false);
  const [extracting, setExtracting] = useState(false);

  useEffect(() => {
    if (projectId) {
      getProject(projectId).then((r) => setProjectAddress(r.project.address)).catch(() => {});
    }
  }, [projectId]);

  const [extractProgress, setExtractProgress] = useState('');
  const [reviewItems, setReviewItems] = useState<ReviewItem[]>([]);
  const [showReview, setShowReview] = useState(false);
  const [committing, setCommitting] = useState(false);

  const runExtraction = async (uploaded: SourceFile[], mode: 'local' | 'local-only' | 'ai') => {
    const allItems: ReviewItem[] = [];
    const failedList: SourceFile[] = [];
    let successfulFiles = 0;
    let usedAutoAi = false;

    for (const uf of uploaded) {
      setExtractProgress(
        mode === 'ai'
          ? `Running AI extraction on ${uf.originalName}…`
          : `Extracting: ${uf.originalName}…`,
      );
      try {
        const result = await extractFile(uf.id, mode);
        if (result.autoFallback || mode === 'ai') usedAutoAi = true;
        allItems.push(
          ...result.items.map((item) => ({
            ...item,
            selected: !item.repaired,
            fileId: uf.id,
            fileName: uf.originalName,
          })),
        );
        successfulFiles += 1;
      } catch (err) {
        failedList.push(uf);
        addToast(`Failed: ${uf.originalName} — ${err}`, 'error');
      }
    }

    setLastUploadedFiles(uploaded);
    setFailedFiles(failedList);
    if (successfulFiles === 0) return;

    setUsedAiExtraction(usedAutoAi);
    setReviewItems(allItems);
    setShowReview(true);
    addToast(
      `Extracted ${allItems.length} items${usedAutoAi ? ' (AI fallback)' : ''}`,
      'success',
    );
  };

  const handleExtract = async () => {
    if (!files.length || !projectId) return;
    setExtracting(true);
    setExtractProgress('Uploading files...');

    try {
      const { files: uploaded } = await uploadFiles(
        projectId,
        files,
        projectAddress,
        (p) => {
          setExtractProgress(
            `Uploading ${p.fileIndex + 1}/${p.totalFiles}: ${p.fileName}${p.percent > 0 && p.percent < 100 ? ` (${p.percent}%)` : ''}…`,
          );
        },
      );
      await runExtraction(uploaded, preference === 'local-only' ? 'local-only' : 'local');
    } catch (err) {
      addToast(`Upload failed: ${err}`, 'error');
    } finally {
      setExtracting(false);
      setExtractProgress('');
    }
  };

  const handleAiFallback = async () => {
    const targets = failedFiles.length > 0 ? failedFiles : lastUploadedFiles;
    if (!targets.length) return;
    setExtracting(true);
    setShowReview(false);
    try {
      await runExtraction(targets, 'ai');
    } finally {
      setExtracting(false);
      setExtractProgress('');
    }
  };

  const handleCommit = async (selected: ReviewItem[]) => {
    if (!projectId) return;
    setCommitting(true);
    try {
      await createItemsBulk(
        selected.map((item) => ({
          projectId,
          text: item.text,
          trade: item.trade,
          priority: item.priority,
          source: item.fileName,
          sourceFileId: item.fileId,
          location: item.location || '',
          extractedPhotoNames: item.extractedPhotos?.map((p) => p.name) ?? [],
        })),
      );
      addToast(`Added ${selected.length} items`, 'success');
      nav(`/project/${projectId}`);
    } catch (err) {
      addToast(`Failed: ${err}`, 'error');
    } finally {
      setCommitting(false);
    }
  };

  return (
    <div>
      <TopBar title={showReview ? `Review ${reviewItems.length} items` : 'Import report'} back />
      <div className="-mt-4 mb-5">
        <p className="truncate text-[13px] text-[var(--text-2)]">
          {projectAddress || 'Add punch items from an inspection file'}
        </p>
        <div className="mt-3 flex gap-1.5" aria-label={showReview ? 'Step 2 of 2' : 'Step 1 of 2'}>
          <span className="h-1 flex-1 rounded-full bg-[var(--accent)]" />
          <span
            className={`h-1 flex-1 rounded-full ${
              showReview ? 'bg-[var(--accent)]' : 'bg-[var(--card-3)]'
            }`}
          />
        </div>
      </div>

      {!showReview ? (
        <div className="space-y-4">
          <div>
            <h2 className="text-base font-semibold text-[var(--text)]">
              Choose an inspection file or .zip bundle
            </h2>
            <p className="mt-1 text-[13px] leading-5 text-[var(--text-2)]">
              We&apos;ll extract the items and group them by trade. Nothing is added until you review it.
            </p>
          </div>
          <DropZone files={files} onFilesChange={setFiles} disabled={extracting} />

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--card)] px-3.5 py-2.5 text-xs">
            <div className="text-[var(--text-2)]">
              <span className="font-semibold text-[var(--text)]">Sorting engine:</span>{' '}
              {preference === 'local-only'
                ? '100% local rules (never uses AI)'
                : 'Local rules first (auto AI safety net only if unrecognized)'}
            </div>
            <div className="flex overflow-hidden rounded-lg border border-[var(--border)]" role="group" aria-label="Extraction mode">
              <button
                type="button"
                onClick={() => setPreference('local-only')}
                aria-pressed={preference === 'local-only'}
                className={`px-2.5 py-1.5 text-[11px] font-semibold ${
                  preference === 'local-only'
                    ? 'bg-[var(--accent)] text-white'
                    : 'bg-[var(--card-2)] text-[var(--text-2)]'
                }`}
              >
                Local only
              </button>
              <button
                type="button"
                onClick={() => setPreference('local-auto-ai')}
                aria-pressed={preference === 'local-auto-ai'}
                className={`border-l border-[var(--border)] px-2.5 py-1.5 text-[11px] font-semibold ${
                  preference === 'local-auto-ai'
                    ? 'bg-[var(--accent)] text-white'
                    : 'bg-[var(--card-2)] text-[var(--text-2)]'
                }`}
              >
                Local + AI backup
              </button>
            </div>
          </div>
          {extracting ? (
            <div className="app-card !p-5">
              <div className="flex items-center gap-4">
                <div className="relative flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-[var(--accent-tint)]">
                  <div className="absolute inset-1 animate-spin rounded-full border-[3px] border-[var(--accent)] border-r-transparent" />
                  <FileSearch size={20} className="text-[var(--accent)]" />
                </div>
                <div>
                  <p className="text-base font-semibold text-[var(--text)]">
                    Reading inspection report…
                  </p>
                  <p className="mt-1 text-xs text-[var(--text-2)]">{extractProgress}</p>
                </div>
              </div>
              <div className="mt-4 flex items-center gap-2 border-t border-[var(--border)] pt-4 text-xs text-[var(--text-2)]">
                <CheckCircle2 size={16} className="text-[var(--green)]" />
                You&apos;ll review every item before it is added.
              </div>
            </div>
          ) : (
            <div className="space-y-2.5">
              {failedFiles.length > 0 && (
                <div className="flex flex-col gap-2 rounded-xl border border-[var(--amber)]/40 bg-[var(--status-wip-bg)] p-3.5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="text-xs text-[var(--text)]">
                    <strong>Unrecognized layout?</strong> Try chunked AI extraction fallback for{' '}
                    {failedFiles.length} file(s).
                  </div>
                  <button
                    type="button"
                    onClick={handleAiFallback}
                    className="app-btn-primary !min-h-9 shrink-0 px-3 text-xs"
                  >
                    <Sparkles size={13} />
                    Try AI Fallback
                  </button>
                </div>
              )}
              <button
                onClick={handleExtract}
                disabled={!files.length}
                className="app-btn-primary min-h-[52px] w-full disabled:cursor-not-allowed disabled:opacity-40"
              >
                Review extracted items
              </button>
            </div>
          )}
        </div>
      ) : (
        <div>
          <div className="mb-4 flex items-start justify-between gap-3 rounded-[14px] border border-[var(--border)] bg-[var(--card)] p-4 shadow-sm">
            <div>
              <div className="text-sm font-semibold text-[var(--text)]">Check before creating</div>
              <p className="mt-1 text-xs leading-5 text-[var(--text-2)]">
                Tap any item to edit it, adjust its trade, or deselect it.
              </p>
              {!usedAiExtraction && lastUploadedFiles.length > 0 && (
                <button
                  type="button"
                  onClick={handleAiFallback}
                  className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--accent)] hover:underline"
                >
                  <Sparkles size={13} />
                  Re-extract with AI
                </button>
              )}
            </div>
            <span className="shrink-0 rounded-md bg-[var(--accent-tint)] px-2 py-1 font-mono text-[10px] font-bold text-[var(--accent)]">
              {reviewItems.length} FOUND
            </span>
          </div>
          <ExtractionReview
            items={reviewItems}
            onItemsChange={setReviewItems}
            onCommit={handleCommit}
            loading={committing}
          />
        </div>
      )}
    </div>
  );
}
