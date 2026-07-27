import { useEffect, useState } from 'react';
import { Search, Plus, Upload, Pencil, Trash2, Mail, Phone, X } from 'lucide-react';
import { listContacts, createContact, updateContact, deleteContact } from '../api/contacts';
import { TopBar } from '../components/layout/TopBar';
import { ImportModal } from '../components/contacts/ImportModal';
import { useUI } from '../stores/ui';
import type { Contact } from '../types';

const INPUT_CLASS =
  'min-h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5 text-sm text-[var(--text)] placeholder:text-[var(--text-3)] outline-none transition-colors focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-tint)]';

type Preference = 'email' | 'text' | 'both';

export function Contacts() {
  const addToast = useUI((s) => s.addToast);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [search, setSearch] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Contact | null>(null);
  const [showImport, setShowImport] = useState(false);
  const [form, setForm] = useState<{
    name: string;
    email: string;
    phone: string;
    company: string;
    trade: string;
    preferredChannel: Preference;
  }>({ name: '', email: '', phone: '', company: '', trade: '', preferredChannel: 'email' });

  const load = () => {
    listContacts(search || undefined)
      .then((r) => setContacts(r.contacts))
      .catch(() => {});
  };

  useEffect(load, [search]);

  const resetForm = () => {
    setForm({ name: '', email: '', phone: '', company: '', trade: '', preferredChannel: 'email' });
    setEditing(null);
    setShowForm(false);
  };

  const handleSave = async () => {
    try {
      if (editing) {
        await updateContact(editing.id, form);
        addToast('Contact updated', 'success');
      } else {
        await createContact(form);
        addToast('Contact added', 'success');
      }
      resetForm();
      load();
    } catch (err) {
      addToast(String(err), 'error');
    }
  };

  const handleEdit = (c: Contact) => {
    setForm({
      name: c.name,
      email: c.email,
      phone: c.phone,
      company: c.company,
      trade: c.trade,
      preferredChannel: (c.preferredChannel as Preference) ?? 'email',
    });
    setEditing(c);
    setShowForm(true);
  };

  const handleDelete = async (c: Contact) => {
    if (!confirm(`Remove ${c.name}?`)) return;
    try {
      await deleteContact(c.id);
      addToast('Contact deleted', 'success');
      load();
    } catch (err) {
      addToast(String(err), 'error');
    }
  };

  const setChannel = async (c: Contact, pref: Preference) => {
    if (c.preferredChannel === pref) return;
    setContacts((prev) => prev.map((x) => (x.id === c.id ? { ...x, preferredChannel: pref } : x)));
    try {
      await updateContact(c.id, { preferredChannel: pref });
    } catch {
      addToast('Failed to update', 'error');
      load();
    }
  };

  return (
    <div className="pb-8">
      <TopBar
        title="Contacts"
        back
        right={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                resetForm();
                setShowForm(true);
              }}
              aria-label="Add contact"
              className="flex h-11 w-11 items-center justify-center rounded-[11px] border border-[var(--border)] bg-[var(--card)] text-[var(--text-2)] transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)]"
            >
              <Plus size={18} strokeWidth={2} />
            </button>
            <button
              type="button"
              onClick={() => setShowImport(true)}
              className="app-btn-primary min-h-11 px-4 py-2 text-[13px]"
            >
              <Upload size={15} strokeWidth={2} />
              Import
            </button>
          </div>
        }
      />
      <p className="-mt-4 mb-4 text-[13px] text-[var(--text-2)]">
        {contacts.length} trade partner{contacts.length === 1 ? '' : 's'}
      </p>

      <div className="relative mb-4">
        <Search
          size={16}
          strokeWidth={2}
          className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-3)]"
        />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search name or trade…"
          className={`${INPUT_CLASS} pl-10`}
        />
      </div>

      {showForm && (
        <div className="app-card mb-4 space-y-3 !p-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold tracking-[-0.01em] text-[var(--text)]">
              {editing ? 'Edit contact' : 'New contact'}
            </h3>
            <button
              type="button"
              onClick={resetForm}
              aria-label="Close contact form"
              className="flex h-10 w-10 items-center justify-center rounded-[10px] border border-[var(--border)] text-[var(--text-2)] hover:text-[var(--text)]"
            >
              <X size={18} strokeWidth={2} />
            </button>
          </div>
          <input
            type="text"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            placeholder="Name *"
            className={INPUT_CLASS}
            autoFocus
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              placeholder="Email"
              className={INPUT_CLASS}
            />
            <input
              type="tel"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              placeholder="Phone"
              className={INPUT_CLASS}
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              value={form.company}
              onChange={(e) => setForm({ ...form, company: e.target.value })}
              placeholder="Company"
              className={INPUT_CLASS}
            />
            <input
              type="text"
              value={form.trade}
              onChange={(e) => setForm({ ...form, trade: e.target.value })}
              placeholder="Trade"
              className={INPUT_CLASS}
            />
          </div>
          <div>
            <div className="mb-2 text-[11px] font-bold uppercase tracking-[0.08em] text-[var(--text-2)]">
              Send preference
            </div>
            <div className="flex overflow-hidden rounded-[10px] border border-[var(--border)]" role="group" aria-label="Send preference">
              {(['text', 'email', 'both'] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setForm({ ...form, preferredChannel: p })}
                  aria-pressed={form.preferredChannel === p}
                  className={`min-h-11 flex-1 border-l border-[var(--border)] px-2 text-xs font-semibold capitalize first:border-l-0 ${
                    form.preferredChannel === p
                      ? 'bg-[var(--accent)] text-white'
                      : 'bg-[var(--card)] text-[var(--text-2)] hover:bg-[var(--card-2)]'
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
          </div>
          <div className="flex gap-2 pt-1">
            <button onClick={resetForm} className="app-btn-ghost flex-1">
              Cancel
            </button>
            <button
              onClick={handleSave}
              disabled={!form.name.trim()}
              className="app-btn-primary flex-1 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {editing ? 'Update' : 'Save'}
            </button>
          </div>
        </div>
      )}

      <div className="space-y-2.5 lg:grid lg:grid-cols-2 lg:gap-3 lg:space-y-0">
        {contacts.length === 0 ? (
          <div className="app-card text-center py-8 lg:col-span-2">
            <p className="text-sm font-semibold text-[var(--text-2)]">No contacts yet</p>
            <p className="text-xs text-[var(--text-3)] mt-1">Add one above or import a CSV.</p>
          </div>
        ) : (
          contacts.map((c) => (
            <article key={c.id} className="app-card !p-4">
              <div className="flex items-center gap-3">
                <div
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-sm font-bold uppercase"
                  style={{ background: 'var(--accent-tint)', color: 'var(--accent)' }}
                >
                  {c.name.split(' ').map((n) => n[0]).slice(0, 2).join('')}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-base font-semibold text-[var(--text)]">{c.name}</p>
                  <p className="truncate text-xs text-[var(--text-2)]">
                    {[c.company, c.trade].filter(Boolean).join(' · ') || 'Trade partner'}
                  </p>
                </div>
              </div>

              <div className="mt-3 flex items-center gap-2">
                <div className="flex min-w-0 flex-1 overflow-hidden rounded-[10px] border border-[var(--border)]" role="group" aria-label={`Send preference for ${c.name}`}>
                    {(['text', 'email', 'both'] as const).map((p) => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => setChannel(c, p)}
                        aria-label={`Send preference: ${p}`}
                        aria-pressed={c.preferredChannel === p}
                        className={`min-h-11 flex-1 border-l border-[var(--border)] px-1.5 text-xs font-semibold capitalize first:border-l-0 ${
                          c.preferredChannel === p
                            ? 'bg-[var(--accent)] text-white'
                            : 'bg-[var(--card)] text-[var(--text-2)] hover:bg-[var(--card-2)]'
                        }`}
                      >
                        {p}
                      </button>
                    ))}
                  </div>
                <button
                  type="button"
                  onClick={() => handleEdit(c)}
                  aria-label={`Edit ${c.name}`}
                  className="flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-[10px] border border-[var(--border)] text-[var(--accent)] hover:border-[var(--accent)]"
                >
                  <Pencil size={15} strokeWidth={2} />
                </button>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-[var(--border)] pt-3 text-[11px] text-[var(--text-2)]">
                  {c.email && (
                    <span className="flex min-w-0 items-center gap-1.5">
                      <Mail size={12} strokeWidth={2} />
                      <span className="max-w-[190px] truncate">{c.email}</span>
                    </span>
                  )}
                  {c.phone && (
                    <span className="flex items-center gap-1.5">
                      <Phone size={12} strokeWidth={2} />
                      {c.phone}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => handleDelete(c)}
                    className="ml-auto flex min-h-11 items-center gap-1 px-1 text-[var(--red)]"
                  >
                    <Trash2 size={12} strokeWidth={2} />
                    Remove
                  </button>
              </div>
            </article>
          ))
        )}
      </div>

      {showImport && <ImportModal onClose={() => setShowImport(false)} onImported={load} />}
    </div>
  );
}
