import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import * as api from '../lib/api';
import {
  AUTH_INPUT_CLASS,
  AUTH_SUBMIT_BUTTON_CLASS,
  AuthFormLayout,
  getProtectedFrom,
  getRedirectTarget,
  type AuthLocationState,
} from '../components/AuthFormLayout';
import { OtpVerificationForm } from '../components/OtpVerificationForm';
import { ErrorBanner, SuccessBanner } from '../components/ui';

type AuthTab = 'login' | 'register';

function tabButtonClass(active: boolean): string {
  return `rounded-lg py-2 text-sm font-semibold transition ${
    active
      ? 'bg-gradient-to-r from-indigo-500 to-fuchsia-500 text-white shadow-sm shadow-indigo-950/40'
      : 'text-slate-400 hover:text-slate-200'
  }`;
}

function validateAuthInput(
  tab: AuthTab,
  name: string,
  email: string,
  password: string
): string | null {
  if (tab === 'register' && !name.trim()) {
    return 'Name is required.';
  }
  if (!email.trim()) {
    return 'Email is required.';
  }
  if (tab === 'register' && password.length < 6) {
    return 'Password must be at least 6 characters.';
  }
  if (!password) {
    return 'Password is required.';
  }
  return null;
}

/**
 * Unified authentication page rendering tabbed Log in (/login) and Sign up (/register) flows.
 */
export function AuthPage() {
  const { login, verifyLogin, register } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const activeTab: AuthTab = location.pathname === '/register' ? 'register' : 'login';
  const protectedFrom = getProtectedFrom(location.state);
  const redirectTarget = getRedirectTarget(location.state);
  const infoMessage = (location.state as AuthLocationState | null)?.notice ?? null;

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [otpEmail, setOtpEmail] = useState<string | null>(null);
  const [otpCooldown, setOtpCooldown] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const switchTab = (nextTab: AuthTab) => {
    if (nextTab === activeTab) return;
    setError(null);
    setOtpEmail(null);
    navigate(nextTab === 'register' ? '/register' : '/login', {
      state: protectedFrom ? { from: protectedFrom } : undefined,
    });
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const validationError = validateAuthInput(activeTab, name, email, password);
    if (validationError) {
      setError(validationError);
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const normalizedEmail = email.trim();
      if (activeTab === 'login') {
        const result = await login(normalizedEmail, password);
        if ('otpRequired' in result && result.otpRequired) {
          setOtpCooldown(result.resendCooldownSeconds ?? 0);
          setOtpEmail(normalizedEmail);
          return;
        }
        navigate(redirectTarget, { replace: true });
        return;
      }

      const result = await register(name.trim(), normalizedEmail, password);
      if (result?.otpRequired) {
        const targetEmail = result.user?.email ?? normalizedEmail;
        navigate(`/verify-email?email=${encodeURIComponent(targetEmail)}`, {
          replace: true,
          state: {
            email: targetEmail,
            resendCooldownSeconds: result.resendCooldownSeconds ?? 0,
            ...(protectedFrom ? { from: protectedFrom } : {}),
          },
        });
        return;
      }

      navigate('/login', {
        replace: true,
        state: {
          ...(protectedFrom ? { from: protectedFrom } : {}),
          notice: 'Account created! You can now log in.',
        },
      });
    } catch (err) {
      const fallback = activeTab === 'login' ? 'Login failed' : 'Registration failed';
      setError(err instanceof Error ? err.message : fallback);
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
          navigate(redirectTarget, { replace: true });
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

  const isLogin = activeTab === 'login';

  return (
    <AuthFormLayout
      title={isLogin ? 'Welcome back' : 'Create your account'}
      subtitle={
        isLogin
          ? 'Log in to book tickets and manage your bookings.'
          : 'Register to book tickets for upcoming events.'
      }
    >
      <div
        role="tablist"
        aria-label="Authentication mode"
        className="mb-5 grid grid-cols-2 gap-1 rounded-xl border border-slate-800 bg-slate-950/70 p-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={isLogin}
          onClick={() => switchTab('login')}
          className={tabButtonClass(isLogin)}
        >
          Log in
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={!isLogin}
          onClick={() => switchTab('register')}
          className={tabButtonClass(!isLogin)}
        >
          Sign up
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        {isLogin && infoMessage && <SuccessBanner message={infoMessage} />}
        {error && <ErrorBanner message={error} />}

        {!isLogin && (
          <div>
            <label htmlFor="name" className="mb-1 block text-sm font-medium text-slate-300">
              Name
            </label>
            <input
              id="name"
              type="text"
              required
              autoComplete="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className={AUTH_INPUT_CLASS}
              placeholder="Your name"
            />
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
            className={AUTH_INPUT_CLASS}
            placeholder="you@example.com"
          />
        </div>

        <div>
          <div className="mb-1 flex items-center justify-between">
            <label htmlFor="password" className="block text-sm font-medium text-slate-300">
              Password
            </label>
            {isLogin && (
              <Link to="/forgot-password" className="text-xs text-indigo-400 hover:underline">
                Forgot password?
              </Link>
            )}
          </div>
          <input
            id="password"
            type="password"
            required
            minLength={isLogin ? undefined : 6}
            autoComplete={isLogin ? 'current-password' : 'new-password'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={AUTH_INPUT_CLASS}
            placeholder={isLogin ? '••••••••' : 'At least 6 characters'}
          />
        </div>

        <button
          type="submit"
          disabled={submitting}
          className={AUTH_SUBMIT_BUTTON_CLASS}
        >
          {submitting
            ? isLogin
              ? 'Logging in…'
              : 'Creating account…'
            : isLogin
              ? 'Log in'
              : 'Sign up'}
        </button>
      </form>
    </AuthFormLayout>
  );
}
