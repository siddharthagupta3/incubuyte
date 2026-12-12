import { useState, type FormEvent } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import * as api from '../lib/api';
import {
  AUTH_INPUT_CLASS,
  AUTH_OTP_INPUT_CLASS,
  AUTH_SUBMIT_BUTTON_CLASS,
  AuthFormLayout,
} from '../components/AuthFormLayout';
import { ErrorBanner, SuccessBanner } from '../components/ui';
import { useCooldown } from '../hooks/useCooldown';

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const initialEmail = searchParams.get('email') ?? '';
  const initialCooldown =
    (location.state as { resendCooldownSeconds?: number } | null)
      ?.resendCooldownSeconds ?? 0;

  const [email, setEmail] = useState(initialEmail);
  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const { seconds: cooldown, isCoolingDown, reset: resetCooldown } =
    useCooldown(initialCooldown);
  const [resending, setResending] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [resendNotice, setResendNotice] = useState<string | null>(null);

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
    if (!trimmed || isCoolingDown || resending) return;
    setResending(true);
    setError(null);
    setResendNotice(null);
    try {
      const res = await api.forgotPassword({ email: trimmed });
      resetCooldown(res.resendCooldownSeconds ?? 0);
      setResendNotice('A new reset code was sent if the account exists.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not resend reset code');
    } finally {
      setResending(false);
    }
  };

  return (
    <AuthFormLayout
      title="Choose a new password"
      subtitle="Enter the 6-digit code sent to your email along with your new password."
    >
      {successMessage ? (
        <div className="space-y-4">
          <SuccessBanner message={successMessage} />
          <Link
            to="/login"
            className={`block text-center ${AUTH_SUBMIT_BUTTON_CLASS}`}
          >
            Back to log in
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && <ErrorBanner message={error} />}
          {resendNotice && <SuccessBanner message={resendNotice} />}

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
              className={AUTH_INPUT_CLASS}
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
              className={AUTH_OTP_INPUT_CLASS}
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
              className={AUTH_INPUT_CLASS}
              placeholder="At least 6 characters"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className={AUTH_SUBMIT_BUTTON_CLASS}
          >
            {submitting ? 'Resetting password…' : 'Reset password'}
          </button>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-sm">
            <button
              type="button"
              disabled={!email.trim() || isCoolingDown || resending}
              onClick={handleResend}
              className="font-medium text-indigo-400 transition hover:text-indigo-300 disabled:cursor-not-allowed disabled:text-slate-500"
            >
              {isCoolingDown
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
    </AuthFormLayout>
  );
}
