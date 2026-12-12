import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import * as api from '../lib/api';
import {
  AUTH_INPUT_CLASS,
  AUTH_SUBMIT_BUTTON_CLASS,
  AuthFormLayout,
  getRedirectTarget,
} from '../components/AuthFormLayout';
import { OtpVerificationForm } from '../components/OtpVerificationForm';

interface VerifyEmailLocationState {
  email?: string;
  resendCooldownSeconds?: number;
  from?: string;
}

export function VerifyEmailPage() {
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();

  const state = location.state as VerifyEmailLocationState | null;
  const initialEmail = state?.email ?? searchParams.get('email') ?? '';
  const initialCooldown = state?.resendCooldownSeconds ?? 0;
  const redirectTarget = getRedirectTarget(state);

  const [email, setEmail] = useState(initialEmail);
  const [draftEmail, setDraftEmail] = useState('');

  if (!email) {
    const handleEmailContinue = (e: FormEvent) => {
      e.preventDefault();
      const trimmed = draftEmail.trim();
      if (trimmed) {
        setEmail(trimmed);
      }
    };

    return (
      <AuthFormLayout
        title="Verify your email"
        subtitle="Enter the email address you registered with to enter your 6-digit verification code."
      >
        <form onSubmit={handleEmailContinue} className="space-y-4">
          <div>
            <label htmlFor="verify-email-input" className="mb-1 block text-sm font-medium text-slate-300">
              Email
            </label>
            <input
              id="verify-email-input"
              type="email"
              required
              autoComplete="email"
              value={draftEmail}
              onChange={(e) => setDraftEmail(e.target.value)}
              className={AUTH_INPUT_CLASS}
              placeholder="you@example.com"
            />
          </div>

          <button type="submit" className={AUTH_SUBMIT_BUTTON_CLASS}>
            Continue
          </button>

          <p className="text-center text-sm text-slate-400">
            Need an account?{' '}
            <Link to="/register" className="text-indigo-400 hover:underline">
              Sign up
            </Link>
          </p>
        </form>
      </AuthFormLayout>
    );
  }

  return (
    <OtpVerificationForm
      email={email}
      title="Verify your email"
      subtitle="Enter the 6-digit verification code sent to your inbox to activate your account."
      submitLabel="Verify email"
      submittingLabel="Verifying email…"
      initialCooldown={initialCooldown}
      onVerify={async (otp) => {
        await api.verifyEmail({ email, otp });
        navigate(redirectTarget, {
          replace: true,
          state: { notice: 'Email verified! You can now log in.' },
        });
      }}
      onResend={async () => {
        const res = await api.resendOtp({ email, purpose: 'verify_email' });
        return res.resendCooldownSeconds;
      }}
      onBack={() => navigate('/register')}
      backLabel="Back to registration"
    />
  );
}
