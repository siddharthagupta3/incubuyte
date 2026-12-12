import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import * as api from '../lib/api';
import {
  AUTH_INPUT_CLASS,
  AUTH_SUBMIT_BUTTON_CLASS,
  AuthFormLayout,
} from '../components/AuthFormLayout';
import { OtpVerificationForm } from '../components/OtpVerificationForm';
import { ErrorBanner, SuccessBanner } from '../components/ui';

const DEFAULT_HOME_PATH = '/';

interface LoginLocationState {
  from?: string;
  notice?: string;
}

export function LoginPage() {
  const { login, verifyLogin } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const locationState = location.state as LoginLocationState | null;
  const from = locationState?.from ?? DEFAULT_HOME_PATH;
  const infoMessage = locationState?.notice ?? null;

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [otpEmail, setOtpEmail] = useState<string | null>(null);
  const [otpCooldown, setOtpCooldown] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const redirectAfterAuth = () => navigate(from, { replace: true });

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const normalizedEmail = email.trim();
      const result = await login(normalizedEmail, password);
      if ('otpRequired' in result && result.otpRequired) {
        setOtpCooldown(result.resendCooldownSeconds ?? 0);
        setOtpEmail(normalizedEmail);
        return;
      }
      redirectAfterAuth();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setSubmitting(false);
    }
  };

  if (otpEmail) {
    return (
      <OtpVerificationForm
        email={otpEmail}
        title="Verify your login"
        subtitle="Enter the 6-digit login code we sent to your email."
        submitLabel="Verify & log in"
        submittingLabel="Verifying…"
        initialCooldown={otpCooldown}
        onVerify={async (otp) => {
          await verifyLogin(otpEmail, otp);
          redirectAfterAuth();
        }}
        onResend={async () => {
          const res = await api.resendOtp({ email: otpEmail, purpose: 'login' });
          return res.resendCooldownSeconds;
        }}
        onBack={() => {
          setOtpEmail(null);
          setError(null);
        }}
      />
    );
  }

  return (
    <AuthFormLayout
      title="Welcome back"
      subtitle="Log in to book tickets and manage your bookings."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {infoMessage && <SuccessBanner message={infoMessage} />}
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

        <div>
          <div className="mb-1 flex items-center justify-between">
            <label htmlFor="password" className="block text-sm font-medium text-slate-300">
              Password
            </label>
            <Link to="/forgot-password" className="text-xs text-indigo-400 hover:underline">
              Forgot password?
            </Link>
          </div>
          <input
            id="password"
            type="password"
            required
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={AUTH_INPUT_CLASS}
            placeholder="••••••••"
          />
        </div>

        <button
          type="submit"
          disabled={submitting}
          className={AUTH_SUBMIT_BUTTON_CLASS}
        >
          {submitting ? 'Logging in…' : 'Log in'}
        </button>

        <p className="text-center text-sm text-slate-400">
          No account?{' '}
          <Link
            to="/register"
            state={locationState?.from ? { from: locationState.from } : undefined}
            className="text-indigo-400 hover:underline"
          >
            Sign up
          </Link>
        </p>
      </form>
    </AuthFormLayout>
  );
}
