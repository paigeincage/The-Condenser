import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { LogIn } from 'lucide-react';
import { login } from '../api/auth';
import { useAuth } from '../stores/auth';

const INPUT_CLASS =
  'min-h-[52px] w-full rounded-[14px] border border-[var(--border)] bg-[var(--bg)] px-4 py-3 text-base text-[var(--text)] outline-none placeholder:text-[var(--text-3)] focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-tint)]';

export function Login() {
  const nav = useNavigate();
  const location = useLocation();
  const setAuth = useAuth((s) => s.setAuth);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const from = (location.state as { from?: { pathname: string } } | null)?.from?.pathname || '/';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password || loading) return;
    setError('');
    setLoading(true);
    try {
      const { token, user } = await login(email.trim(), password);
      await setAuth(token, user);
      nav(from, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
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
              <LogIn size={24} strokeWidth={2} />
            </div>
          </div>
          <div className="text-sm font-bold text-[var(--accent)]">Condenser</div>
          <h1 className="mt-3 text-2xl font-bold tracking-[-0.02em] text-[var(--text)]">Welcome back</h1>
          <p className="mt-1 text-sm text-[var(--text-2)]">Log in to keep building</p>
        </div>

        <form onSubmit={handleSubmit} className="app-card space-y-4 !p-5">
          <div>
            <label htmlFor="email" className="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.08em] text-[var(--text-2)]">
              Email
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
            <label htmlFor="password" className="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.08em] text-[var(--text-2)]">
              Password
            </label>
            <input
              id="password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={INPUT_CLASS}
              placeholder="••••••••"
              required
            />
          </div>

          {error && (
            <p className="text-sm font-semibold text-[var(--red)]" role="alert">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading || !email || !password}
            className="app-btn-primary min-h-[52px] w-full disabled:cursor-not-allowed disabled:opacity-40"
          >
            {loading ? 'Logging in…' : 'Log in'}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-[var(--text-2)]">
          No account yet?{' '}
          <Link to="/signup" className="font-semibold text-[var(--accent)] hover:underline">
            Sign up
          </Link>
        </p>
      </div>
    </div>
  );
}
