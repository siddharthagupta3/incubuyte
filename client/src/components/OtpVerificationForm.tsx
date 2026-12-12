import { useState, type FormEvent } from 'react';
import {
  AUTH_OTP_INPUT_CLASS,
  AUTH_SUBMIT_BUTTON_CLASS,
  AuthFormLayout,
} from './AuthFormLayout';
import { ErrorBanner, SuccessBanner } from './ui';
import { useCooldown } from '../hooks/useCooldown';

interface OtpVerificationFormProps {
  email: string;
  title: string;
  subtitle: string;
  submitLabel: string;
  submittingLabel?: string;
  initialCooldown?: number;
  onVerify: (otp: string) => Promise<void>;
  onResend: () => Promise<number | void>;
  onBack?: () => void;
  backLabel?: string;
}

export function OtpVerificationForm({
  email,
  title,
  subtitle,
  submitLabel,
  submittingLabel = 'Verifying…',
  initialCooldown = 0,
  onVerify,
  onResend,
  onBack,
  backLabel = 'Use a different email',
}: OtpVerificationFormProps) {
  const [otp, setOtp] = useState('');
  const { seconds: cooldown, isCoolingDown, reset: resetCooldown } =
    useCooldown(initialCooldown);
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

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
    if (isCoolingDown || resending) return;
    setResending(true);
    setError(null);
    setNotice(null);
    try {
      const nextCooldown = await onResend();
      resetCooldown(typeof nextCooldown === 'number' ? nextCooldown : 0);
      setNotice(`A fresh 6-digit code was sent to ${email}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not resend code');
    } finally {
      setResending(false);
    }
  };

  return (
    <AuthFormLayout title={title} subtitle={subtitle}>
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && <ErrorBanner message={error} />}
        {notice && <SuccessBanner message={notice} />}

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
            className={`${AUTH_OTP_INPUT_CLASS} text-lg tracking-[0.4em]`}
            placeholder="000000"
          />
          <p className="mt-1.5 text-xs text-slate-400">
            Sent to <span className="font-medium text-slate-200">{email}</span>. Expires in 10 minutes.
          </p>
        </div>

        <button
          type="submit"
          disabled={submitting}
          className={AUTH_SUBMIT_BUTTON_CLASS}
        >
          {submitting ? submittingLabel : submitLabel}
        </button>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-sm">
          <button
            type="button"
            disabled={isCoolingDown || resending}
            onClick={handleResend}
            className="font-medium text-indigo-400 transition hover:text-indigo-300 disabled:cursor-not-allowed disabled:text-slate-500"
          >
            {isCoolingDown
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
    </AuthFormLayout>
  );
}
