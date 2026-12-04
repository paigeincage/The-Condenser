import { useEffect, useRef, useState } from 'react';
import { Check, KeyRound } from 'lucide-react';
import { changePassword, me, updateMe } from '../../api/auth';
import { TopBar } from '../../components/layout/TopBar';
import { useProfile, saveProfile } from '../../hooks/useProfile';
import { TextField, Toggle, SelectField, Section } from '../../components/settings/SettingsField';
import { captureLocalDataContext, type GreetingWord } from '../../db';
import { useAuth } from '../../stores/auth';
import { useUI } from '../../stores/ui';

const GREETINGS: GreetingWord[] = ['Howdy', 'Hey', 'Welcome', "Mornin'", 'Hola'];

export function ProfileSettings() {
  const profile = useProfile();
  const authUser = useAuth((s) => s.user);
  const addToast = useUI((s) => s.addToast);
  const fileRef = useRef<HTMLInputElement>(null);

  const [savingAccount, setSavingAccount] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [rotatingPw, setRotatingPw] = useState(false);

  // Hydrate local profile from Postgres user record on mount if fields are empty
  useEffect(() => {
    let cancelled = false;
    me()
      .then(({ user }) => {
        if (cancelled) return;
        const parts = (user.name || '').trim().split(/\s+/);
        const patch: Record<string, string> = {};
        if (!profile.firstName && parts[0]) patch.firstName = parts[0];
        if (!profile.lastName && parts.length > 1) patch.lastName = parts.slice(1).join(' ');
        if (!profile.email && user.email) patch.email = user.email;
        if (!profile.phone && user.phone) patch.phone = user.phone;
        if (!profile.companyName && user.company) patch.companyName = user.company;
        if (!profile.signOff && user.signOff) patch.signOff = user.signOff;
        if (Object.keys(patch).length > 0) {
          void saveProfile(patch);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [authUser?.id]);

  const handlePhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      addToast('Photo must be under 2 MB', 'error');
      return;
    }
    const initiatingContext = captureLocalDataContext();
    if (!initiatingContext) return;
    const reader = new FileReader();
    reader.onload = () => {
      void saveProfile({ photoDataUrl: reader.result as string }, initiatingContext);
    };
    reader.readAsDataURL(file);
  };

  const handleSyncToServer = async () => {
    setSavingAccount(true);
    try {
      const fullName = [profile.firstName, profile.lastName].filter(Boolean).join(' ').trim();
      const { user } = await updateMe({
        name: fullName || authUser?.name || '',
        phone: profile.phone,
        company: profile.companyName,
        signOff: profile.signOff,
      });
      useAuth.setState((state) =>
        state.user ? { user: { ...state.user, ...user } } : state,
      );
      addToast('Profile synced to your account', 'success');
    } catch (err) {
      addToast(`Sync failed: ${err}`, 'error');
    } finally {
      setSavingAccount(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 8) {
      addToast('New password must be at least 8 characters', 'error');
      return;
    }
    setRotatingPw(true);
    try {
      await changePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      addToast('Password updated', 'success');
    } catch (err) {
      addToast(`${err}`, 'error');
    } finally {
      setRotatingPw(false);
    }
  };

  return (
    <div className="mx-auto max-w-[720px] pb-8">
      <TopBar title="Profile" back />

      <Section title="Your info" description="Synced to your account across mobile and desktop.">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            aria-label="Choose profile photo"
            className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full border border-[var(--border)] bg-[var(--card-2)] transition-colors hover:border-[var(--accent)]"
          >
            {profile.photoDataUrl ? (
              <img src={profile.photoDataUrl} alt="Profile" className="h-full w-full object-cover" />
            ) : (
              <span className="text-sm font-bold text-[var(--text-2)]">
                {(profile.firstName[0] || authUser?.name?.[0] || 'U').toUpperCase()}
              </span>
            )}
          </button>
          <div className="flex-1">
            <div className="text-sm font-semibold text-[var(--text)]">Profile photo</div>
            <div className="text-xs text-[var(--text-2)]">Tap to upload (max 2MB)</div>
            <input ref={fileRef} type="file" accept="image/*" onChange={handlePhoto} className="hidden" />
            {profile.photoDataUrl && (
              <button
                type="button"
                onClick={() => saveProfile({ photoDataUrl: undefined })}
                className="mt-1 min-h-8 text-xs font-semibold text-[var(--accent)] hover:underline"
              >
                Remove
              </button>
            )}
          </div>
        </div>

        <TextField
          label="First name"
          value={profile.firstName}
          onChange={(e) => saveProfile({ firstName: e.target.value })}
        />
        <TextField
          label="Last name"
          value={profile.lastName}
          onChange={(e) => saveProfile({ lastName: e.target.value })}
        />
        <TextField
          label="Phone"
          type="tel"
          value={profile.phone}
          onChange={(e) => saveProfile({ phone: e.target.value })}
        />
        <TextField
          label="Email"
          type="email"
          value={profile.email || authUser?.email || ''}
          onChange={(e) => saveProfile({ email: e.target.value })}
        />
        <TextField
          label="Company"
          value={profile.companyName}
          onChange={(e) => saveProfile({ companyName: e.target.value })}
        />
        <TextField
          label="Sign-off name"
          hint="The name at the end of your sent messages"
          value={profile.signOff}
          onChange={(e) => saveProfile({ signOff: e.target.value })}
        />

        <button
          type="button"
          disabled={savingAccount}
          onClick={() => void handleSyncToServer()}
          className="app-btn-primary w-full text-sm disabled:opacity-50"
        >
          <Check size={15} />
          {savingAccount ? 'Saving to account…' : 'Save Profile to Account'}
        </button>
      </Section>

      <Section title="Welcome greeting" description="Shows briefly when the app opens.">
        <Toggle
          label="Show greeting on app open"
          checked={profile.greetingEnabled}
          onChange={(v) => saveProfile({ greetingEnabled: v })}
        />
        <SelectField
          label="Greeting word"
          value={profile.greetingWord}
          onChange={(v) => saveProfile({ greetingWord: v as GreetingWord })}
          options={GREETINGS.map((g) => ({ value: g, label: g }))}
        />
        <div className="flex items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--card-2)] px-3 py-2.5">
          <span className="shrink-0 text-[0.625rem] font-bold uppercase tracking-[0.08em] text-[var(--text-2)]">
            Preview
          </span>
          <span className="truncate text-sm font-bold text-[var(--text)]">
            {profile.greetingEnabled
              ? `${profile.greetingWord}, ${profile.firstName || 'there'}`
              : `Welcome back${profile.firstName ? `, ${profile.firstName}` : ''}`}
          </span>
        </div>
      </Section>

      <Section title="Change Password" description="Minimum 8 characters.">
        <form onSubmit={handleChangePassword} className="space-y-3">
          <TextField
            label="Current password"
            type="password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            required
          />
          <TextField
            label="New password"
            type="password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            minLength={8}
            required
          />
          <button
            type="submit"
            disabled={rotatingPw || !currentPassword || newPassword.length < 8}
            className="app-btn-ghost w-full text-sm disabled:opacity-40"
          >
            <KeyRound size={15} />
            {rotatingPw ? 'Updating password…' : 'Update Password'}
          </button>
        </form>
      </Section>
    </div>
  );
}
