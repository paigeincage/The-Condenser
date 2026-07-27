import { useRef } from 'react';
import { TopBar } from '../../components/layout/TopBar';
import { useProfile, saveProfile } from '../../hooks/useProfile';
import { TextField, Toggle, SelectField, Section } from '../../components/settings/SettingsField';
import { captureLocalDataContext, type GreetingWord } from '../../db';

const GREETINGS: GreetingWord[] = ['Howdy', 'Hey', 'Welcome', "Mornin'", 'Hola'];

export function ProfileSettings() {
  const profile = useProfile();
  const fileRef = useRef<HTMLInputElement>(null);

  const handlePhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      alert('Photo must be under 2MB');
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

  return (
    <div>
      <TopBar title="Profile" back />

      <Section title="Your info">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            aria-label="Choose profile photo"
            className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full border border-[var(--border)] bg-[var(--card-2)] transition-colors hover:border-[var(--accent)]"
          >
            {profile.photoDataUrl ? (
              <img src={profile.photoDataUrl} alt="Profile" className="w-full h-full object-cover" />
            ) : (
              <span className="text-xl text-[var(--text-3)]">📷</span>
            )}
          </button>
          <div className="flex-1">
            <div className="text-sm font-semibold text-[var(--text)]">Profile photo</div>
            <div className="text-xs text-[var(--text-2)]">Tap to upload (max 2MB)</div>
            <input ref={fileRef} type="file" accept="image/*" onChange={handlePhoto} className="hidden" />
            {profile.photoDataUrl && (
              <button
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
          value={profile.email}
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
          <span className="shrink-0 text-[0.625rem] font-bold uppercase tracking-[0.08em] text-[var(--text-2)]">Preview</span>
          <span className="text-sm font-bold text-[var(--text)] truncate">
            {profile.greetingEnabled
              ? `${profile.greetingWord}, ${profile.firstName || 'there'}`
              : `Welcome back${profile.firstName ? `, ${profile.firstName}` : ''}`}
          </span>
        </div>
      </Section>
    </div>
  );
}
