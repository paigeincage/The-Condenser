import { useState, useRef, useCallback } from 'react';
import { Upload, X, FileText } from 'lucide-react';
import { selectSourceFiles } from './sourceFileValidation';

const ACCEPT = '.pdf,.docx,.xlsx,.xlsm,.csv,.txt,.html,.htm,.zip,.jpg,.jpeg,.png,.webp,.heic,.heif';

interface DropZoneProps {
  files: File[];
  onFilesChange: (files: File[]) => void;
  disabled?: boolean;
}

export function DropZone({ files, onFilesChange, disabled }: DropZoneProps) {
  const [dragging, setDragging] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const addFiles = useCallback(
    (incoming: FileList | null) => {
      if (!incoming) return;
      const result = selectSourceFiles(files, Array.from(incoming));
      setValidationError(result.error);
      if (result.accepted.length > 0) {
        onFilesChange([...files, ...result.accepted]);
      }
    },
    [files, onFilesChange]
  );

  const removeFile = (index: number) => {
    setValidationError(null);
    onFilesChange(files.filter((_, i) => i !== index));
  };

  const formatSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  return (
    <div className="space-y-3">
      <div
        className={`relative cursor-pointer rounded-[14px] border-[1.5px] border-dashed p-6 text-center transition-colors sm:p-8 ${
          dragging
            ? 'border-[var(--accent)] bg-[var(--accent-tint)]'
            : 'border-[var(--border-2)] bg-[var(--card)] hover:border-[var(--accent)] hover:bg-[var(--accent-tint)]'
        } ${disabled ? 'opacity-50 pointer-events-none' : ''}`}
        role="button"
        tabIndex={disabled ? -1 : 0}
        aria-disabled={disabled}
        aria-label="Choose inspection files"
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          addFiles(e.dataTransfer.files);
        }}
        onClick={() => inputRef.current?.click()}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            inputRef.current?.click();
          }
        }}
      >
        <input
          ref={inputRef}
          type="file"
          accept={ACCEPT}
          multiple
          className="hidden"
          onChange={(e) => {
            addFiles(e.target.files);
            e.target.value = '';
          }}
        />

        <div className="flex flex-col items-center gap-3">
          <div
            className={`flex h-14 w-14 items-center justify-center rounded-[14px] transition-colors ${
              dragging
                ? 'bg-[var(--accent)] text-white'
                : 'bg-[var(--accent-tint)] text-[var(--accent)]'
            }`}
          >
            <Upload size={22} strokeWidth={2} />
          </div>
          <div>
            <p className="text-base font-semibold tracking-[-0.01em] text-[var(--text)]">
              {dragging ? 'Drop files here' : 'Drop files or tap to browse'}
            </p>
            <p className="mt-1 text-xs leading-5 text-[var(--text-2)]">
              PDF, DOCX, XLSX, ZIP, HTML, images &mdash; no file size or batch limit
            </p>
            <p className="mt-0.5 text-[11px] font-medium text-[var(--text-3)]">
              Local-first sorting &mdash; no AI credits required
            </p>
          </div>
        </div>
      </div>

      {validationError && (
        <p
          role="alert"
          className="rounded-lg border border-[var(--red)]/20 bg-[var(--red)]/5 px-3 py-2 text-xs font-medium text-[var(--red)]"
        >
          {validationError}
        </p>
      )}

      {files.length > 0 && (
        <div className="space-y-2">
          {files.map((f, i) => (
            <div
              key={`${f.name}-${i}`}
              className="flex min-h-12 items-center justify-between rounded-xl border border-[var(--border)] bg-[var(--card)] px-3"
            >
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <FileText size={16} className="text-[var(--accent)] shrink-0" strokeWidth={2} />
                <span className="w-10 shrink-0 font-mono text-[10px] font-bold uppercase text-[var(--text-2)]">
                  {f.name.split('.').pop()}
                </span>
                <span className="text-sm font-semibold text-[var(--text)] truncate">{f.name}</span>
                <span className="shrink-0 font-mono text-[10px] tabular-nums text-[var(--text-2)]">
                  {formatSize(f.size)}
                </span>
              </div>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  removeFile(i);
                }}
                aria-label="Remove file"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-[var(--text-3)] transition-colors hover:bg-[var(--red)]/5 hover:text-[var(--red)]"
              >
                <X size={16} strokeWidth={2} />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
