import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import * as api from '../lib/api';
import { ErrorBanner } from '../components/ui';

const inputClass =
  'w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus:border-indigo-500 focus:outline-none';

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [submittedEmail, setSubmittedEmail] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const normalized = email.trim();
      const res = await api.forgotPassword({ email: normalized });
      setSubmittedEmail(normalized);
      setConfirmation(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Request failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-md">
      <h1 className="font-display text-2xl font-bold text-white">Reset your password</h1>
      <p className="mt-1 text-sm text-slate-400">
        Enter your account email and we will send you a 6-digit reset code.
      </p>

      <div className="mt-6 rounded-2xl border border-slate-800 bg-slate-900/80 p-6 shadow-xl shadow-black/30 backdrop-blur">
        {confirmation ? (
          <div className="space-y-4">
            <div className="rounded-lg border border-emerald-500/40 bg-emerald-950/50 px-4 py-3 text-sm text-emerald-200">
              {confirmation}
            </div>
            <Link
              to={`/reset-password?email=${encodeURIComponent(submittedEmail ?? '')}`}
              className="block w-full rounded-lg bg-gradient-to-r from-indigo-500 to-fuchsia-500 py-2.5 text-center text-sm font-semibold text-white shadow-md shadow-indigo-950/40 transition hover:brightness-110"
            >
              Enter reset code
            </Link>
            <p className="text-center text-sm text-slate-400">
              Remembered it?{' '}
              <Link to="/login" className="text-indigo-400 hover:underline">
                Back to log in
              </Link>
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && <ErrorBanner message={error} />}

            <div>
              <label htmlFor="email" className="mb-1 block text-sm font-medium text-slate-300">
                Email
              </label>
              <input
                id="email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={inputClass}
                placeholder="you@example.com"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-lg bg-gradient-to-r from-indigo-500 to-fuchsia-500 py-2.5 text-sm font-semibold text-white shadow-md shadow-indigo-950/40 transition hover:brightness-110 disabled:opacity-50"
            >
              {submitting ? 'Sending code…' : 'Send reset code'}
            </button>

            <p className="text-center text-sm text-slate-400">
              Back to{' '}
              <Link to="/login" className="text-indigo-400 hover:underline">
                Log in
              </Link>
            </p>
          </form>
        )}
      </div>
    </div>
  );
}
