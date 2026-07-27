import { useState, useRef } from 'react';
import { Upload, X, Loader2, Smartphone } from 'lucide-react';
import { apiUpload, api } from '../../api/client';
import { useUI } from '../../stores/ui';

interface ParsedContact {
  name: string;
  email: string;
  phone: string;
  company: string;
  trade: string;
}

interface ImportModalProps {
  onClose: () => void;
  onImported: () => void;
}

export function ImportModal({ onClose, onImported }: ImportModalProps) {
  const addToast = useUI((s) => s.addToast);
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [parsed, setParsed] = useState<ParsedContact[]>([]);
  const [importing, setImporting] = useState(false);

  const handleFile = async (file: File) => {
    setUploading(true);
    try {
      const form = new FormData();
      form.append('file', file);
      const result = await apiUpload<{ contacts: ParsedContact[]; count: number }>(
        '/api/contacts/import',
        form
      );
      setParsed(result.contacts);
      addToast(`Found ${result.count} contacts`, 'success');
    } catch (err) {
      addToast(`Import failed: ${err}`, 'error');
    } finally {
      setUploading(false);
    }
  };

  // Contact Picker API — lets users tap contacts from their phone (Android Chrome).
  const canPickPhone =
    typeof navigator !== 'undefined' &&
    'contacts' in navigator &&
    typeof (navigator as { contacts?: { select?: unknown } }).contacts?.select === 'function';

  const pickFromPhone = async () => {
    try {
      const nav = navigator as unknown as {
        contacts: { select: (props: string[], opts: { multiple: boolean }) => Promise<Array<{ name?: string[]; email?: string[]; tel?: string[] }>> };
      };
      const selected = await nav.contacts.select(['name', 'email', 'tel'], { multiple: true });
      const mapped: ParsedContact[] = selected
        .map((c) => ({
          name: c.name?.[0] || '',
          email: c.email?.[0] || '',
          phone: c.tel?.[0] || '',
          company: '',
          trade: '',
        }))
        .filter((c) => c.name);
      if (mapped.length === 0) {
        addToast('No contacts selected', 'info');
        return;
      }
      setParsed(mapped);
      addToast(`Selected ${mapped.length} contact${mapped.length === 1 ? '' : 's'}`, 'success');
    } catch {
      addToast('Contact picker was cancelled or unavailable', 'info');
    }
  };

  const handleConfirm = async () => {
    setImporting(true);
    try {
      const result = await api<{ imported: number }>('/api/contacts/import/confirm', {
        method: 'POST',
        body: JSON.stringify({ contacts: parsed }),
      });
      addToast(`Imported ${result.imported} contacts`, 'success');
      onImported();
      onClose();
    } catch (err) {
      addToast(`Save failed: ${err}`, 'error');
    } finally {
      setImporting(false);
    }
  };

  const removeContact = (index: number) => {
    setParsed((p) => p.filter((_, i) => i !== index));
  };

  const updateContact = (index: number, field: keyof ParsedContact, value: string) => {
    setParsed((p) => p.map((c, i) => (i === index ? { ...c, [field]: value } : c)));
  };

  const fieldCls =
    'text-xs text-[var(--text-2)] bg-transparent focus:outline-none focus-visible:border-b focus-visible:border-[var(--accent)] placeholder:text-[var(--text-4)]';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="flex max-h-[92dvh] w-full flex-col rounded-t-[20px] border border-[var(--border)] bg-[var(--card)] shadow-2xl sm:max-w-lg sm:rounded-[20px]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b border-[var(--border)] px-4 py-3.5 sm:px-5">
          <div>
            <h3 className="text-[17px] font-bold tracking-[-0.01em] text-[var(--text)]">
              Import Contacts
            </h3>
            <p className="mt-0.5 text-xs text-[var(--text-2)]">
              Upload a file to bulk-import contacts
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close import dialog"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[10px] border border-[var(--border)] text-[var(--text-2)] transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)]"
          >
            <X size={20} strokeWidth={2} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {parsed.length === 0 ? (
            <>
              <div
                className="cursor-pointer rounded-[14px] border-[1.5px] border-dashed border-[var(--border-2)] bg-[var(--card)] p-8 text-center transition-colors hover:border-[var(--accent)] hover:bg-[var(--accent-tint)]"
                onClick={() => fileRef.current?.click()}
                role="button"
                tabIndex={uploading ? -1 : 0}
                aria-disabled={uploading}
                aria-label="Choose contacts file"
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    fileRef.current?.click();
                  }
                }}
              >
                {uploading ? (
                  <div>
                    <Loader2
                      size={32}
                      className="animate-spin mx-auto mb-3 text-[var(--accent)]"
                      strokeWidth={2}
                    />
                    <p className="text-sm text-[var(--text-2)] font-semibold">Reading file…</p>
                  </div>
                ) : (
                  <>
                    <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-[14px] bg-[var(--accent-tint)] text-[var(--accent)]">
                      <Upload size={22} strokeWidth={2} />
                    </div>
                    <p className="mb-1 text-base font-semibold tracking-[-0.01em] text-[var(--text)]">
                      Tap to select file
                    </p>
                    <p className="text-xs text-[var(--text-3)]">PDF · Excel · CSV · phone contacts (.vcf)</p>
                  </>
                )}
              </div>
              <input
                ref={fileRef}
                type="file"
                accept=".pdf,.vcf,.csv,.tsv,.txt,.xlsx,.xlsm"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleFile(f);
                }}
              />

              {canPickPhone && (
                <button
                  onClick={pickFromPhone}
                  className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-[var(--accent)] py-2.5 text-sm font-semibold text-[var(--accent)] transition-colors hover:bg-[var(--accent-tint)]"
                >
                  <Smartphone size={16} strokeWidth={2.5} />
                  Pick from my phone
                </button>
              )}

              <div className="app-card !p-4 space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-[var(--text-2)]">
                  Quick ways to get contacts here
                </p>
                <div className="space-y-1.5 text-xs text-[var(--text-2)] leading-relaxed">
                  <p>
                    <strong className="text-[var(--text)]">From your phone:</strong> Open a contact → Share →
                    Save as .vcf → Upload here. Multiple contacts can go in one file.
                  </p>
                  <p>
                    <strong className="text-[var(--text)]">From Outlook:</strong> Select contacts → Export to
                    CSV → Upload here.
                  </p>
                  <p>
                    <strong className="text-[var(--text)]">From a spreadsheet:</strong> Columns should include
                    Name, Email, Phone, Company, Trade → Save as .xlsx or .csv → Upload.
                  </p>
                </div>
              </div>
            </>
          ) : (
            <>
              <p className="text-sm font-bold text-[var(--text)]">
                <span className="font-mono text-[var(--accent)]">{parsed.length}</span> contacts ready to
                import
              </p>
              <div className="space-y-2 max-h-[50vh] overflow-y-auto">
                {parsed.map((c, i) => (
                  <div key={i} className="bg-[var(--card-2)] border border-[var(--border)] rounded-lg p-3 relative">
                    <button
                      onClick={() => removeContact(i)}
                      className="absolute top-2 right-2 text-[var(--text-4)] hover:text-[var(--red)]"
                    >
                      <X size={14} strokeWidth={2} />
                    </button>
                    <input
                      className="text-sm font-bold text-[var(--text)] bg-transparent w-full focus:outline-none focus-visible:border-b focus-visible:border-[var(--accent)]"
                      value={c.name}
                      onChange={(e) => updateContact(i, 'name', e.target.value)}
                    />
                    <div className="grid grid-cols-2 gap-1 mt-1.5">
                      <input
                        className={fieldCls}
                        value={c.email}
                        onChange={(e) => updateContact(i, 'email', e.target.value)}
                        placeholder="email"
                      />
                      <input
                        className={fieldCls}
                        value={c.phone}
                        onChange={(e) => updateContact(i, 'phone', e.target.value)}
                        placeholder="phone"
                      />
                      <input
                        className={fieldCls}
                        value={c.company}
                        onChange={(e) => updateContact(i, 'company', e.target.value)}
                        placeholder="company"
                      />
                      <input
                        className={fieldCls}
                        value={c.trade}
                        onChange={(e) => updateContact(i, 'trade', e.target.value)}
                        placeholder="trade"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>

        <div className="space-y-2 border-t border-[var(--border)] px-5 pb-[max(20px,env(safe-area-inset-bottom))] pt-3 sm:p-5 sm:pt-3">
          {parsed.length > 0 ? (
            <div className="flex gap-2">
              <button onClick={() => setParsed([])} className="app-btn-ghost flex-1">
                Back
              </button>
              <button
                onClick={handleConfirm}
                disabled={importing || parsed.length === 0}
                className="app-btn-primary flex-1 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {importing ? 'Importing…' : `Import ${parsed.length}`}
              </button>
            </div>
          ) : (
            <button onClick={onClose} className="app-btn-ghost w-full">
              Cancel
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
