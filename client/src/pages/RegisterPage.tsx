import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import * as api from '../lib/api';
import {
  AUTH_INPUT_CLASS,
  AUTH_SUBMIT_BUTTON_CLASS,
  AuthFormLayout,
} from '../components/AuthFormLayout';
import { OtpVerificationForm } from '../components/OtpVerificationForm';
import { ErrorBanner } from '../components/ui';

export function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [verifyEmailTarget, setVerifyEmailTarget] = useState<string | null>(null);
  const [otpCooldown, setOtpCooldown] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const normalizedEmail = email.trim();
      const result = await register(name, normalizedEmail, password);
      if (result?.otpRequired) {
        setOtpCooldown(result.resendCooldownSeconds ?? 0);
        setVerifyEmailTarget(result.user?.email ?? normalizedEmail);
        return;
      }
      navigate('/login', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed');
    } finally {
      setSubmitting(false);
    }
  };

  if (verifyEmailTarget) {
    return (
      <OtpVerificationForm
        email={verifyEmailTarget}
        title="Verify your email"
        subtitle="Enter the 6-digit verification code sent to your inbox to activate your account."
        submitLabel="Verify email"
        submittingLabel="Verifying email…"
        initialCooldown={otpCooldown}
        onVerify={async (otp) => {
          await api.verifyEmail({ email: verifyEmailTarget, otp });
          navigate('/login', {
            replace: true,
            state: { notice: 'Email verified! You can now log in.' },
          });
        }}
        onResend={async () => {
          const res = await api.resendOtp({
            email: verifyEmailTarget,
            purpose: 'verify_email',
          });
          return res.resendCooldownSeconds;
        }}
        onBack={() => {
          setVerifyEmailTarget(null);
          setError(null);
        }}
        backLabel="Back to registration"
      />
    );
  }

  return (
    <AuthFormLayout
      title="Create your account"
      subtitle="Register to book tickets for upcoming events."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && <ErrorBanner message={error} />}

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
          <label htmlFor="password" className="mb-1 block text-sm font-medium text-slate-300">
            Password
          </label>
          <input
            id="password"
            type="password"
            required
            minLength={6}
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={AUTH_INPUT_CLASS}
            placeholder="At least 6 characters"
          />
        </div>

        <button
          type="submit"
          disabled={submitting}
          className={AUTH_SUBMIT_BUTTON_CLASS}
        >
          {submitting ? 'Creating account…' : 'Sign up'}
        </button>

        <p className="text-center text-sm text-slate-400">
          Already have an account?{' '}
          <Link to="/login" className="text-indigo-400 hover:underline">
            Log in
          </Link>
        </p>
      </form>
    </AuthFormLayout>
  );
}
