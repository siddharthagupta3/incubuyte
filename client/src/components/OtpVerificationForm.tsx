import { useState, type FormEvent } from 'react';
import {
  AUTH_SUBMIT_BUTTON_CLASS,
  AuthFormLayout,
} from './AuthFormLayout';
import { OtpInput } from './OtpInput';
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
    const cleaned = otp.trim();
    if (cleaned.length !== 6) {
      setError('Please enter all 6 digits of your verification code.');
      return;
    }

    setSubmitting(true);
    setError(null);
    setNotice(null);
    try {
      await onVerify(cleaned);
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
          <span className="mb-2 block text-sm font-medium text-slate-300">
            Verification code
          </span>
          <OtpInput value={otp} onChange={setOtp} autoFocus disabled={submitting} />
          <p className="mt-2 text-xs text-slate-400">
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
