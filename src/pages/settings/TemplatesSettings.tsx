import { useEffect, useState } from 'react';
import { CalendarClock, Check, Mail, MessageSquare, Plus, Trash2 } from 'lucide-react';
import {
  createTemplate,
  deleteTemplate,
  listTemplates,
  updateTemplate,
} from '../../api/templates';
import { TopBar } from '../../components/layout/TopBar';
import { useProfile } from '../../hooks/useProfile';
import { useUI } from '../../stores/ui';
import type { Template } from '../../types';

function tplReplace(text: string, vars: Record<string, string>): string {
  return text.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? `{${k}}`);
}

const VARS = [
  { key: 'project', label: '{project}', desc: 'site address' },
  { key: 'trade', label: '{trade}', desc: 'trade' },
  { key: 'first_name', label: '{first_name}', desc: 'contact' },
  { key: 'items', label: '{items}', desc: 'punch list' },
  { key: 'signoff', label: '{signoff}', desc: 'your name' },
];

const INPUT =
  'min-h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5 text-sm text-[var(--text)] outline-none placeholder:text-[var(--text-3)] focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-tint)]';

export function TemplatesSettings() {
  const profile = useProfile();
  const addToast = useUI((s) => s.addToast);
  const [templates, setTemplates] = useState<Template[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeId, setActiveId] = useState<string | null>(null);

  // Editor state
  const [name, setName] = useState('');
  const [type, setType] = useState<'email' | 'text'>('text');
  const [kind, setKind] = useState<'scope' | 'eta_request' | 'followup'>('scope');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [isDefault, setIsDefault] = useState(false);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const res = await listTemplates();
      setTemplates(res.templates);
      if (!activeId && res.templates.length > 0) {
        selectTemplate(res.templates[0]!);
      }
    } catch {
      addToast('Could not load saved templates', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const selectTemplate = (tpl: Template) => {
    setActiveId(tpl.id);
    setName(tpl.name);
    setType(tpl.type);
    setKind(tpl.kind || 'scope');
    setSubject(tpl.subject || '');
    setBody(tpl.body);
    setIsDefault(tpl.isDefault);
  };

  const startNewTemplate = () => {
    setActiveId('__new__');
    setName('');
    setType('text');
    setKind('scope');
    setSubject('Punch list — {project}');
    setBody('Hi {first_name}, here are the {trade} items for {project}:\n{items}\n— {signoff}');
    setIsDefault(false);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !body.trim()) {
      addToast('Template name and body are required', 'error');
      return;
    }
    setSaving(true);
    try {
      if (activeId === '__new__' || !activeId) {
        const res = await createTemplate({
          name: name.trim(),
          type,
          kind,
          subject: type === 'email' ? subject.trim() : '',
          body: body.trim(),
          isDefault,
        });
        addToast('Template created', 'success');
        await load();
        selectTemplate(res.template);
      } else {
        const res = await updateTemplate(activeId, {
          name: name.trim(),
          type,
          kind,
          subject: type === 'email' ? subject.trim() : '',
          body: body.trim(),
          isDefault,
        });
        addToast('Template saved to your account', 'success');
        setTemplates((prev) =>
          prev.map((t) => (t.id === res.template.id ? res.template : t)),
        );
      }
    } catch (err) {
      addToast(`Save failed: ${err}`, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteTemplate(id);
      const next = templates.filter((t) => t.id !== id);
      setTemplates(next);
      if (next.length > 0) selectTemplate(next[0]!);
      else startNewTemplate();
      addToast('Template deleted', 'success');
    } catch (err) {
      addToast(`Delete failed: ${err}`, 'error');
    }
  };

  const previewVars = {
    project: '412 Oak Ridge Ln',
    site: '412 Oak Ridge Ln',
    trade: 'Drywall',
    first_name: 'Dale',
    items: '1. Repair drywall crack above kitchen arch\n2. Sand and skim hallway corner bead',
    signoff: profile.signOff || profile.firstName || 'CM',
  };

  return (
    <div className="mx-auto max-w-[1020px] pb-8">
      <TopBar
        title="Message Templates"
        back
        right={
          <button
            type="button"
            onClick={startNewTemplate}
            className="app-btn-primary !min-h-10 !px-3 text-xs"
          >
            <Plus size={14} />
            New Template
          </button>
        }
      />

      <p className="-mt-4 mb-4 text-[0.8125rem] leading-5 text-[var(--text-2)]">
        Reusable Email, SMS, and ETA Request templates synced to your organization. Use these directly inside Send Trade Scope.
      </p>

      <div className="mb-5 flex flex-wrap gap-2">
        {VARS.map((v) => (
          <span
            key={v.key}
            className="inline-flex items-center gap-1.5 rounded-full border border-[var(--accent-tint-2)] bg-[var(--accent-tint)] px-3 py-1 text-xs"
          >
            <code className="font-mono font-bold text-[var(--accent)]">{v.label}</code>
            <span className="text-[var(--text-2)]">{v.desc}</span>
          </span>
        ))}
      </div>

      {loading ? (
        <div className="h-48 animate-pulse rounded-2xl border border-[var(--border)] bg-[var(--card)]" />
      ) : (
        <div className="grid gap-5 lg:grid-cols-12">
          {/* Template library list */}
          <div className="space-y-2 lg:col-span-4">
            {templates.map((tpl) => (
              <div
                key={tpl.id}
                className={`flex items-center justify-between gap-2 rounded-xl border p-3 transition-colors ${
                  activeId === tpl.id
                    ? 'border-[var(--accent)] bg-[var(--accent-tint)]/30'
                    : 'border-[var(--border)] bg-[var(--card)] hover:border-[var(--border-2)]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => selectTemplate(tpl)}
                  className="min-w-0 flex-1 text-left"
                >
                  <div className="flex items-center gap-1.5 text-sm font-bold text-[var(--text)]">
                    {tpl.kind === 'eta_request' ? (
                      <CalendarClock size={14} className="shrink-0 text-[var(--accent)]" />
                    ) : tpl.type === 'email' ? (
                      <Mail size={14} className="shrink-0 text-[var(--accent)]" />
                    ) : (
                      <MessageSquare size={14} className="shrink-0 text-[var(--accent)]" />
                    )}
                    <span className="truncate">{tpl.name}</span>
                  </div>
                  <div className="mt-0.5 text-[0.6875rem] text-[var(--text-2)]">
                    {tpl.type.toUpperCase()} · {tpl.kind === 'eta_request' ? 'ETA Request' : tpl.kind === 'followup' ? 'Follow-up' : 'Punch Scope'}
                    {tpl.isDefault ? ' · Default' : ''}
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => void handleDelete(tpl.id)}
                  aria-label={`Delete ${tpl.name}`}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--text-3)] hover:bg-[var(--red)]/10 hover:text-[var(--red)]"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          </div>

          {/* Template editor + live preview */}
          <form onSubmit={handleSave} className="app-card space-y-4 lg:col-span-8">
            <div className="grid gap-3 sm:grid-cols-3">
              <label className="block sm:col-span-1">
                <span className="mb-1 block text-[0.6875rem] font-bold uppercase tracking-[0.08em] text-[var(--text-2)]">
                  Channel
                </span>
                <select
                  value={type}
                  onChange={(e) => setType(e.target.value as 'email' | 'text')}
                  className={INPUT}
                >
                  <option value="text">Text (SMS)</option>
                  <option value="email">Email</option>
                </select>
              </label>
              <label className="block sm:col-span-2">
                <span className="mb-1 block text-[0.6875rem] font-bold uppercase tracking-[0.08em] text-[var(--text-2)]">
                  Purpose
                </span>
                <select
                  value={kind}
                  onChange={(e) =>
                    setKind(e.target.value as 'scope' | 'eta_request' | 'followup')
                  }
                  className={INPUT}
                >
                  <option value="scope">Punch List Scope</option>
                  <option value="eta_request">ETA Request</option>
                  <option value="followup">Follow-up / Reminder</option>
                </select>
              </label>
            </div>

            <label className="block">
              <span className="mb-1 block text-[0.6875rem] font-bold uppercase tracking-[0.08em] text-[var(--text-2)]">
                Template Name
              </span>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Standard Plumbing Scope"
                className={INPUT}
              />
            </label>

            {type === 'email' && (
              <label className="block">
                <span className="mb-1 block text-[0.6875rem] font-bold uppercase tracking-[0.08em] text-[var(--text-2)]">
                  Email Subject
                </span>
                <input
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className={INPUT}
                />
              </label>
            )}

            <label className="block">
              <span className="mb-1 block text-[0.6875rem] font-bold uppercase tracking-[0.08em] text-[var(--text-2)]">
                Message Body
              </span>
              <textarea
                required
                rows={6}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                className={`${INPUT} font-mono text-xs`}
              />
            </label>

            <label className="flex items-center gap-2 text-xs font-semibold text-[var(--text-2)]">
              <input
                type="checkbox"
                checked={isDefault}
                onChange={(e) => setIsDefault(e.target.checked)}
              />
              Set as default template for this channel &amp; purpose
            </label>

            <div className="overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--bg)]">
              <div className="border-b border-[var(--border)] bg-[var(--card-2)] px-3.5 py-2 text-[0.6875rem] font-bold uppercase tracking-[0.08em] text-[var(--text-2)]">
                Live Preview
              </div>
              {type === 'email' && subject && (
                <div className="border-b border-[var(--border)] px-3.5 py-2 text-xs text-[var(--text-2)]">
                  Subject:{' '}
                  <span className="font-semibold text-[var(--text)]">
                    {tplReplace(subject, previewVars)}
                  </span>
                </div>
              )}
              <pre className="whitespace-pre-wrap p-3.5 font-sans text-xs leading-relaxed text-[var(--text)]">
                {tplReplace(body, previewVars)}
              </pre>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="app-btn-primary w-full text-sm disabled:opacity-50"
            >
              <Check size={15} />
              {saving ? 'Saving…' : activeId === '__new__' ? 'Create Template' : 'Save Template'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
