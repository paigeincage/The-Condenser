import { useEffect, useState } from 'react';
import { Building2, Trash2, UserPlus, Users } from 'lucide-react';
import {
  addOrganizationMember,
  getCurrentOrganization,
  removeOrganizationMember,
  renameOrganization,
} from '../../api/organizations';
import { TopBar } from '../../components/layout/TopBar';
import { useAuth } from '../../stores/auth';
import { useUI } from '../../stores/ui';
import type { Organization } from '../../types';

export function OrganizationSettings() {
  const addToast = useUI((s) => s.addToast);
  const currentUserId = useAuth((s) => s.user?.id);
  const [org, setOrg] = useState<Organization | null>(null);
  const [loading, setLoading] = useState(true);
  const [nameDraft, setNameDraft] = useState('');
  const [savingName, setSavingName] = useState(false);

  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<'member' | 'admin'>('member');
  const [inviting, setInviting] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const res = await getCurrentOrganization();
      setOrg(res.organization);
      setNameDraft(res.organization?.name || '');
    } catch (err) {
      addToast(`Could not load organization: ${err}`, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleRename = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nameDraft.trim()) return;
    setSavingName(true);
    try {
      const res = await renameOrganization(nameDraft.trim());
      setOrg(res.organization);
      addToast('Organization name updated', 'success');
    } catch (err) {
      addToast(`Update failed: ${err}`, 'error');
    } finally {
      setSavingName(false);
    }
  };

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteEmail.trim()) return;
    setInviting(true);
    try {
      await addOrganizationMember(inviteEmail.trim(), inviteRole);
      setInviteEmail('');
      addToast('Team member added to workspace', 'success');
      await load();
    } catch (err) {
      addToast(`${err}`, 'error');
    } finally {
      setInviting(false);
    }
  };

  const handleRemove = async (memberId: string) => {
    try {
      await removeOrganizationMember(memberId);
      addToast('Team member removed', 'success');
      await load();
    } catch (err) {
      addToast(`Remove failed: ${err}`, 'error');
    }
  };

  return (
    <div className="mx-auto max-w-[720px] pb-8">
      <TopBar title="Organization & Team" back />

      <p className="-mt-4 mb-5 text-[0.8125rem] leading-5 text-[var(--text-2)]">
        Share sites, punch lists, trade partners, templates, and communication logs across your construction team with strict tenant isolation.
      </p>

      {loading ? (
        <div className="h-44 animate-pulse rounded-2xl border border-[var(--border)] bg-[var(--card)]" />
      ) : !org ? (
        <div className="app-card text-sm text-[var(--text-2)]">
          Could not load your organization workspace.
        </div>
      ) : (
        <div className="space-y-5">
          {/* Organization Name */}
          <form onSubmit={handleRename} className="app-card space-y-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--accent-tint)] text-[var(--accent)]">
                <Building2 size={18} />
              </div>
              <div>
                <h2 className="text-sm font-bold text-[var(--text)]">Company / Workspace Name</h2>
                <p className="text-xs text-[var(--text-2)]">
                  Shown on exported PDF reports and shared with team members
                </p>
              </div>
            </div>
            <div className="flex gap-2">
              <input
                value={nameDraft}
                onChange={(e) => setNameDraft(e.target.value)}
                placeholder="Your builder or GC company name"
                className="min-h-11 flex-1 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 text-sm text-[var(--text)] outline-none focus:border-[var(--accent)]"
              />
              <button
                type="submit"
                disabled={savingName || !nameDraft.trim()}
                className="app-btn-primary !min-h-11 px-4 text-xs disabled:opacity-40"
              >
                {savingName ? 'Saving…' : 'Save'}
              </button>
            </div>
          </form>

          {/* Add Team Member */}
          <form onSubmit={handleAddMember} className="app-card space-y-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--accent-tint)] text-[var(--accent)]">
                <UserPlus size={18} />
              </div>
              <div>
                <h2 className="text-sm font-bold text-[var(--text)]">Add Team Member</h2>
                <p className="text-xs text-[var(--text-2)]">
                  Enter the email of a teammate who has signed up for The Condenser
                </p>
              </div>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                type="email"
                required
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                placeholder="teammate@company.com"
                className="min-h-11 flex-1 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 text-sm text-[var(--text)] outline-none focus:border-[var(--accent)]"
              />
              <select
                value={inviteRole}
                onChange={(e) => setInviteRole(e.target.value as 'member' | 'admin')}
                className="min-h-11 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-xs font-semibold text-[var(--text)] sm:w-32"
              >
                <option value="member">Member</option>
                <option value="admin">Admin</option>
              </select>
              <button
                type="submit"
                disabled={inviting || !inviteEmail.trim()}
                className="app-btn-primary !min-h-11 px-4 text-xs disabled:opacity-40"
              >
                {inviting ? 'Adding…' : 'Add'}
              </button>
            </div>
          </form>

          {/* Members List */}
          <section className="app-card !p-0 overflow-hidden">
            <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3">
              <span className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.08em] text-[var(--text-2)]">
                <Users size={14} />
                Team Members ({org.members.length})
              </span>
            </div>
            <div className="divide-y divide-[var(--border)]">
              {org.members.map((m) => (
                <div
                  key={m.id}
                  className="flex items-center justify-between gap-3 px-4 py-3"
                >
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold text-[var(--text)]">
                      {m.user.name}
                      {m.userId === currentUserId ? ' (You)' : ''}
                    </div>
                    <div className="truncate text-xs text-[var(--text-2)]">
                      {m.user.email}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="rounded-md bg-[var(--accent-tint)] px-2 py-0.5 text-[0.625rem] font-bold uppercase text-[var(--accent)]">
                      {m.role}
                    </span>
                    {m.userId !== currentUserId && (
                      <button
                        type="button"
                        onClick={() => void handleRemove(m.id)}
                        aria-label={`Remove ${m.user.name}`}
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-3)] hover:bg-[var(--red)]/10 hover:text-[var(--red)]"
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
