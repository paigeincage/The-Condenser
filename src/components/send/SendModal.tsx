import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Mail,
  MessageCircle,
  Share2,
  X,
} from 'lucide-react';
import { listContacts } from '../../api/contacts';
import { useDialogFocus } from '../../hooks/useDialogFocus';
import { useProfile } from '../../hooks/useProfile';
import {
  copyToClipboard,
  downloadAsFile,
  nativeShare,
  sendEmail,
  sendText,
} from '../../services/communication';
import { useUI } from '../../stores/ui';
import type { Contact, PunchItem } from '../../types';

interface SendModalProps {
  items: PunchItem[];
  projectAddress: string;
  onClose: () => void;
}

type Channel = 'email' | 'text';
type SendStep = 'recipient' | 'preview';

function fillTemplate(text: string, vars: Record<string, string>): string {
  return text.replace(/\{(\w+)\}/g, (_, key: string) => vars[key] ?? `{${key}}`);
}

function formatItems(items: PunchItem[]): string[] {
  return items.map((item, index) => {
    const location = item.location ? ` — ${item.location}` : '';
    const priority = item.priority !== 'normal' ? ` · ${item.priority.toUpperCase()}` : '';
    const note = item.notes ? `\n   Note: ${item.notes}` : '';
    return `${index + 1}. ${item.text}${location}${priority}${note}`;
  });
}

function contactInitials(name: string): string {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .map((part) => part[0])
      .join('')
      .slice(0, 2)
      .toUpperCase() || '?'
  );
}

function preferredChannel(
  contact: Contact | null,
  fallback: 'email' | 'text' | 'both',
): Channel {
  const preferred = contact?.preferredChannel;
  if (preferred === 'email' && contact?.email) return 'email';
  if (preferred === 'text' && contact?.phone) return 'text';

  if (preferred === 'both') {
    if (fallback === 'email' && contact?.email) return 'email';
    if (fallback === 'text' && contact?.phone) return 'text';
  }

  if (contact?.phone) return 'text';
  if (contact?.email) return 'email';
  return fallback === 'email' ? 'email' : 'text';
}

