import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  CalendarClock,
  History,
  Mail,
  MessageSquare,
  Phone,
  Plus,
  Search,
  Send,
  Trash2,
  Upload,
  Users,
  Wrench,
} from 'lucide-react';
import { createContact, deleteContact, listContacts, updateContact } from '../api/contacts';
import { listCommunications } from '../api/communications';
import { listItems } from '../api/items';
import { ImportModal } from '../components/contacts/ImportModal';
import { TopBar } from '../components/layout/TopBar';
import { SendModal } from '../components/send/SendModal';
import { useUI } from '../stores/ui';
import type { CommunicationLog, Contact, PunchItem } from '../types';
import { isOpenItem, isOverdueItem } from '../utils/duplicates';

type TradesSubTab = 'dispatch' | 'directory' | 'log';

export function Trades() {
  const [searchParams, setSearchParams] = useSearchParams();
  const addToast = useUI((s) => s.addToast);
  const initialTab = (searchParams.get('tab') as TradesSubTab) || 'dispatch';
  const [subTab, setSubTab] = useState<TradesSubTab>(initialTab);

  const [items, setItems] = useState<PunchItem[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [comms, setComms] = useState<CommunicationLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  // Send modal state
  const [sendState, setSendState] = useState<{
    trade: string;
    items: PunchItem[];
    kind: 'scope' | 'eta_request';
  } | null>(null);

  // Add/Edit contact modal
  const [showContactForm, setShowContactForm] = useState(false);
  const [editingContact, setEditingContact] = useState<Contact | null>(null);
  const [showImport, setShowImport] = useState(false);
  const [cName, setCName] = useState('');
  const [cCompany, setCCompany] = useState('');
  const [cTrade, setCTrade] = useState('');
  const [cPhone, setCPhone] = useState('');
  const [cEmail, setCEmail] = useState('');
  const [cChannel, setCChannel] = useState<'text' | 'email' | 'both'>('text');

  const load = async () => {
    setLoading(true);
    try {
      const [itemRes, contactRes, commRes] = await Promise.all([
        listItems().catch(() => ({ items: [] as PunchItem[] })),
        listContacts().catch(() => ({ contacts: [] as Contact[] })),
        listCommunications({ limit: 100 }).catch(() => ({
          communications: [] as CommunicationLog[],
        })),
      ]);
      setItems(itemRes.items);
      setContacts(contactRes.contacts);
      setComms(commRes.communications);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const switchTab = (next: TradesSubTab) => {
    setSubTab(next);
    setSearchParams(next === 'dispatch' ? {} : { tab: next });
  };

  // Group open items by trade
  const tradeGroups = useMemo(() => {
    const map = new Map<string, PunchItem[]>();
    for (const item of items) {
      if (!isOpenItem(item)) continue;
      const t = item.trade || 'Uncategorized';
      const arr = map.get(t) ?? [];
      arr.push(item);
      map.set(t, arr);
    }
    return [...map.entries()]
      .map(([trade, list]) => {
        const contact =
          contacts.find((c) => c.trade.toLowerCase() === trade.toLowerCase()) ?? null;
        const overdue = list.filter((i) => isOverdueItem(i)).length;
        const waitingEta = list.filter((i) => i.etaStatus === 'requested').length;
        const siteCount = new Set(list.map((i) => i.projectId)).size;
        return { trade, items: list, contact, overdue, waitingEta, siteCount };
      })
      .sort((a, b) => b.overdue - a.overdue || b.items.length - a.items.length);
  }, [contacts, items]);

  const filteredContacts = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return contacts;
    return contacts.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.trade.toLowerCase().includes(q) ||
        c.company.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q),
    );
  }, [contacts, search]);

  const filteredComms = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return comms;
    return comms.filter(
      (c) =>
        c.trade.toLowerCase().includes(q) ||
        c.recipientName.toLowerCase().includes(q) ||
        (c.project?.address || '').toLowerCase().includes(q) ||
        c.body.toLowerCase().includes(q),
    );
  }, [comms, search]);

  const openNewContact = () => {
    setEditingContact(null);
    setCName('');
    setCCompany('');
    setCTrade('');
    setCPhone('');
    setCEmail('');
    setCChannel('text');
    setShowContactForm(true);
  };

  const openEditContact = (c: Contact) => {
    setEditingContact(c);
    setCName(c.name);
    setCCompany(c.company);
    setCTrade(c.trade);
    setCPhone(c.phone);
    setCEmail(c.email);
    setCChannel(c.preferredChannel);
    setShowContactForm(true);
  };

  const saveContactForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cName.trim()) {
      addToast('Contact name is required', 'error');
      return;
    }
    try {
      if (editingContact) {
        await updateContact(editingContact.id, {
          name: cName.trim(),
          company: cCompany.trim(),
          trade: cTrade.trim(),
          phone: cPhone.trim(),
          email: cEmail.trim(),
          preferredChannel: cChannel,
        });
        addToast('Trade partner updated', 'success');
      } else {
        await createContact({
          name: cName.trim(),
          company: cCompany.trim(),
          trade: cTrade.trim(),
          phone: cPhone.trim(),
          email: cEmail.trim(),
          preferredChannel: cChannel,
        });
        addToast('Trade partner added', 'success');
      }
      setShowContactForm(false);
      await load();
    } catch (err) {
      addToast(`Save failed: ${err}`, 'error');
    }
  };

  const handleDeleteContact = async (id: string) => {
    try {
      await deleteContact(id);
      setContacts((prev) => prev.filter((c) => c.id !== id));
      addToast('Contact removed', 'success');
    } catch (err) {
      addToast(`Delete failed: ${err}`, 'error');
    }
  };

  return (
    <div className="mx-auto max-w-[1020px] pb-8">
      <TopBar
        title="Trades"
        right={
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowImport(true)}
              className="app-btn-ghost !min-h-10 !px-3 text-xs"
            >
              <Upload size={14} />
              Import
            </button>
            <button
              type="button"
              onClick={openNewContact}
              className="app-btn-primary !min-h-10 !px-3 text-xs"
            >
              <Plus size={14} />
              Partner
            </button>
          </div>
        }
      />

      {/* Sub-tab bar */}
      <div className="mb-4 flex overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--card)]">
        {(
          [
            ['dispatch', 'Workload & Dispatch', Wrench, tradeGroups.length],
            ['directory', 'Directory', Users, contacts.length],
            ['log', 'Comm Log', History, comms.length],
          ] as const
        ).map(([key, label, Icon, count]) => (
          <button
            key={key}
            type="button"
            onClick={() => switchTab(key)}
            className={`flex min-h-11 flex-1 items-center justify-center gap-1.5 border-l border-[var(--border)] px-2 text-xs font-semibold first:border-l-0 ${
              subTab === key
                ? 'bg-[var(--accent)] text-white'
                : 'text-[var(--text-2)] hover:bg-[var(--card-2)]'
            }`}
          >
            <Icon size={14} />
            <span className="truncate">{label}</span>
            <span className="font-mono text-[0.625rem] opacity-75">{count}</span>
          </button>
        ))}
      </div>

      {subTab !== 'dispatch' && (
        <div className="relative mb-4">
          <Search
            size={15}
            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--text-3)]"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={
              subTab === 'directory'
                ? 'Search trade partners by name, trade, company…'
                : 'Search sent communications by trade, recipient, site…'
            }
            className="min-h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--card)] pl-10 pr-4 text-sm text-[var(--text)] outline-none focus:border-[var(--accent)]"
          />
        </div>
      )}

      {loading ? (
        <div className="space-y-2.5">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-24 animate-pulse rounded-[14px] border border-[var(--border)] bg-[var(--card)]" />
          ))}
        </div>
      ) : subTab === 'dispatch' ? (
        tradeGroups.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[var(--border-2)] bg-[var(--card)] px-6 py-12 text-center">
            <Wrench size={26} className="mx-auto text-[var(--text-3)]" />
            <p className="mt-2 text-sm font-semibold text-[var(--text)]">
              No open trade punch items
            </p>
            <p className="mt-1 text-xs text-[var(--text-2)]">
              Once punch items are added to your sites, trades appear here ready for 1-tap dispatch and ETA requests.
            </p>
          </div>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {tradeGroups.map((group) => (
              <article
                key={group.trade}
                className="flex flex-col justify-between rounded-[14px] border border-[var(--border)] bg-[var(--card)] p-4 shadow-sm"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-base font-bold text-[var(--text)]">{group.trade}</h3>
                      <p className="mt-0.5 text-xs text-[var(--text-2)]">
                        {group.contact
                          ? `${group.contact.name}${group.contact.company ? ` · ${group.contact.company}` : ''}`
                          : 'No trade partner assigned in Directory'}
                      </p>
                    </div>
                    <span className="rounded-lg bg-[var(--accent-tint)] px-2.5 py-1 font-mono text-xs font-extrabold text-[var(--accent)]">
                      {group.items.length} open
                    </span>
                  </div>

                  <div className="mt-2.5 flex flex-wrap gap-2 text-[0.6875rem] font-semibold">
                    <span className="rounded-md bg-[var(--card-2)] px-2 py-0.5 text-[var(--text-2)]">
                      {group.siteCount} {group.siteCount === 1 ? 'site' : 'sites'}
                    </span>
                    {group.overdue > 0 && (
                      <span className="rounded-md bg-[var(--red)]/10 px-2 py-0.5 text-[var(--red)]">
                        {group.overdue} overdue
                      </span>
                    )}
                    {group.waitingEta > 0 && (
                      <span className="rounded-md bg-[var(--status-wip-bg)] px-2 py-0.5 text-[var(--amber)]">
                        {group.waitingEta} ETA requested
                      </span>
                    )}
                  </div>
                </div>

                <div className="mt-3.5 flex gap-2 border-t border-[var(--border)] pt-3">
                  <button
                    type="button"
                    onClick={() =>
                      setSendState({
                        trade: group.trade,
                        items: group.items,
                        kind: 'scope',
                      })
                    }
                    className="app-btn-primary !min-h-10 flex-1 text-xs"
                  >
                    <Send size={13} />
                    Send Scope
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setSendState({
                        trade: group.trade,
                        items: group.items,
                        kind: 'eta_request',
                      })
                    }
                    className="app-btn-ghost !min-h-10 flex-1 text-xs"
                  >
                    <CalendarClock size={13} />
                    Request ETA
                  </button>
                </div>
              </article>
            ))}
          </div>
        )
      ) : subTab === 'directory' ? (
        filteredContacts.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[var(--border-2)] bg-[var(--card)] px-6 py-12 text-center">
            <Users size={26} className="mx-auto text-[var(--text-3)]" />
            <p className="mt-2 text-sm font-semibold text-[var(--text)]">
              No trade partners yet
            </p>
            <p className="mt-1 text-xs text-[var(--text-2)]">
              Add partners manually or import from CSV, Excel, VCF, or PDF.
            </p>
          </div>
        ) : (
          <div className="grid gap-2.5 md:grid-cols-2">
            {filteredContacts.map((c) => (
              <div
                key={c.id}
                className="flex items-start justify-between gap-3 rounded-[14px] border border-[var(--border)] bg-[var(--card)] p-3.5 shadow-sm"
              >
                <button
                  type="button"
                  onClick={() => openEditContact(c)}
                  className="min-w-0 flex-1 text-left"
                >
                  <div className="truncate text-sm font-bold text-[var(--text)]">{c.name}</div>
                  <div className="mt-0.5 truncate text-xs text-[var(--text-2)]">
                    {[c.trade, c.company].filter(Boolean).join(' · ') || 'General trade'}
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-3 text-xs text-[var(--text-3)]">
                    {c.phone && (
                      <span className="inline-flex items-center gap-1">
                        <Phone size={11} />
                        {c.phone}
                      </span>
                    )}
                    {c.email && (
                      <span className="inline-flex items-center gap-1">
                        <Mail size={11} />
                        {c.email}
                      </span>
                    )}
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => void handleDeleteContact(c.id)}
                  aria-label={`Delete ${c.name}`}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[var(--text-3)] hover:bg-[var(--red)]/10 hover:text-[var(--red)]"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          </div>
        )
      ) : filteredComms.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--border-2)] bg-[var(--card)] px-6 py-12 text-center">
          <History size={26} className="mx-auto text-[var(--text-3)]" />
          <p className="mt-2 text-sm font-semibold text-[var(--text)]">
            No communications logged yet
          </p>
          <p className="mt-1 text-xs text-[var(--text-2)]">
            Every trade scope, ETA request, PDF export, and print handoff is recorded here automatically.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredComms.map((entry) => (
            <details
              key={entry.id}
              className="group rounded-[14px] border border-[var(--border)] bg-[var(--card)] p-4 shadow-sm"
            >
              <summary className="flex cursor-pointer list-none items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded-md bg-[var(--accent-tint)] px-2 py-0.5 text-[0.625rem] font-bold uppercase text-[var(--accent)]">
                      {entry.kind === 'eta_request' ? 'ETA Request' : entry.channel}
                    </span>
                    <span className="text-sm font-bold text-[var(--text)]">
                      {entry.trade || 'General'} → {entry.recipientName || entry.recipientAddress || 'Recipient'}
                    </span>
                  </div>
                  <div className="mt-1 text-xs text-[var(--text-2)]">
                    {entry.project?.address || 'Multiple / Site'} · {entry.itemIds.length} item
                    {entry.itemIds.length === 1 ? '' : 's'}
                    {entry.photoIds.length > 0 ? ` · ${entry.photoIds.length} photo(s)` : ''}
                    {entry.recipientAddress ? ` · ${entry.recipientAddress}` : ''}
                  </div>
                </div>
                <div className="shrink-0 text-right font-mono text-[0.6875rem] text-[var(--text-3)]">
                  <div>
                    {new Date(entry.sentAt).toLocaleDateString('en-US', {
                      month: 'short',
                      day: 'numeric',
                    })}
                  </div>
                  <div>
                    {new Date(entry.sentAt).toLocaleTimeString('en-US', {
                      hour: 'numeric',
                      minute: '2-digit',
                    })}
                  </div>
                </div>
              </summary>
              <div className="mt-3 border-t border-[var(--border)] pt-3">
                {entry.subject && (
                  <div className="mb-1.5 text-xs font-semibold text-[var(--text)]">
                    Subject: {entry.subject}
                  </div>
                )}
                <pre className="whitespace-pre-wrap rounded-xl bg-[var(--bg)] p-3 font-mono text-xs leading-relaxed text-[var(--text-2)]">
                  {entry.body}
                </pre>
              </div>
            </details>
          ))}
        </div>
      )}

      {/* Contact Add/Edit Modal */}
      {showContactForm && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4"
          onClick={() => setShowContactForm(false)}
        >
          <form
            onSubmit={saveContactForm}
            onClick={(e) => e.stopPropagation()}
            className="w-full space-y-3 rounded-t-[20px] border border-[var(--border)] bg-[var(--card)] p-5 shadow-2xl sm:max-w-md sm:rounded-[20px]"
          >
            <h3 className="text-base font-bold text-[var(--text)]">
              {editingContact ? 'Edit Trade Partner' : 'Add Trade Partner'}
            </h3>
            <input
              required
              value={cName}
              onChange={(e) => setCName(e.target.value)}
              placeholder="Contact name *"
              className="min-h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 text-sm text-[var(--text)]"
            />
            <div className="grid grid-cols-2 gap-2.5">
              <input
                value={cTrade}
                onChange={(e) => setCTrade(e.target.value)}
                placeholder="Trade (e.g. Plumbing)"
                className="min-h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 text-sm text-[var(--text)]"
              />
              <input
                value={cCompany}
                onChange={(e) => setCCompany(e.target.value)}
                placeholder="Company"
                className="min-h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 text-sm text-[var(--text)]"
              />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <input
                type="tel"
                value={cPhone}
                onChange={(e) => setCPhone(e.target.value)}
                placeholder="Mobile phone"
                className="min-h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 text-sm text-[var(--text)]"
              />
              <input
                type="email"
                value={cEmail}
                onChange={(e) => setCEmail(e.target.value)}
                placeholder="Email"
                className="min-h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 text-sm text-[var(--text)]"
              />
            </div>
            <select
              value={cChannel}
              onChange={(e) => setCChannel(e.target.value as 'text' | 'email' | 'both')}
              className="min-h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text)]"
            >
              <option value="text">Preferred: Text (SMS)</option>
              <option value="email">Preferred: Email</option>
              <option value="both">Preferred: Both</option>
            </select>
            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowContactForm(false)}
                className="app-btn-ghost flex-1 text-sm"
              >
                Cancel
              </button>
              <button type="submit" className="app-btn-primary flex-1 text-sm">
                <MessageSquare size={14} />
                Save
              </button>
            </div>
          </form>
        </div>
      )}

      {showImport && (
        <ImportModal
          onClose={() => setShowImport(false)}
          onImported={() => {
            setShowImport(false);
            void load();
          }}
        />
      )}

      {sendState && (
        <SendModal
          items={sendState.items}
          projectId={sendState.items[0]?.projectId}
          projectAddress={
            sendState.items[0]?.project?.address || `${sendState.trade} Scope`
          }
          initialTrade={sendState.trade}
          initialKind={sendState.kind}
          onSent={() => void load()}
          onClose={() => setSendState(null)}
        />
      )}
    </div>
  );
}
