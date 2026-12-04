import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { UserPlus } from 'lucide-react';
import { register } from '../api/auth';
import { useAuth } from '../stores/auth';

const INPUT_CLASS =
  'min-h-[52px] w-full rounded-[14px] border border-[var(--border)] bg-[var(--bg)] px-4 py-3 text-base text-[var(--text)] outline-none placeholder:text-[var(--text-3)] focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-tint)]';

const LABEL_CLASS =
  'mb-1.5 block text-[11px] font-bold uppercase tracking-[0.08em] text-[var(--text-2)]';

export function Signup() {
  const nav = useNavigate();
  const [searchParams] = useSearchParams();
  const setAuth = useAuth((s) => s.setAuth);
  const selectedPlan = searchParams.get('plan');
  const isTrial = searchParams.get('trial') === '7d' || !!selectedPlan;

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [company, setCompany] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name || !email || !password || loading) return;
    if (password.length < 8) {
      setError('Password must be at least 8 characters');
      return;
    }
    setError('');
    setLoading(true);
    try {
      const { token, user } = await register({
        name: name.trim(),
        email: email.trim(),
        password,
        company: company.trim() || undefined,
      });
      await setAuth(token, user);
      nav('/', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Signup failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center px-5 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <div className="mb-4 flex justify-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-[14px] bg-[var(--accent)] text-white shadow-[0_4px_14px_rgba(80,0,0,0.2)]">
              <UserPlus size={24} strokeWidth={2} />
            </div>
          </div>
          <div className="text-sm font-bold text-[var(--accent)]">The Condenser · BuildCore</div>
          <h1 className="mt-3 text-2xl font-bold tracking-[-0.02em] text-[var(--text)]">
            Create your account
          </h1>
          <p className="mt-1 text-sm text-[var(--text-2)]">
            {isTrial
              ? `7-day free trial${selectedPlan ? ` (${selectedPlan})` : ''} · No credit card required`
              : 'Punch lists, condensed.'}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="app-card space-y-4 !p-5">
          <div>
            <label htmlFor="name" className={LABEL_CLASS}>
              Name *
            </label>
            <input
              id="name"
              type="text"
              autoComplete="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className={INPUT_CLASS}
              placeholder="Your full name"
              required
            />
          </div>
          <div>
            <label htmlFor="email" className={LABEL_CLASS}>
              Email *
            </label>
            <input
              id="email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={INPUT_CLASS}
              placeholder="you@company.com"
              required
            />
          </div>
          <div>
            <label htmlFor="password" className={LABEL_CLASS}>
              Password *
            </label>
            <input
              id="password"
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={INPUT_CLASS}
              placeholder="At least 8 characters"
              required
              minLength={8}
            />
          </div>
          <div>
            <label htmlFor="company" className={LABEL_CLASS}>
              Company
            </label>
            <input
              id="company"
              type="text"
              autoComplete="organization"
              value={company}
              onChange={(e) => setCompany(e.target.value)}
              className={INPUT_CLASS}
              placeholder="Optional"
            />
          </div>

          {error && (
            <p className="text-sm font-semibold text-[var(--red)]" role="alert">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading || !name || !email || !password}
            className="app-btn-primary min-h-[52px] w-full disabled:cursor-not-allowed disabled:opacity-40"
          >
            {loading ? 'Creating account…' : 'Create account'}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-[var(--text-2)]">
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-[var(--accent)] hover:underline">
            Log in
          </Link>
        </p>
      </div>
    </div>
  );
}
