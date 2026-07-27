import { useEffect, useMemo, useState } from 'react';
import { X, Mail, MessageCircle, Copy, Download, Share2 } from 'lucide-react';
import { listContacts } from '../../api/contacts';
import { sendEmail, sendText, copyToClipboard, downloadAsFile, nativeShare } from '../../services/communication';
import { useUI } from '../../stores/ui';
import type { PunchItem, Contact } from '../../types';

interface SendModalProps {
  items: PunchItem[];
  projectAddress: string;
  onClose: () => void;
}

function formatPunchList(items: PunchItem[], trade: string, address: string): string {
  const lines: string[] = [
    `PUNCH LIST — ${trade}`,
    `Project: ${address}`,
    `Date: ${new Date().toLocaleDateString()}`,
    `Items: ${items.length}`,
    '',
    '─'.repeat(40),
    '',
  ];
  items.forEach((item, i) => {
    const priority = item.priority !== 'normal' ? ` [${item.priority.toUpperCase()}]` : '';
    const location = item.location ? ` (${item.location})` : '';
    lines.push(`${i + 1}. ${item.text}${location}${priority}`);
    if (item.notes) lines.push(`   Note: ${item.notes}`);
  });
  lines.push('', '─'.repeat(40));
  lines.push('', 'Please confirm completion or reply with questions.');
  return lines.join('\n');
}

