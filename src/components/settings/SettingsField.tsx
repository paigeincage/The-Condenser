import type { InputHTMLAttributes, TextareaHTMLAttributes } from 'react';

export function FieldLabel({ children, hint }: { children: React.ReactNode; hint?: string }) {
  return (
    <div className="mb-1.5">
      <div className="text-sm font-semibold text-[var(--text)]">{children}</div>
      {hint && <div className="mt-0.5 text-xs text-[var(--text-2)]">{hint}</div>}
    </div>
  );
}

const INPUT_CLASS =
  'min-h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5 text-[var(--text)] outline-none placeholder:text-[var(--text-3)] focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-tint)]';

export function TextField(
  props: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string }
) {
  const { label, hint, className, ...rest } = props;
  return (
    <label className="block">
      <FieldLabel hint={hint}>{label}</FieldLabel>
      <input {...rest} className={`${INPUT_CLASS} ${className ?? ''}`} />
    </label>
  );
}

export function TextAreaField(
  props: TextareaHTMLAttributes<HTMLTextAreaElement> & { label: string; hint?: string }
) {
  const { label, hint, className, ...rest } = props;
  return (
    <label className="block">
      <FieldLabel hint={hint}>{label}</FieldLabel>
      <textarea {...rest} className={`${INPUT_CLASS} resize-none ${className ?? ''}`} />
    </label>
  );
}

export function Toggle({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="group flex min-h-[52px] w-full items-center justify-between py-2 text-left"
    >
      <div className="flex-1 pr-4">
        <div className="text-sm font-semibold text-[var(--text)]">{label}</div>
        {hint && <div className="mt-0.5 text-xs text-[var(--text-2)]">{hint}</div>}
      </div>
      <span
        className={`inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition-colors ${
          checked ? 'bg-[var(--accent)] border-[var(--accent)]' : 'bg-[var(--card-3)] border-[var(--border-2)]'
        }`}
      >
        <span
          className={`inline-block h-[22px] w-[22px] transform rounded-full bg-white shadow-sm transition-transform ${
            checked ? 'translate-x-[23px]' : 'translate-x-0.5'
          }`}
        />
      </span>
    </button>
  );
}

export function SelectField({
  label,
  hint,
  value,
  onChange,
  options,
}: {
  label: string;
  hint?: string;
  value: string;
  onChange: (next: string) => void;
  options: { value: string; label: string }[];
}) {
  return (
    <label className="block">
      <FieldLabel hint={hint}>{label}</FieldLabel>
      <select value={value} onChange={(e) => onChange(e.target.value)} className={INPUT_CLASS}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

export function Section({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="mb-8">
      <div className="mb-3">
        <h2 className="text-[0.6875rem] font-bold uppercase tracking-[0.08em] text-[var(--text-2)]">
          {title}
        </h2>
        {description && <p className="mt-1 text-xs text-[var(--text-2)]">{description}</p>}
      </div>
      <div className="app-card space-y-4 !p-4 sm:!p-5">{children}</div>
    </section>
  );
}