export function SendModal({ items, projectAddress, onClose }: SendModalProps) {
  const addToast = useUI((state) => state.addToast);
  const profile = useProfile();
  const [contacts, setContacts] = useState<Contact[]>([]);
  const trades = useMemo(
    () => [...new Set(items.map((item) => item.trade || 'Uncategorized'))].sort(),
    [items],
  );
  const [selectedTrade, setSelectedTrade] = useState(() => trades[0] || '');
  const [selectedContactId, setSelectedContactId] = useState('');
  const [manualMode, setManualMode] = useState(false);
  const [manualEmail, setManualEmail] = useState('');
  const [manualPhone, setManualPhone] = useState('');
  const [channel, setChannel] = useState<Channel>(
    profile.defaultSendPreference === 'email' ? 'email' : 'text',
  );
  const [step, setStep] = useState<SendStep>('recipient');
  const [messageDraft, setMessageDraft] = useState('');
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useDialogFocus<HTMLDivElement>({
    onClose,
    initialFocusRef: closeButtonRef,
  });

  useEffect(() => {
    listContacts()
      .then((response) => setContacts(response.contacts))
      .catch(() => {});
  }, []);

  const tradeItems = useMemo(
    () => items.filter((item) => (item.trade || 'Uncategorized') === selectedTrade),
    [items, selectedTrade],
  );
  const selectedContact = useMemo(
    () =>
      manualMode || !selectedTrade
        ? null
        : contacts.find((contact) => contact.id === selectedContactId) ??
          contacts.find(
            (contact) => contact.trade.toLowerCase() === selectedTrade.toLowerCase(),
          ) ??
          null,
    [contacts, manualMode, selectedContactId, selectedTrade],
  );

  useEffect(() => {
    if (!manualMode) {
      setChannel(
        preferredChannel(selectedContact, profile.defaultSendPreference),
      );
    }
  }, [manualMode, profile.defaultSendPreference, selectedContact]);

  const recipientEmail = manualMode
    ? manualEmail.trim()
    : selectedContact?.email.trim() ?? '';
  const recipientPhone = manualMode
    ? manualPhone.trim()
    : selectedContact?.phone.trim() ?? '';
  const recipientName = selectedContact?.name.trim() || selectedTrade || 'there';
  const recipientDetail = manualMode
    ? channel === 'text'
      ? recipientPhone || 'Enter a mobile number'
      : recipientEmail || 'Enter an email address'
    : [
        selectedContact?.company,
        channel === 'text' ? recipientPhone : recipientEmail,
      ]
        .filter(Boolean)
        .join(' · ');

  const templateVars = useMemo(
    () => ({
      project: projectAddress,
      address: projectAddress,
      trade: selectedTrade,
      first_name: recipientName.split(/\s+/)[0] || selectedTrade,
      signoff: profile.signOff || profile.firstName || '',
    }),
    [
      profile.firstName,
      profile.signOff,
      projectAddress,
      recipientName,
      selectedTrade,
    ],
  );
  const subject = useMemo(
    () => fillTemplate(profile.emailSubject, templateVars),
    [profile.emailSubject, templateVars],
  );
  const generatedMessage = useMemo(() => {
    const itemLines = formatItems(tradeItems);
    if (channel === 'email') {
      return [
        fillTemplate(profile.emailIntro, templateVars),
        '',
        ...itemLines,
        '',
        fillTemplate(profile.emailSignOff, templateVars),
      ]
        .filter((line, index, all) => line || (index > 0 && all[index - 1]))
        .join('\n')
        .trim();
    }

    return [
      fillTemplate(profile.textIntro, templateVars),
      ...itemLines,
      fillTemplate(profile.textSignOff, templateVars),
    ]
      .filter(Boolean)
      .join('\n')
      .trim();
  }, [
    channel,
    profile.emailIntro,
    profile.emailSignOff,
    profile.textIntro,
    profile.textSignOff,
    templateVars,
    tradeItems,
  ]);

  useEffect(() => {
    setMessageDraft(generatedMessage);
  }, [generatedMessage]);

  const canContinue =
    !!selectedTrade &&
    tradeItems.length > 0 &&
    (channel === 'text' ? !!recipientPhone : !!recipientEmail);

  const openHandoff = () => {
    if (!canContinue) {
      addToast(
        channel === 'text'
          ? 'Choose a contact with a phone number or enter one manually'
          : 'Choose a contact with an email address or enter one manually',
        'error',
      );
      return;
    }

    if (channel === 'text') {
      sendText(recipientPhone, messageDraft);
      addToast('Opening your text app — review and send there', 'success');
    } else {
      sendEmail(recipientEmail, subject, messageDraft);
      addToast('Opening your email app — review and send there', 'success');
    }
  };

  const handleCopy = async () => {
    const ok = await copyToClipboard(messageDraft);
    addToast(ok ? 'Copied to clipboard' : 'Copy failed', ok ? 'success' : 'error');
  };

  const handleDownload = () => {
    const safeTrade = selectedTrade
      .replace(/[^a-zA-Z0-9]/g, '-')
      .toLowerCase();
    downloadAsFile(
      messageDraft,
      `punch-list-${safeTrade}-${new Date().toISOString().slice(0, 10)}.txt`,
    );
    addToast('Downloaded', 'success');
  };

  const handleShare = async () => {
    const ok = await nativeShare(subject, messageDraft);
    if (!ok) await handleCopy();
  };

  const chooseTrade = (trade: string) => {
    setSelectedTrade(trade);
    setSelectedContactId('');
    setManualMode(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="send-modal-title"
        tabIndex={-1}
        className="flex max-h-[94dvh] w-full flex-col overflow-hidden rounded-t-[20px] border border-[var(--border)] bg-[var(--bg)] shadow-2xl sm:max-w-lg sm:rounded-[20px]"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="border-b border-[var(--border)] bg-[var(--card)] px-4 pb-3 pt-3.5 sm:px-5">
          <div className="flex items-center gap-3">
            <button
              ref={closeButtonRef}
              type="button"
              onClick={onClose}
              aria-label="Close send dialog"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] border border-[var(--border)] text-[var(--text-2)] transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)]"
            >
              <X size={18} strokeWidth={2} />
            </button>
            <div className="min-w-0 flex-1">
              <h3
                id="send-modal-title"
                className="truncate text-[1.0625rem] font-bold tracking-[-0.01em] text-[var(--text)]"
              >
                Send punch list
              </h3>
              <p className="mt-0.5 truncate text-xs text-[var(--text-2)]">
                {projectAddress}
                {selectedTrade ? ` · ${selectedTrade}` : ''}
                {tradeItems.length
                  ? ` · ${tradeItems.length} item${tradeItems.length === 1 ? '' : 's'}`
                  : ''}
              </p>
            </div>
          </div>
          <div
            className="mt-3 flex gap-1.5"
            aria-label={step === 'recipient' ? 'Step 1 of 3' : 'Step 2 of 3'}
          >
            <span className="h-1 flex-1 rounded-full bg-[var(--accent)]" />
            <span
              className={`h-1 flex-1 rounded-full ${
                step === 'preview' ? 'bg-[var(--accent)]' : 'bg-[var(--card-3)]'
              }`}
            />
            <span className="h-1 flex-1 rounded-full bg-[var(--card-3)]" />
          </div>
        </header>

        <div className="flex-1 overflow-y-auto p-4 sm:p-5">
          {step === 'recipient' ? (
            <div className="space-y-5">
              <section>
                <div className="mb-2 text-[0.6875rem] font-bold uppercase tracking-[0.08em] text-[var(--text-2)]">
                  Trade
                </div>
                <div
                  className="flex gap-2 overflow-x-auto pb-1"
                  role="group"
                  aria-label="Trade to send"
                >
                  {trades.map((trade) => {
                    const count = items.filter(
                      (item) => (item.trade || 'Uncategorized') === trade,
                    ).length;
                    const active = selectedTrade === trade;
                    return (
                      <button
                        key={trade}
                        type="button"
                        onClick={() => chooseTrade(trade)}
                        aria-pressed={active}
                        className={`min-h-11 shrink-0 rounded-full border px-3.5 text-xs font-semibold transition-colors ${
                          active
                            ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                            : 'border-[var(--border)] bg-[var(--card)] text-[var(--text-2)] hover:border-[var(--accent)]'
                        }`}
                      >
                        {trade}
                        <span className="ml-1.5 font-mono text-[0.625rem] opacity-70">
                          {count}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>

              <section>
                <div className="mb-2 text-[0.6875rem] font-bold uppercase tracking-[0.08em] text-[var(--text-2)]">
                  To
                </div>

                {manualMode ? (
                  <div className="space-y-2 rounded-[14px] border border-[var(--border)] bg-[var(--card)] p-3.5 shadow-sm">
                    <p className="text-sm font-semibold text-[var(--text)]">
                      Someone else
                    </p>
                    <label htmlFor="send-recipient-email" className="sr-only">
                      Recipient email address
                    </label>
                    <input
                      id="send-recipient-email"
                      type="email"
                      value={manualEmail}
                      onChange={(event) => setManualEmail(event.target.value)}
                      placeholder="Email address"
                      className="min-h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 text-sm text-[var(--text)] outline-none placeholder:text-[var(--text-3)] focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-tint)]"
                    />
                    <label htmlFor="send-recipient-phone" className="sr-only">
                      Recipient mobile number
                    </label>
                    <input
                      id="send-recipient-phone"
                      type="tel"
                      value={manualPhone}
                      onChange={(event) => setManualPhone(event.target.value)}
                      placeholder="Mobile number"
                      className="min-h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 text-sm text-[var(--text)] outline-none placeholder:text-[var(--text-3)] focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-tint)]"
                    />
                  </div>
                ) : selectedContact ? (
                  <div className="flex items-center gap-3 rounded-[14px] border border-[var(--border)] bg-[var(--card)] p-3.5 shadow-sm">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--accent-tint)] text-[0.8125rem] font-bold text-[var(--accent)]">
                      {contactInitials(selectedContact.name)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[0.9375rem] font-semibold text-[var(--text)]">
                        {selectedContact.name}
                      </p>
                      <p className="mt-0.5 truncate text-xs text-[var(--text-2)]">
                        {[selectedContact.company, selectedContact.trade]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                    </div>
                    <span className="rounded-md bg-[var(--accent-tint)] px-2 py-1 text-[0.625rem] font-bold uppercase tracking-[0.06em] text-[var(--accent)]">
                      {selectedContact.preferredChannel}
                    </span>
                  </div>
                ) : (
                  <div className="rounded-[14px] border border-[var(--border)] bg-[var(--card)] p-3.5">
                    <p className="text-sm font-semibold text-[var(--text)]">
                      No contact matched for {selectedTrade}
                    </p>
                    <p className="mt-1 text-xs leading-5 text-[var(--text-2)]">
                      Choose a saved contact or enter a recipient manually.
                    </p>
                  </div>
                )}

                <label htmlFor="send-recipient-contact" className="sr-only">
                  Recipient contact
                </label>
                <select
                  id="send-recipient-contact"
                  className="mt-2 min-h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--card)] px-3.5 text-sm text-[var(--text)] outline-none focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-tint)]"
                  value={manualMode ? '__manual__' : selectedContact?.id || ''}
                  onChange={(event) => {
                    if (event.target.value === '__manual__') {
                      setManualMode(true);
                      setSelectedContactId('');
                      return;
                    }
                    setManualMode(false);
                    setSelectedContactId(event.target.value);
                  }}
                >
                  <option value="">Choose a contact…</option>
                  {contacts.map((contact) => (
                    <option key={contact.id} value={contact.id}>
                      {contact.name} — {contact.trade || 'No trade'}
                    </option>
                  ))}
                  <option value="__manual__">Someone else (enter manually)…</option>
                </select>
              </section>

              <section>
                <div className="mb-2 text-[0.6875rem] font-bold uppercase tracking-[0.08em] text-[var(--text-2)]">
                  Channel
                </div>
                <div
                  className="flex overflow-hidden rounded-[10px] border border-[var(--border)] bg-[var(--card)]"
                  role="group"
                  aria-label="Handoff channel"
                >
                  {(['text', 'email'] as const).map((option) => (
                    <button
                      key={option}
                      type="button"
                      onClick={() => setChannel(option)}
                      aria-pressed={channel === option}
                      className={`min-h-11 flex-1 border-l border-[var(--border)] text-xs font-semibold capitalize first:border-l-0 ${
                        channel === option
                          ? 'bg-[var(--accent)] text-white'
                          : 'text-[var(--text-2)] hover:bg-[var(--card-2)]'
                      }`}
                    >
                      {option}
                    </button>
                  ))}
                </div>
                <p className="mt-2 text-xs text-[var(--text-2)]">
                  {channel === 'text'
                    ? recipientPhone || 'A mobile number is required for text.'
                    : recipientEmail || 'An email address is required for email.'}
                </p>
              </section>
            </div>
          ) : (
            <div className="space-y-5">
              <section>
                <div className="mb-2 text-[0.6875rem] font-bold uppercase tracking-[0.08em] text-[var(--text-2)]">
                  To
                </div>
                <div className="flex items-center gap-3 rounded-[14px] border-[1.5px] border-[var(--accent)] bg-[var(--card)] p-3.5 shadow-sm">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--accent-tint)] text-[0.8125rem] font-bold text-[var(--accent)]">
                    {contactInitials(recipientName)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[0.9375rem] font-semibold text-[var(--text)]">
                      {selectedContact?.name || 'Manual recipient'}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-[var(--text-2)]">
                      via {channel === 'text' ? 'Text' : 'Email'}
                      {recipientDetail ? ` · ${recipientDetail}` : ''}
                    </p>
                  </div>
                  <span className="flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-white">
                    <Check size={11} strokeWidth={3} />
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setStep('recipient')}
                  className="mt-2 min-h-11 px-0.5 text-xs font-semibold text-[var(--accent)]"
                >
                  Change partner or channel
                </button>
              </section>

              <section>
                <div className="mb-2 text-[0.6875rem] font-bold uppercase tracking-[0.08em] text-[var(--text-2)]">
                  Message preview
                </div>
                <div className="overflow-hidden rounded-[14px] border border-[var(--border)] bg-[var(--card)] shadow-sm">
                  <div className="flex items-center justify-between gap-3 border-b border-[var(--border)] px-4 py-3">
                    <div className="text-xs font-semibold text-[var(--text)]">
                      {channel === 'text' ? 'SMS' : 'EMAIL'} · {tradeItems.length}{' '}
                      item{tradeItems.length === 1 ? '' : 's'}
                    </div>
                    <div className="text-[0.6875rem] font-semibold text-[var(--accent)]">
                      Editable
                    </div>
                  </div>
                  {channel === 'email' && (
                    <div className="border-b border-[var(--border)] bg-[var(--card-2)] px-4 py-2.5 text-xs text-[var(--text-2)]">
                      Subject:{' '}
                      <span className="font-semibold text-[var(--text)]">
                        {subject}
                      </span>
                    </div>
                  )}
                  <textarea
                    value={messageDraft}
                    onChange={(event) => setMessageDraft(event.target.value)}
                    aria-label="Message preview"
                    rows={12}
                    className="block w-full resize-y bg-[var(--bg)] px-4 py-3.5 font-mono text-xs leading-5 text-[var(--text)] outline-none focus:bg-[var(--card)]"
                  />
                </div>
              </section>

              <section>
                <div className="mb-2 text-[0.6875rem] font-bold uppercase tracking-[0.08em] text-[var(--text-2)]">
                  Browser handoff
                </div>
                <div className="rounded-[12px] border border-[var(--border)] bg-[var(--card)] px-3.5 py-3">
                  <p className="text-sm font-semibold text-[var(--text)]">
                    Opens your {channel === 'text' ? 'text app' : 'email composer'}
                  </p>
                  <p className="mt-1 text-xs leading-5 text-[var(--text-2)]">
                    Condenser prepares the recipient and message. You review and send it
                    from your device.
                  </p>
                </div>
              </section>

              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={handleCopy}
                  className="app-btn-ghost min-w-0 !px-2 text-xs"
                >
                  <Copy size={13} strokeWidth={2.5} />
                  Copy
                </button>
                <button
                  type="button"
                  onClick={handleDownload}
                  className="app-btn-ghost min-w-0 !px-2 text-xs"
                >
                  <Download size={13} strokeWidth={2.5} />
                  Save
                </button>
                <button
                  type="button"
                  onClick={handleShare}
                  className="app-btn-ghost min-w-0 !px-2 text-xs"
                >
                  <Share2 size={13} strokeWidth={2.5} />
                  Share
                </button>
              </div>
            </div>
          )}
        </div>

        <footer className="flex gap-2.5 border-t border-[var(--border)] bg-[var(--card)] px-4 pb-[max(16px,env(safe-area-inset-bottom))] pt-3 sm:px-5 sm:pb-5">
          {step === 'preview' && (
            <button
              type="button"
              onClick={() => setStep('recipient')}
              className="app-btn-ghost min-h-[52px] px-5"
            >
              Back
            </button>
          )}
          {step === 'recipient' ? (
            <button
              type="button"
              onClick={() => setStep('preview')}
              disabled={!canContinue}
              className="app-btn-primary min-h-[52px] flex-1 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Review message
            </button>
          ) : (
            <button
              type="button"
              onClick={openHandoff}
              disabled={!canContinue || !messageDraft.trim()}
              className="app-btn-primary min-h-[52px] flex-1 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {channel === 'text' ? (
                <MessageCircle size={16} strokeWidth={2.5} />
              ) : (
                <Mail size={16} strokeWidth={2.5} />
              )}
              Open {channel}
            </button>
          )}
        </footer>
      </div>
    </div>
  );
}