export function SendModal({ items, projectAddress, onClose }: SendModalProps) {
  const addToast = useUI((s) => s.addToast);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const trades = useMemo(
    () => [...new Set(items.map((i) => i.trade || 'Uncategorized'))].sort(),
    [items],
  );
  const [selectedTrade, setSelectedTrade] = useState<string>(() => trades[0] || '');
  const [selectedContactId, setSelectedContactId] = useState('');
  const [manualMode, setManualMode] = useState(false);
  const [manualEmail, setManualEmail] = useState('');
  const [manualPhone, setManualPhone] = useState('');

  useEffect(() => {
    listContacts().then((r) => setContacts(r.contacts)).catch(() => {});
  }, []);

  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [onClose]);

  const tradeItems = useMemo(
    () => items.filter((i) => (i.trade || 'Uncategorized') === selectedTrade),
    [items, selectedTrade],
  );
  const selectedContact = useMemo(
    () => manualMode || !selectedTrade
      ? null
      : contacts.find((contact) => contact.id === selectedContactId) ||
        contacts.find((contact) => contact.trade.toLowerCase() === selectedTrade.toLowerCase()) ||
        null,
    [contacts, manualMode, selectedContactId, selectedTrade],
  );
  const preview = useMemo(
    () => selectedTrade ? formatPunchList(tradeItems, selectedTrade, projectAddress) : '',
    [projectAddress, selectedTrade, tradeItems],
  );
  const subject = `Punch List — ${selectedTrade} — ${projectAddress}`;

  const recipientEmail = manualMode ? manualEmail.trim() : selectedContact?.email || '';
  const recipientPhone = manualMode ? manualPhone.trim() : selectedContact?.phone || '';

  const handleSendEmail = () => {
    if (manualMode && !recipientEmail) {
      addToast('Enter an email address for the recipient', 'error');
      return;
    }
    sendEmail(recipientEmail, subject, preview);
    addToast(`Opening email for ${selectedTrade}`, 'success');
  };
  const handleSendText = () => {
    if (!recipientPhone) {
      addToast('No phone number — pick a contact or enter one manually', 'error');
      return;
    }
    sendText(recipientPhone, preview);
    addToast(`Opening text for ${selectedTrade}`, 'success');
  };
  const handleCopy = async () => {
    const ok = await copyToClipboard(preview);
    addToast(ok ? 'Copied to clipboard' : 'Copy failed', ok ? 'success' : 'error');
  };
  const handleDownload = () => {
    const filename = `punch-list-${selectedTrade.replace(/[^a-zA-Z0-9]/g, '-').toLowerCase()}-${new Date().toISOString().slice(0, 10)}.txt`;
    downloadAsFile(preview, filename);
    addToast('Downloaded', 'success');
  };
  const handleShare = async () => {
    const ok = await nativeShare(subject, preview);
    if (!ok) handleCopy();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="send-modal-title"
        className="flex max-h-[92dvh] w-full flex-col rounded-t-[20px] border border-[var(--border)] bg-[var(--card)] shadow-2xl sm:max-w-lg sm:rounded-[20px]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b border-[var(--border)] px-4 py-3.5 sm:px-5">
          <div className="min-w-0">
            <h3 id="send-modal-title" className="truncate text-[17px] font-bold tracking-[-0.01em] text-[var(--text)]">
              Send Punch List
            </h3>
            <p className="mt-0.5 truncate text-xs text-[var(--text-2)]">
              {projectAddress}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close send dialog"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[10px] border border-[var(--border)] text-[var(--text-2)] transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)]"
          >
            <X size={20} strokeWidth={2} />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-4 sm:p-5">
          <div>
            <div className="mb-2 text-[11px] font-bold uppercase tracking-[0.08em] text-[var(--text-2)]">
              Select Trade
            </div>
            <div className="flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Trade to send">
              {trades.map((trade) => {
                const count = items.filter((i) => (i.trade || 'Uncategorized') === trade).length;
                const active = selectedTrade === trade;
                return (
                  <button
                    key={trade}
                    type="button"
                    onClick={() => {
                      setSelectedTrade(trade);
                      setSelectedContactId('');
                      setManualMode(false);
                    }}
                    aria-pressed={active}
                    className={`min-h-11 shrink-0 rounded-full border px-3.5 text-xs font-semibold transition-colors ${
                      active
                        ? 'bg-[var(--accent)] text-white border-[var(--accent)]'
                        : 'bg-[var(--card)] border-[var(--border)] text-[var(--text-2)] hover:border-[var(--accent)]'
                    }`}
                  >
                    {trade}
                    <span className="ml-1.5 font-mono text-[10px] opacity-70">{count}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="mb-2 text-[11px] font-bold uppercase tracking-[0.08em] text-[var(--text-2)]">
              Send To
            </div>
            {manualMode ? (
              <div className="space-y-2 rounded-[14px] border border-[var(--border)] bg-[var(--bg)] p-3.5">
                <p className="text-sm font-semibold text-[var(--text)]">Someone else</p>
                <input
                  type="email"
                  value={manualEmail}
                  onChange={(e) => setManualEmail(e.target.value)}
                  placeholder="Email address"
                  className="min-h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--card)] px-3.5 text-sm text-[var(--text)] outline-none placeholder:text-[var(--text-3)] focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-tint)]"
                />
                <input
                  type="tel"
                  value={manualPhone}
                  onChange={(e) => setManualPhone(e.target.value)}
                  placeholder="Phone number (for text)"
                  className="min-h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--card)] px-3.5 text-sm text-[var(--text)] outline-none placeholder:text-[var(--text-3)] focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-tint)]"
                />
              </div>
            ) : selectedContact ? (
              <div className="flex items-center justify-between gap-3 rounded-[14px] border border-[var(--border)] bg-[var(--card)] p-3.5 shadow-sm">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-[var(--text)]">{selectedContact.name}</p>
                  <p className="mt-0.5 truncate text-xs text-[var(--text-2)]">
                    {selectedContact.company}
                    {selectedContact.company && ' · '}
                    {selectedContact.preferredChannel === 'text' ? selectedContact.phone : selectedContact.email}
                  </p>
                </div>
                <span
                  className={`shrink-0 rounded-md border px-2 py-1 text-[10px] font-bold uppercase tracking-[0.06em] ${
                    selectedContact.preferredChannel === 'both'
                      ? 'bg-[var(--accent-tint)] text-[var(--accent)] border-[var(--accent-tint-2)]'
                      : selectedContact.preferredChannel === 'text'
                        ? 'bg-[var(--amber)]/10 text-[var(--amber)] border-[var(--amber)]/30'
                        : 'bg-[var(--card)] text-[var(--text-2)] border-[var(--border)]'
                  }`}
                >
                  {selectedContact.preferredChannel}
                </span>
              </div>
            ) : (
              <div className="rounded-[14px] border border-[var(--border)] bg-[var(--bg)] p-3.5">
                <p className="text-sm text-[var(--text-2)]">No contact matched for "{selectedTrade}"</p>
                <p className="mt-1 text-xs text-[var(--text-2)]">Pick a contact below or choose "Someone else" to enter a recipient.</p>
              </div>
            )}

            <select
              className="mt-2 min-h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 text-sm text-[var(--text)] outline-none focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-tint)]"
              value={manualMode ? '__manual__' : selectedContact?.id || ''}
              onChange={(e) => {
                if (e.target.value === '__manual__') {
                  setManualMode(true);
                  setSelectedContactId('');
                  return;
                }
                setManualMode(false);
                setSelectedContactId(e.target.value);
              }}
            >
              <option value="">Choose a different contact…</option>
              {contacts.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} — {c.trade || 'No trade'}
                </option>
              ))}
              <option value="__manual__">Someone else (enter manually)…</option>
            </select>
          </div>

          <div>
            <div className="mb-2 text-[11px] font-bold uppercase tracking-[0.08em] text-[var(--text-2)]">
              Preview <span className="font-mono">({tradeItems.length})</span>
            </div>
            <pre className="max-h-52 overflow-y-auto whitespace-pre-wrap rounded-[14px] border border-[var(--border)] bg-[var(--bg)] p-3.5 font-mono text-xs leading-relaxed text-[var(--text-2)]">
              {preview}
            </pre>
          </div>
        </div>

        <div className="space-y-2 border-t border-[var(--border)] bg-[var(--card)] px-4 pb-[max(16px,env(safe-area-inset-bottom))] pt-3 sm:p-5 sm:pt-3">
          <div className="grid grid-cols-2 gap-2">
            <button onClick={handleSendEmail} className="app-btn-primary">
              <Mail size={16} strokeWidth={2.5} />
              Email
            </button>
            <button onClick={handleSendText} className="app-btn-primary">
              <MessageCircle size={16} strokeWidth={2.5} />
              Text
            </button>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <button
              onClick={handleCopy}
              className="app-btn-ghost min-w-0 flex-col !gap-1 !px-1.5 !py-2 text-xs leading-tight"
            >
              <Copy size={12} strokeWidth={2.5} />
              Copy
            </button>
            <button
              onClick={handleDownload}
              className="app-btn-ghost min-w-0 flex-col !gap-1 !px-1.5 !py-2 text-xs leading-tight"
            >
              <Download size={12} strokeWidth={2.5} />
              Download
            </button>
            <button
              onClick={handleShare}
              className="app-btn-ghost min-w-0 flex-col !gap-1 !px-1.5 !py-2 text-xs leading-tight"
            >
              <Share2 size={12} strokeWidth={2.5} />
              Share
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
