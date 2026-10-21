import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Loader2, ArrowRight, RefreshCw } from 'lucide-react';
import { createProject } from '../api/projects';
import { uploadFiles, extractFile } from '../api/files';
import { createItemsBulk } from '../api/items';
import { TopBar } from '../components/layout/TopBar';
import { DropZone } from '../components/intake/DropZone';
import { ExtractionReview, type ReviewItem } from '../components/intake/ExtractionReview';
import { useUI } from '../stores/ui';

type Step = 'info' | 'upload' | 'review' | 'done';

const TEMP_USER_ID = '00000000-0000-0000-0000-000000000001';

const INPUT_CLASS =
  'min-h-[52px] w-full rounded-[14px] border border-[var(--border)] bg-[var(--bg)] px-4 py-3 text-base text-[var(--text)] outline-none placeholder:text-[var(--text-3)] focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-tint)]';

export function NewProject() {
  const nav = useNavigate();
  const addToast = useUI((s) => s.addToast);

  const [step, setStep] = useState<Step>('info');
  const [address, setAddress] = useState('');
  const [community, setCommunity] = useState('');
  const [lot, setLot] = useState('');
  const [projectId, setProjectId] = useState('');

  const [files, setFiles] = useState<File[]>([]);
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
        userId: TEMP_USER_ID,
      });
      setProjectId(project.id);
      setStep('upload');
      addToast('Project created', 'success');
    } catch (err) {
      addToast(String(err), 'error');
    }
  };

  const handleExtract = async () => {
    if (!files.length) return;
    setExtracting(true);
    setExtractProgress('Uploading files…');
    try {
      const { files: uploaded } = await uploadFiles(projectId, files);
      const allItems: ReviewItem[] = [];
      let successfulFiles = 0;
      let failedFiles = 0;
      for (const uf of uploaded) {
        setExtractProgress(`Extracting: ${uf.originalName}…`);
        try {
          const result = await extractFile(uf.id);
          const items: ReviewItem[] = result.items.map((item) => ({
            ...item,
            selected: !item.repaired,
            fileId: uf.id,
            fileName: uf.originalName,
          }));
          allItems.push(...items);
          successfulFiles += 1;
        } catch (err) {
          failedFiles += 1;
          addToast(`Failed to extract ${uf.originalName}: ${err}`, 'error');
        }
      }

      if (successfulFiles === 0) return;

      setReviewItems(allItems);
      setStep('review');
      if (failedFiles > 0) {
        addToast(
          `Extracted ${allItems.length} items from ${successfulFiles} file(s); ${failedFiles} failed`,
          'info',
        );
      } else {
        addToast(`Extracted ${allItems.length} items from ${successfulFiles} file(s)`, 'success');
      }
    } catch (err) {
      addToast(`Upload failed: ${err}`, 'error');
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
        }))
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
      <TopBar title="New Project" back />

      {/* Step indicator */}
      <div className="-mt-3 mb-5">
        <div className="mb-2 flex items-center justify-between text-xs text-[var(--text-2)]">
          <span>{step === 'info' ? 'Project details' : step === 'upload' ? 'Add files' : 'Review items'}</span>
          <span>{step === 'info' ? 'Step 1 of 3' : step === 'upload' ? 'Step 2 of 3' : 'Step 3 of 3'}</span>
        </div>
        <div className="flex gap-1.5">
          <span className="h-1 flex-1 rounded-full bg-[var(--accent)]" />
          <span className={`h-1 flex-1 rounded-full ${step !== 'info' ? 'bg-[var(--accent)]' : 'bg-[var(--card-3)]'}`} />
          <span className={`h-1 flex-1 rounded-full ${step === 'review' ? 'bg-[var(--accent)]' : 'bg-[var(--card-3)]'}`} />
        </div>
      </div>

      {step === 'info' && (
        <div className="app-card space-y-4 !p-4 sm:!p-5">
          <div>
            <h2 className="text-lg font-bold tracking-[-0.01em] text-[var(--text)]">Where are you working?</h2>
            <p className="mt-1 text-[13px] text-[var(--text-2)]">
              Start with the address. Community and lot help keep active homes organized.
            </p>
          </div>
          <div>
            <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.08em] text-[var(--text-2)]">
              Address *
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
                placeholder="Madelines Meadow"
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.08em] text-[var(--text-2)]">
                Lot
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
            <h2 className="text-lg font-bold tracking-[-0.01em] text-[var(--text)]">Add an inspection report</h2>
            <p className="mt-1 text-[13px] leading-5 text-[var(--text-2)]">
              Upload a report now, or skip and build the punch list in the field.
            </p>
          </div>

          <DropZone files={files} onFilesChange={setFiles} disabled={extracting} />

          {extracting ? (
            <div className="app-card py-6 text-center">
              <Loader2
                size={28}
                className="animate-spin mx-auto mb-3 text-[var(--accent)]"
                strokeWidth={2}
              />
              <p className="text-base font-semibold text-[var(--text)]">Reading inspection report…</p>
              <p className="mt-1 text-xs text-[var(--text-2)]">{extractProgress}</p>
              <p className="mt-3 text-xs text-[var(--text-2)]">You&apos;ll review every item before it is added.</p>
            </div>
          ) : (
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
          )}
        </div>
      )}

      {step === 'review' && (
        <div>
          {/* Summary + quick actions at the top so the user always has an escape route */}
          <div className="app-card mb-4 !p-4">
            <div className="flex items-start justify-between gap-3 mb-3">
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
                    : 'Review below — deselect anything you don\'t need, then tap Add.'}
                </p>
              </div>
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <button onClick={() => setStep('upload')} className="app-btn-ghost flex-1 text-sm">
                <RefreshCw size={14} strokeWidth={2.5} />
                Upload more
              </button>
              <button
                onClick={() => nav(`/project/${projectId}`)}
                className="app-btn-ghost flex-1 text-sm"
              >
                Skip and go to project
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
