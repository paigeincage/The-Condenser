import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Loader2, ArrowRight, RefreshCw, Sparkles } from 'lucide-react';
import { createProject } from '../api/projects';
import { uploadFiles, extractFile } from '../api/files';
import { createItemsBulk } from '../api/items';
import { TopBar } from '../components/layout/TopBar';
import { DropZone } from '../components/intake/DropZone';
import { ExtractionReview, type ReviewItem } from '../components/intake/ExtractionReview';
import { useExtractionPreference } from '../hooks/useExtractionPreference';
import { useAuth } from '../stores/auth';
import { useUI } from '../stores/ui';
import type { SourceFile } from '../types';

type Step = 'info' | 'upload' | 'review' | 'done';

const INPUT_CLASS =
  'min-h-[52px] w-full rounded-[14px] border border-[var(--border)] bg-[var(--bg)] px-4 py-3 text-base text-[var(--text)] outline-none placeholder:text-[var(--text-3)] focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-tint)]';

export function NewProject() {
  const nav = useNavigate();
  const addToast = useUI((s) => s.addToast);
  const currentUserId = useAuth((s) => s.user?.id || '');
  const { preference, setPreference } = useExtractionPreference();

  const [step, setStep] = useState<Step>('info');
  const [address, setAddress] = useState('');
  const [community, setCommunity] = useState('');
  const [lot, setLot] = useState('');
  const [projectId, setProjectId] = useState('');

  const [files, setFiles] = useState<File[]>([]);
  const [lastUploadedFiles, setLastUploadedFiles] = useState<SourceFile[]>([]);
  const [failedUploadedFiles, setFailedUploadedFiles] = useState<SourceFile[]>([]);
  const [usedAiExtraction, setUsedAiExtraction] = useState(false);
  const [extracting, setExtracting] = useState(false);
  const [extractProgress, setExtractProgress] = useState('');
  const [reviewItems, setReviewItems] = useState<ReviewItem[]>([]);
  const [committing, setCommitting] = useState(false);

  const handleCreateProject = async () => {
    if (!address.trim()) return;
    try {
      const { project } = await createProject({
        address: address.trim(),
        community: community.trim(),
        lot: lot.trim(),
        userId: currentUserId,
      });
      setProjectId(project.id);
      setStep('upload');
      addToast('Site created', 'success');
    } catch (err) {
      addToast(String(err), 'error');
    }
  };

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
        const items: ReviewItem[] = result.items.map((item) => ({
          ...item,
          selected: !item.repaired,
          fileId: uf.id,
          fileName: uf.originalName,
        }));
        allItems.push(...items);
        successfulFiles += 1;
      } catch (err) {
        failedList.push(uf);
        addToast(`Failed to extract ${uf.originalName}: ${err}`, 'error');
      }
    }

    setLastUploadedFiles(uploaded);
    setFailedUploadedFiles(failedList);
    if (successfulFiles === 0) return;

    setUsedAiExtraction(usedAutoAi);
    setReviewItems(allItems);
    setStep('review');
    addToast(
      `Extracted ${allItems.length} items from ${successfulFiles} file(s)${usedAutoAi ? ' (AI fallback)' : ''}`,
      'success',
    );
  };

  const handleExtract = async () => {
    if (!files.length) return;
    setExtracting(true);
    setExtractProgress('Uploading files…');
    try {
      const { files: uploaded } = await uploadFiles(
        projectId,
        files,
        address.trim(),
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
    const targets = failedUploadedFiles.length > 0 ? failedUploadedFiles : lastUploadedFiles;
    if (!targets.length) return;
    setExtracting(true);
    setStep('upload');
    try {
      await runExtraction(targets, 'ai');
    } finally {
      setExtracting(false);
      setExtractProgress('');
    }
  };

  const handleCommit = async (selected: ReviewItem[]) => {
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
    <div className="pb-8">
      <TopBar title="New Site" back />

      <div className="-mt-3 mb-5">
        <div className="mb-2 flex items-center justify-between text-xs text-[var(--text-2)]">
          <span>
            {step === 'info'
              ? 'Site details'
              : step === 'upload'
                ? 'Add files'
                : 'Review items'}
          </span>
          <span>
            {step === 'info'
              ? 'Step 1 of 3'
              : step === 'upload'
                ? 'Step 2 of 3'
                : 'Step 3 of 3'}
          </span>
        </div>
        <div className="flex gap-1.5">
          <span className="h-1 flex-1 rounded-full bg-[var(--accent)]" />
          <span
            className={`h-1 flex-1 rounded-full ${
              step !== 'info' ? 'bg-[var(--accent)]' : 'bg-[var(--card-3)]'
            }`}
          />
          <span
            className={`h-1 flex-1 rounded-full ${
              step === 'review' ? 'bg-[var(--accent)]' : 'bg-[var(--card-3)]'
            }`}
          />
        </div>
      </div>

      {step === 'info' && (
        <div className="app-card space-y-4 !p-4 sm:!p-5">
          <div>
            <h2 className="text-lg font-bold tracking-[-0.01em] text-[var(--text)]">
              Where are you working?
            </h2>
            <p className="mt-1 text-[13px] text-[var(--text-2)]">
              Start with the street address. Community and site number help keep active sites organized.
            </p>
          </div>
          <div>
            <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.08em] text-[var(--text-2)]">
              Site Address *
            </label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="123 Main Street"
              className={INPUT_CLASS}
              autoFocus
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.08em] text-[var(--text-2)]">
                Community
              </label>
              <input
                type="text"
                value={community}
                onChange={(e) => setCommunity(e.target.value)}
                placeholder="Oak Ridge"
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.08em] text-[var(--text-2)]">
                Site / Unit #
              </label>
              <input
                type="text"
                value={lot}
                onChange={(e) => setLot(e.target.value)}
                placeholder="42"
                className={INPUT_CLASS}
              />
            </div>
          </div>
          <button
            onClick={handleCreateProject}
            disabled={!address.trim()}
            className="app-btn-primary mt-2 min-h-[52px] w-full disabled:cursor-not-allowed disabled:opacity-40"
          >
            Continue
          </button>
        </div>
      )}

      {step === 'upload' && (
        <div className="space-y-4">
          <div>
            <h2 className="text-lg font-bold tracking-[-0.01em] text-[var(--text)]">
              Add an inspection report
            </h2>
            <p className="mt-1 text-[13px] leading-5 text-[var(--text-2)]">
              Upload PDF, DOCX, Excel, CSV, TXT, images, or a .zip bundle — or skip and walk the site.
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
            <div className="app-card py-6 text-center">
              <Loader2
                size={28}
                className="mx-auto mb-3 animate-spin text-[var(--accent)]"
                strokeWidth={2}
              />
              <p className="text-base font-semibold text-[var(--text)]">
                Reading inspection report…
              </p>
              <p className="mt-1 text-xs text-[var(--text-2)]">{extractProgress}</p>
              <p className="mt-3 text-xs text-[var(--text-2)]">
                You&apos;ll review every item before it is added.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {failedUploadedFiles.length > 0 && (
                <div className="flex flex-col gap-2 rounded-xl border border-[var(--amber)]/40 bg-[var(--status-wip-bg)] p-3.5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="text-xs text-[var(--text)]">
                    <strong>Unrecognized layout?</strong> Local rules couldn&apos;t parse{' '}
                    {failedUploadedFiles.length} file(s). Run chunked AI extraction fallback.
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
              <div className="flex gap-2">
                <button
                  onClick={() => nav(`/project/${projectId}`)}
                  className="app-btn-ghost min-h-[52px] flex-1"
                >
                  Skip for now
                </button>
                <button
                  onClick={handleExtract}
                  disabled={!files.length}
                  className="app-btn-primary min-h-[52px] flex-1 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Review items
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {step === 'review' && (
        <div>
          <div className="app-card mb-4 !p-4">
            <div className="mb-3 flex items-start justify-between gap-3">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-[0.08em] text-[var(--accent)]">
                  Extraction complete
                </div>
                <div className="mt-1 text-xl font-bold tracking-[-0.01em] text-[var(--text)]">
                  {reviewItems.length === 0
                    ? 'No items found'
                    : `${reviewItems.length} item${reviewItems.length !== 1 ? 's' : ''} found`}
                </div>
                <p className="mt-1 text-xs text-[var(--text-2)]">
                  {reviewItems.length === 0
                    ? 'Try another file or skip and add items manually.'
                    : "Review below — deselect anything you don't need, then tap Add."}
                </p>
              </div>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <button onClick={() => setStep('upload')} className="app-btn-ghost flex-1 text-sm">
                <RefreshCw size={14} strokeWidth={2.5} />
                Upload more
              </button>
              {!usedAiExtraction && lastUploadedFiles.length > 0 && (
                <button
                  type="button"
                  onClick={handleAiFallback}
                  className="app-btn-ghost flex-1 text-sm"
                >
                  <Sparkles size={14} strokeWidth={2.5} />
                  Re-extract with AI
                </button>
              )}
              <button
                onClick={() => nav(`/project/${projectId}`)}
                className="app-btn-ghost flex-1 text-sm"
              >
                Skip and go to site
                <ArrowRight size={14} strokeWidth={2.5} />
              </button>
            </div>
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
