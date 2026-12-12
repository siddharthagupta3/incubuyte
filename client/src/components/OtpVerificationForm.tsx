import { useEffect, useState, type FormEvent } from 'react';
import { ErrorBanner } from './ui';

const inputClass =
  'w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-center font-mono text-lg tracking-[0.4em] text-slate-100 placeholder-slate-500 focus:border-indigo-500 focus:outline-none';

interface OtpVerificationFormProps {
  email: string;
  title: string;
  subtitle: string;
  submitLabel: string;
  submittingLabel?: string;
  initialCooldown?: number;
  onVerify: (otp: string) => Promise<void>;
  onResend: () => Promise<void>;
  onBack?: () => void;
  backLabel?: string;
}

export function OtpVerificationForm({
  email,
  title,
  subtitle,
  submitLabel,
  submittingLabel = 'Verifying…',
  initialCooldown = 60,
  onVerify,
  onResend,
  onBack,
  backLabel = 'Use a different email',
}: OtpVerificationFormProps) {
  const [otp, setOtp] = useState('');
  const [cooldown, setCooldown] = useState(initialCooldown);
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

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
    setNotice(null);
    try {
      await onVerify(otp.trim());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResend = async () => {
    if (cooldown > 0 || resending) return;
    setResending(true);
    setError(null);
    setNotice(null);
    try {
      await onResend();
      setCooldown(60);
      setNotice(`A fresh 6-digit code was sent to ${email}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not resend code');
    } finally {
      setResending(false);
    }
  };

  return (
    <div className="mx-auto max-w-md">
      <h1 className="font-display text-2xl font-bold text-white">{title}</h1>
      <p className="mt-1 text-sm text-slate-400">{subtitle}</p>

      <form
        onSubmit={handleSubmit}
        className="mt-6 space-y-4 rounded-2xl border border-slate-800 bg-slate-900/80 p-6 shadow-xl shadow-black/30 backdrop-blur"
      >
        {error && <ErrorBanner message={error} />}
        {notice && (
          <div className="rounded-lg border border-emerald-500/40 bg-emerald-950/50 px-3 py-2 text-sm text-emerald-200">
            {notice}
          </div>
        )}

        <div>
          <label
            htmlFor="otp-code"
            className="mb-1 block text-sm font-medium text-slate-300"
          >
            Verification code
          </label>
          <input
            id="otp-code"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            required
            value={otp}
            onChange={(e) => setOtp(e.target.value)}
            className={inputClass}
            placeholder="000000"
          />
          <p className="mt-1.5 text-xs text-slate-400">
            Sent to <span className="font-medium text-slate-200">{email}</span>. Expires in 10 minutes.
          </p>
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="w-full rounded-lg bg-gradient-to-r from-indigo-500 to-fuchsia-500 py-2.5 text-sm font-semibold text-white shadow-md shadow-indigo-950/40 transition hover:brightness-110 disabled:opacity-50"
        >
          {submitting ? submittingLabel : submitLabel}
        </button>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-sm">
          <button
            type="button"
            disabled={cooldown > 0 || resending}
            onClick={handleResend}
            className="font-medium text-indigo-400 transition hover:text-indigo-300 disabled:cursor-not-allowed disabled:text-slate-500"
          >
            {cooldown > 0
              ? `Resend code in ${cooldown}s`
              : resending
                ? 'Sending…'
                : 'Resend code'}
          </button>

          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="text-slate-400 transition hover:text-slate-200"
            >
              {backLabel}
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
