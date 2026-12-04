import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  Check,
  Copy,
  Download,
  FileDown,
  Image as ImageIcon,
  Mail,
  MessageCircle,
  Printer,
  Share2,
  X,
} from 'lucide-react';
import { listContacts } from '../../api/contacts';
import { createCommunication } from '../../api/communications';
import { getItemPhotoContent, listItemPhotos } from '../../api/item-photos';
import { listTemplates } from '../../api/templates';
import { useDialogFocus } from '../../hooks/useDialogFocus';
import { useProfile } from '../../hooks/useProfile';
import {
  copyToClipboard,
  downloadAsFile,
  nativeShare,
  printPunchReport,
  sendEmail,
  sendText,
} from '../../services/communication';
import { generatePunchListPdf } from '../../services/pdfExport';
import { useUI } from '../../stores/ui';
import type { CommunicationLog, Contact, PunchItem, Template } from '../../types';

interface SendModalProps {
  items: PunchItem[];
  projectId?: string;
  projectAddress: string;
  initialTrade?: string;
  initialKind?: 'scope' | 'eta_request';
  onSent?: () => void;
  onClose: () => void;
}

type Channel = 'email' | 'text';
type SendStep = 'recipient' | 'preview';
type SendKind = 'scope' | 'eta_request';

interface SelectablePhoto {
  id: string;
  itemId: string;
  itemText: string;
  dataUrl: string;
  name: string;
}

function fillTemplate(text: string, vars: Record<string, string>): string {
  return text.replace(/\{(\w+)\}/g, (_, key: string) => vars[key] ?? `{${key}}`);
}

