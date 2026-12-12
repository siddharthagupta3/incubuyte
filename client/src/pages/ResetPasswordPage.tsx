import { useEffect, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import * as api from '../lib/api';
import { ErrorBanner } from '../components/ui';

const inputClass =
  'w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus:border-indigo-500 focus:outline-none';

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const initialEmail = searchParams.get('email') ?? '';

  const [email, setEmail] = useState(initialEmail);
  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [cooldown, setCooldown] = useState(initialEmail ? 60 : 0);
  const [resending, setResending] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [resendNotice, setResendNotice] = useState<string | null>(null);

  const countdownActive = cooldown > 0;

  useEffect(() => {
    if (!countdownActive) return;
    const id = window.setInterval(() => {
      setCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [countdownActive]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setResendNotice(null);
    try {
      const res = await api.resetPassword({
        email: email.trim(),
        otp: otp.trim(),
        newPassword,
      });
      setSuccessMessage(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Password reset failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResend = async () => {
    const trimmed = email.trim();
    if (!trimmed || cooldown > 0 || resending) return;
    setResending(true);
    setError(null);
    setResendNotice(null);
    try {
      await api.forgotPassword({ email: trimmed });
      setCooldown(60);
      setResendNotice('A new reset code was sent if the account exists.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not resend reset code');
    } finally {
      setResending(false);
    }
  };

  return (
    <div className="mx-auto max-w-md">
      <h1 className="font-display text-2xl font-bold text-white">Choose a new password</h1>
      <p className="mt-1 text-sm text-slate-400">
        Enter the 6-digit code sent to your email along with your new password.
      </p>

      <div className="mt-6 rounded-2xl border border-slate-800 bg-slate-900/80 p-6 shadow-xl shadow-black/30 backdrop-blur">
        {successMessage ? (
          <div className="space-y-4">
            <div className="rounded-lg border border-emerald-500/40 bg-emerald-950/50 px-4 py-3 text-sm text-emerald-200">
              {successMessage}
            </div>
            <Link
              to="/login"
              className="block w-full rounded-lg bg-gradient-to-r from-indigo-500 to-fuchsia-500 py-2.5 text-center text-sm font-semibold text-white shadow-md shadow-indigo-950/40 transition hover:brightness-110"
            >
              Back to log in
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && <ErrorBanner message={error} />}
            {resendNotice && (
              <div className="rounded-lg border border-emerald-500/40 bg-emerald-950/50 px-3 py-2 text-sm text-emerald-200">
                {resendNotice}
              </div>
            )}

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

            <div>
              <label
                htmlFor="reset-otp"
                className="mb-1 block text-sm font-medium text-slate-300"
              >
                Verification code
              </label>
              <input
                id="reset-otp"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                required
                value={otp}
                onChange={(e) => setOtp(e.target.value)}
                className={`${inputClass} text-center font-mono tracking-[0.3em]`}
                placeholder="000000"
              />
            </div>

            <div>
              <label
                htmlFor="new-password"
                className="mb-1 block text-sm font-medium text-slate-300"
              >
                New password
              </label>
              <input
                id="new-password"
                type="password"
                required
                minLength={6}
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className={inputClass}
                placeholder="At least 6 characters"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-lg bg-gradient-to-r from-indigo-500 to-fuchsia-500 py-2.5 text-sm font-semibold text-white shadow-md shadow-indigo-950/40 transition hover:brightness-110 disabled:opacity-50"
            >
              {submitting ? 'Resetting password…' : 'Reset password'}
            </button>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-sm">
              <button
                type="button"
                disabled={!email.trim() || cooldown > 0 || resending}
                onClick={handleResend}
                className="font-medium text-indigo-400 transition hover:text-indigo-300 disabled:cursor-not-allowed disabled:text-slate-500"
              >
                {cooldown > 0
                  ? `Resend code in ${cooldown}s`
                  : resending
                    ? 'Sending…'
                    : 'Resend code'}
              </button>

              <Link to="/login" className="text-slate-400 hover:text-slate-200">
                Back to log in
              </Link>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
