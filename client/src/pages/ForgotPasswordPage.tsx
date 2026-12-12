import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import * as api from '../lib/api';
import {
  AUTH_INPUT_CLASS,
  AUTH_SUBMIT_BUTTON_CLASS,
  AuthFormLayout,
} from '../components/AuthFormLayout';
import { ErrorBanner, SuccessBanner } from '../components/ui';

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [submittedEmail, setSubmittedEmail] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<string | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);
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
      setResendCooldown(res.resendCooldownSeconds ?? 0);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Request failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthFormLayout
      title="Reset your password"
      subtitle="Enter your account email and we will send you a 6-digit reset code."
    >
      {confirmation ? (
        <div className="space-y-4">
          <SuccessBanner message={confirmation} />
          <Link
            to={`/reset-password?email=${encodeURIComponent(submittedEmail ?? '')}`}
            state={{ resendCooldownSeconds: resendCooldown }}
            className={`block text-center ${AUTH_SUBMIT_BUTTON_CLASS}`}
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
              className={AUTH_INPUT_CLASS}
              placeholder="you@example.com"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className={AUTH_SUBMIT_BUTTON_CLASS}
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
    </AuthFormLayout>
  );
}