function formatItems(items: PunchItem[]): string[] {
  return items.map((item, index) => {
    const location = item.location ? ` — ${item.location}` : '';
    const due = item.dueDate ? ` (Due ${item.dueDate})` : '';
    const priority = item.priority !== 'normal' ? ` · ${item.priority.toUpperCase()}` : '';
    const note = item.notes ? `\n   Note: ${item.notes}` : '';
    return `${index + 1}. ${item.text}${location}${due}${priority}${note}`;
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

function isQuietHoursNow(enabled: boolean, start: string, end: string): boolean {
  if (!enabled || !start || !end) return false;
  const toMin = (hhmm: string) => {
    const [h, m] = hhmm.split(':').map(Number);
    return (h || 0) * 60 + (m || 0);
  };
  const now = new Date();
  const cur = now.getHours() * 60 + now.getMinutes();
  const s = toMin(start);
  const e = toMin(end);
  return s > e ? cur >= s || cur < e : cur >= s && cur < e;
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

export function SendModal({
  items,
  projectId,
  projectAddress,
  initialTrade,
  initialKind = 'scope',
  onSent,
  onClose,
}: SendModalProps) {
  const addToast = useUI((state) => state.addToast);
  const profile = useProfile();
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [templates, setTemplates] = useState<Template[]>([]);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>('');
  const [kind, setKind] = useState<SendKind>(initialKind);

  const trades = useMemo(
    () => [...new Set(items.map((item) => item.trade || 'Uncategorized'))].sort(),
    [items],
  );
  const [selectedTrade, setSelectedTrade] = useState(() =>
    initialTrade && trades.includes(initialTrade) ? initialTrade : trades[0] || '',
  );
  const [selectedContactId, setSelectedContactId] = useState('');
  const [manualMode, setManualMode] = useState(false);
  const [manualEmail, setManualEmail] = useState('');
  const [manualPhone, setManualPhone] = useState('');
  const [channel, setChannel] = useState<Channel>(
    profile.defaultSendPreference === 'email' ? 'email' : 'text',
  );
  const [step, setStep] = useState<SendStep>('recipient');
  const [messageDraft, setMessageDraft] = useState('');
  const [subjectDraft, setSubjectDraft] = useState('');

  // Photo selection state for PDF & Print reports
  const [availablePhotos, setAvailablePhotos] = useState<SelectablePhoto[]>([]);
  const [selectedPhotoIds, setSelectedPhotoIds] = useState<Set<string>>(new Set());
  const [loadingPhotos, setLoadingPhotos] = useState(false);

  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useDialogFocus<HTMLDivElement>({
    onClose,
    initialFocusRef: closeButtonRef,
  });

  useEffect(() => {
    listContacts()
      .then((response) => setContacts(response.contacts))
      .catch(() => {});
    listTemplates()
      .then((response) => setTemplates(response.templates))
      .catch(() => {});
  }, []);

  const tradeItems = useMemo(
    () => items.filter((item) => (item.trade || 'Uncategorized') === selectedTrade),
    [items, selectedTrade],
  );

  // Load persisted photos for trade items so user can pick photos to include in PDF/Print
  useEffect(() => {
    let cancelled = false;
    setLoadingPhotos(true);

    const load = async () => {
      const collected: SelectablePhoto[] = [];
      for (const item of tradeItems.slice(0, 20)) {
        try {
          const { photos } = await listItemPhotos(item.id);
          for (const p of photos.slice(0, 4)) {
            const blob = await getItemPhotoContent(p);
            const dataUrl = await blobToDataUrl(blob);
            collected.push({
              id: p.id,
              itemId: item.id,
              itemText: item.text,
              dataUrl,
              name: p.originalName || 'Photo',
            });
          }
        } catch {
          // Ignore individual missing photo files
        }
      }
      if (!cancelled) {
        setAvailablePhotos(collected);
        setSelectedPhotoIds(new Set(collected.map((p) => p.id)));
        setLoadingPhotos(false);
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [tradeItems]);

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
      setChannel(preferredChannel(selectedContact, profile.defaultSendPreference));
    }
  }, [manualMode, profile.defaultSendPreference, selectedContact]);

  const matchingTemplates = useMemo(
    () =>
      templates.filter(
        (t) => t.type === channel && ((t.kind || 'scope') === kind || !t.kind),
      ),
    [templates, channel, kind],
  );

  const activeTemplate = useMemo(() => {
    if (selectedTemplateId) {
      const exact = templates.find((t) => t.id === selectedTemplateId);
      if (exact) return exact;
    }
    return (
      matchingTemplates.find((t) => t.isDefault) ??
      matchingTemplates[0] ??
      null
    );
  }, [matchingTemplates, selectedTemplateId, templates]);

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
    : [selectedContact?.company, channel === 'text' ? recipientPhone : recipientEmail]
        .filter(Boolean)
        .join(' · ');

  const templateVars = useMemo(() => {
    const itemLines = formatItems(tradeItems).join('\n');
    return {
      project: projectAddress,
      site: projectAddress,
      address: projectAddress,
      trade: selectedTrade,
      first_name: recipientName.split(/\s+/)[0] || selectedTrade,
      signoff: profile.signOff || profile.firstName || 'CM',
      items: itemLines,
    };
  }, [
    profile.firstName,
    profile.signOff,
    projectAddress,
    recipientName,
    selectedTrade,
    tradeItems,
  ]);

  const generatedSubject = useMemo(() => {
    if (activeTemplate?.subject) {
      return fillTemplate(activeTemplate.subject, templateVars);
    }
    if (kind === 'eta_request') {
      return `ETA requested — ${selectedTrade} at ${projectAddress}`;
    }
    return fillTemplate(profile.emailSubject, templateVars);
  }, [activeTemplate, kind, profile.emailSubject, projectAddress, selectedTrade, templateVars]);

  const generatedMessage = useMemo(() => {
    if (activeTemplate?.body) {
      const rendered = fillTemplate(activeTemplate.body, templateVars);
      if (activeTemplate.body.includes('{items}')) return rendered.trim();
      return `${rendered}\n\n${templateVars.items}`.trim();
    }

    const itemLines = formatItems(tradeItems);
    if (kind === 'eta_request') {
      return [
        `Hi ${templateVars.first_name}, please reply with your expected completion date (ETA) for these ${selectedTrade} items at ${projectAddress}:`,
        '',
        ...itemLines,
        '',
        `Thanks, ${templateVars.signoff}`,
      ].join('\n');
    }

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
    activeTemplate,
    channel,
    kind,
    profile.emailIntro,
    profile.emailSignOff,
    profile.textIntro,
    profile.textSignOff,
    projectAddress,
    selectedTrade,
    templateVars,
    tradeItems,
  ]);

  useEffect(() => {
    setMessageDraft(generatedMessage);
    setSubjectDraft(generatedSubject);
  }, [generatedMessage, generatedSubject]);

  const quietHoursActive = isQuietHoursNow(
    profile.quietHoursEnabled,
    profile.quietHoursStart,
    profile.quietHoursEnd,
  );

  const canContinue =
    !!selectedTrade &&
    tradeItems.length > 0 &&
    (channel === 'text' ? !!recipientPhone : !!recipientEmail);

  const selectedPhotosByItem = useMemo(() => {
    const map: Record<string, string[]> = {};
    for (const p of availablePhotos) {
      if (!selectedPhotoIds.has(p.id)) continue;
      (map[p.itemId] ||= []).push(p.dataUrl);
    }
    return map;
  }, [availablePhotos, selectedPhotoIds]);

  const logOutbound = async (outChannel: CommunicationLog['channel']) => {
    const resolvedProjectId = projectId || tradeItems[0]?.projectId || null;
    try {
      await createCommunication({
        projectId: resolvedProjectId,
        trade: selectedTrade,
        recipientName: selectedContact?.name || (manualMode ? 'Manual recipient' : selectedTrade),
        recipientAddress: channel === 'text' ? recipientPhone : recipientEmail,
        channel: outChannel,
        kind,
        subject: subjectDraft,
        body: messageDraft,
        itemIds: tradeItems.map((i) => i.id),
        photoIds: [...selectedPhotoIds],
      });
      onSent?.();
    } catch {
      // Never block native handoff if logging fails offline
    }
  };

  const openHandoff = async () => {
    if (!canContinue) {
      addToast(
        channel === 'text'
          ? 'Choose a contact with a phone number or enter one manually'
          : 'Choose a contact with an email address or enter one manually',
        'error',
      );
      return;
    }

    await logOutbound(channel);

    if (channel === 'text') {
      sendText(recipientPhone, messageDraft);
      addToast(
        kind === 'eta_request'
          ? 'ETA request logged — opening your text app'
          : 'Scope logged — opening your text app',
        'success',
      );
    } else {
      sendEmail(recipientEmail, subjectDraft, messageDraft);
      addToast(
        kind === 'eta_request'
          ? 'ETA request logged — opening your email app'
          : 'Scope logged — opening your email app',
        'success',
      );
    }
  };

  const handleCopy = async () => {
    const ok = await copyToClipboard(messageDraft);
    if (ok) await logOutbound('copy');
    addToast(ok ? 'Copied & logged to comm history' : 'Copy failed', ok ? 'success' : 'error');
  };

  const handleDownloadTxt = async () => {
    const safeTrade = selectedTrade.replace(/[^a-zA-Z0-9]/g, '-').toLowerCase();
    downloadAsFile(
      messageDraft,
      `punch-list-${safeTrade}-${new Date().toISOString().slice(0, 10)}.txt`,
    );
    await logOutbound('copy');
    addToast('Saved .txt scope', 'success');
  };

  const handleExportPdf = async () => {
    const file = generatePunchListPdf({
      siteAddress: projectAddress,
      subtitle: `${selectedTrade} · ${kind === 'eta_request' ? 'ETA Request' : 'Trade Scope'}`,
      companyName: profile.companyName || 'The Condenser · BuildCore',
      preparedBy: [profile.firstName, profile.lastName].filter(Boolean).join(' '),
      items: tradeItems,
      photoDataUrls: selectedPhotosByItem,
    });
    await logOutbound('pdf');
    addToast(`PDF exported (${file})`, 'success');
  };

  const handlePrint = async () => {
    const ok = printPunchReport({
      siteAddress: projectAddress,
      subtitle: `${selectedTrade} · ${kind === 'eta_request' ? 'ETA Request' : 'Trade Scope'}`,
      companyName: profile.companyName || 'The Condenser · BuildCore',
      preparedBy: [profile.firstName, profile.lastName].filter(Boolean).join(' '),
      items: tradeItems,
      photoDataUrls: selectedPhotosByItem,
    });
    if (ok) {
      await logOutbound('print');
      addToast('Print preview opened & logged', 'success');
    } else {
      addToast('Allow popups to open the print view', 'error');
    }
  };

  const handleShare = async () => {
    const ok = await nativeShare(subjectDraft, messageDraft);
    if (ok) {
      await logOutbound('share');
      addToast('Shared & logged', 'success');
    } else {
      await handleCopy();
    }
  };

  const togglePhoto = (photoId: string) => {
    setSelectedPhotoIds((prev) => {
      const next = new Set(prev);
      if (next.has(photoId)) next.delete(photoId);
      else next.add(photoId);
      return next;
    });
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
                {kind === 'eta_request' ? 'Request Trade ETA' : 'Send Trade Scope'}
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

          {/* Scope vs ETA Request switcher */}
          <div className="mt-3 flex overflow-hidden rounded-[10px] border border-[var(--border)] bg-[var(--bg)]">
            <button
              type="button"
              onClick={() => {
                setKind('scope');
                setSelectedTemplateId('');
              }}
              className={`min-h-9 flex-1 text-xs font-semibold transition-colors ${
                kind === 'scope'
                  ? 'bg-[var(--accent)] text-white'
                  : 'text-[var(--text-2)] hover:bg-[var(--card-2)]'
              }`}
            >
              Punch Scope
            </button>
            <button
              type="button"
              onClick={() => {
                setKind('eta_request');
                setSelectedTemplateId('');
              }}
              className={`flex min-h-9 flex-1 items-center justify-center gap-1.5 border-l border-[var(--border)] text-xs font-semibold transition-colors ${
                kind === 'eta_request'
                  ? 'bg-[var(--accent)] text-white'
                  : 'text-[var(--text-2)] hover:bg-[var(--card-2)]'
              }`}
            >
              <CalendarClock size={13} />
              Request ETA
            </button>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto p-4 sm:p-5">
          {quietHoursActive && (
            <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-[var(--amber)]/40 bg-[var(--status-wip-bg)] px-3.5 py-2.5 text-xs text-[var(--amber)]">
              <AlertTriangle size={15} className="mt-0.5 shrink-0" />
              <span>
                Quiet hours are active ({profile.quietHoursStart}–{profile.quietHoursEnd}).
                You can still prepare, copy, or export PDF now.
              </span>
            </div>
          )}

          {step === 'recipient' ? (
            <div className="space-y-5">
              <section>
                <div className="mb-2 text-[0.6875rem] font-bold uppercase tracking-[0.08em] text-[var(--text-2)]">
                  Trade
                </div>
                <div className="flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Trade to send">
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
                        <span className="ml-1.5 font-mono text-[0.625rem] opacity-70">{count}</span>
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
                    <p className="text-sm font-semibold text-[var(--text)]">Someone else</p>
                    <input
                      id="send-recipient-email"
                      type="email"
                      value={manualEmail}
                      onChange={(event) => setManualEmail(event.target.value)}
                      placeholder="Email address"
                      className="min-h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 text-sm text-[var(--text)] outline-none placeholder:text-[var(--text-3)] focus:border-[var(--accent)]"
                    />
                    <input
                      id="send-recipient-phone"
                      type="tel"
                      value={manualPhone}
                      onChange={(event) => setManualPhone(event.target.value)}
                      placeholder="Mobile number"
                      className="min-h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 text-sm text-[var(--text)] outline-none placeholder:text-[var(--text-3)] focus:border-[var(--accent)]"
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
                      Choose a saved contact or enter a recipient manually — or jump straight to PDF/Print.
                    </p>
                  </div>
                )}

                <select
                  id="send-recipient-contact"
                  className="mt-2 min-h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--card)] px-3.5 text-sm text-[var(--text)] outline-none focus:border-[var(--accent)]"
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
                <div className="flex overflow-hidden rounded-[10px] border border-[var(--border)] bg-[var(--card)]">
                  {(['text', 'email'] as const).map((option) => (
                    <button
                      key={option}
                      type="button"
                      onClick={() => {
                        setChannel(option);
                        setSelectedTemplateId('');
                      }}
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

              {/* Photo Selection for PDF / Print */}
              {(availablePhotos.length > 0 || loadingPhotos) && (
                <section>
                  <div className="mb-2 flex items-center justify-between">
                    <span className="flex items-center gap-1.5 text-[0.6875rem] font-bold uppercase tracking-[0.08em] text-[var(--text-2)]">
                      <ImageIcon size={13} />
                      Photos for PDF / Print ({selectedPhotoIds.size}/{availablePhotos.length})
                    </span>
                    {availablePhotos.length > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedPhotoIds(
                            selectedPhotoIds.size === availablePhotos.length
                              ? new Set()
                              : new Set(availablePhotos.map((p) => p.id)),
                          )
                        }
                        className="text-xs font-semibold text-[var(--accent)]"
                      >
                        {selectedPhotoIds.size === availablePhotos.length
                          ? 'Deselect all'
                          : 'Select all'}
                      </button>
                    )}
                  </div>
                  {loadingPhotos ? (
                    <p className="text-xs text-[var(--text-3)]">Loading item photos…</p>
                  ) : (
                    <div className="flex gap-2 overflow-x-auto pb-1">
                      {availablePhotos.map((p) => {
                        const checked = selectedPhotoIds.has(p.id);
                        return (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => togglePhoto(p.id)}
                            title={p.itemText}
                            className={`relative h-16 w-16 shrink-0 overflow-hidden rounded-xl border-2 transition-all ${
                              checked
                                ? 'border-[var(--accent)] opacity-100'
                                : 'border-[var(--border)] opacity-45'
                            }`}
                          >
                            <img src={p.dataUrl} alt={p.name} className="h-full w-full object-cover" />
                            {checked && (
                              <span className="absolute right-1 top-1 flex h-4 w-4 items-center justify-center rounded-full bg-[var(--accent)] text-white">
                                <Check size={10} strokeWidth={3} />
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </section>
              )}
            </div>
          ) : (
            <div className="space-y-4">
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
                  <button
                    type="button"
                    onClick={() => setStep('recipient')}
                    className="text-xs font-semibold text-[var(--accent)]"
                  >
                    Change
                  </button>
                </div>
              </section>

              {templates.length > 0 && (
                <section>
                  <label className="block">
                    <span className="mb-1.5 block text-[0.6875rem] font-bold uppercase tracking-[0.08em] text-[var(--text-2)]">
                      Template
                    </span>
                    <select
                      value={activeTemplate?.id || ''}
                      onChange={(e) => setSelectedTemplateId(e.target.value)}
                      className="min-h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--card)] px-3 text-xs font-semibold text-[var(--text)] outline-none focus:border-[var(--accent)]"
                    >
                      {templates.map((tpl) => (
                        <option key={tpl.id} value={tpl.id}>
                          {tpl.name} ({tpl.type.toUpperCase()})
                        </option>
                      ))}
                    </select>
                  </label>
                </section>
              )}

              <section>
                <div className="mb-2 text-[0.6875rem] font-bold uppercase tracking-[0.08em] text-[var(--text-2)]">
                  Message preview
                </div>
                <div className="overflow-hidden rounded-[14px] border border-[var(--border)] bg-[var(--card)] shadow-sm">
                  <div className="flex items-center justify-between gap-3 border-b border-[var(--border)] px-4 py-2.5">
                    <div className="text-xs font-semibold text-[var(--text)]">
                      {channel === 'text' ? 'SMS' : 'EMAIL'} · {tradeItems.length}{' '}
                      item{tradeItems.length === 1 ? '' : 's'}
                    </div>
                    <div className="text-[0.6875rem] font-semibold text-[var(--accent)]">
                      Auto-logged on send
                    </div>
                  </div>
                  {channel === 'email' && (
                    <div className="border-b border-[var(--border)] bg-[var(--card-2)] px-4 py-2 text-xs text-[var(--text-2)]">
                      <input
                        value={subjectDraft}
                        onChange={(e) => setSubjectDraft(e.target.value)}
                        aria-label="Email subject"
                        className="w-full bg-transparent font-semibold text-[var(--text)] outline-none"
                      />
                    </div>
                  )}
                  <textarea
                    value={messageDraft}
                    onChange={(event) => setMessageDraft(event.target.value)}
                    aria-label="Message preview"
                    rows={10}
                    className="block w-full resize-y bg-[var(--bg)] px-4 py-3 font-mono text-xs leading-5 text-[var(--text)] outline-none focus:bg-[var(--card)]"
                  />
                </div>
              </section>

              <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                <button type="button" onClick={handleExportPdf} className="app-btn-ghost min-w-0 !px-2 text-xs">
                  <FileDown size={13} strokeWidth={2.5} />
                  PDF
                </button>
                <button type="button" onClick={handlePrint} className="app-btn-ghost min-w-0 !px-2 text-xs">
                  <Printer size={13} strokeWidth={2.5} />
                  Print
                </button>
                <button type="button" onClick={handleCopy} className="app-btn-ghost min-w-0 !px-2 text-xs">
                  <Copy size={13} strokeWidth={2.5} />
                  Copy
                </button>
                <button type="button" onClick={handleDownloadTxt} className="app-btn-ghost min-w-0 !px-2 text-xs">
                  <Download size={13} strokeWidth={2.5} />
                  TXT
                </button>
                <button type="button" onClick={handleShare} className="app-btn-ghost min-w-0 !px-2 text-xs col-span-2 sm:col-span-1">
                  <Share2 size={13} strokeWidth={2.5} />
                  Share
                </button>
              </div>
            </div>
          )}
        </div>

        <footer className="flex gap-2.5 border-t border-[var(--border)] bg-[var(--card)] px-4 pb-[max(16px,env(safe-area-inset-bottom))] pt-3 sm:px-5 sm:pb-5">
          {step === 'preview' ? (
            <>
              <button
                type="button"
                onClick={() => setStep('recipient')}
                className="app-btn-ghost min-h-[52px] px-4"
              >
                Back
              </button>
              <button
                type="button"
                onClick={openHandoff}
                disabled={!canContinue || !messageDraft.trim()}
                className="app-btn-primary min-h-[52px] flex-1 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {channel === 'text' ? <MessageCircle size={16} strokeWidth={2.5} /> : <Mail size={16} strokeWidth={2.5} />}
                Open {channel}
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={handleExportPdf}
                disabled={tradeItems.length === 0}
                className="app-btn-ghost min-h-[52px] px-3.5 text-xs"
              >
                <FileDown size={15} />
                PDF
              </button>
              <button
                type="button"
                onClick={() => setStep('preview')}
                disabled={tradeItems.length === 0}
                className="app-btn-primary min-h-[52px] flex-1 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Review &amp; Send
              </button>
            </>
          )}
        </footer>
      </div>
    </div>
  );
}
