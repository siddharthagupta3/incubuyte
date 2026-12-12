import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '../context/AuthContext';
import { LoginPage } from '../pages/LoginPage';
import { RegisterPage } from '../pages/RegisterPage';
import { VerifyEmailPage } from '../pages/VerifyEmailPage';
import { ForgotPasswordPage } from '../pages/ForgotPasswordPage';
import { ResetPasswordPage } from '../pages/ResetPasswordPage';

vi.mock('../lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../lib/api')>();
  return {
    ...actual,
    login: vi.fn(),
    verifyLogin: vi.fn(),
    register: vi.fn(),
    verifyEmail: vi.fn(),
    resendOtp: vi.fn(),
    forgotPassword: vi.fn(),
    resetPassword: vi.fn(),
  };
});

import {
  forgotPassword,
  login,
  register,
  resendOtp,
  resetPassword,
  verifyEmail,
  verifyLogin,
} from '../lib/api';

const mockedLogin = vi.mocked(login);
const mockedVerifyLogin = vi.mocked(verifyLogin);
const mockedRegister = vi.mocked(register);
const mockedVerifyEmail = vi.mocked(verifyEmail);
const mockedResendOtp = vi.mocked(resendOtp);
const mockedForgotPassword = vi.mocked(forgotPassword);
const mockedResetPassword = vi.mocked(resetPassword);

function renderAuthApp(initialEntry = '/login') {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/verify-email" element={<VerifyEmailPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          <Route path="/events" element={<div>Events home</div>} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>
  );
}

describe('OTP & Forgot Password Auth Flows', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe('LoginPage OTP & Forgot password link', () => {
    it('renders a "Forgot password?" link pointing to /forgot-password', () => {
      renderAuthApp('/login');
      const link = screen.getByRole('link', { name: /forgot password\?/i });
      expect(link).toHaveAttribute('href', '/forgot-password');
    });

    it('shows the OTP screen when login returns { otpRequired: true } and logs in after verifyLogin', async () => {
      mockedLogin.mockResolvedValue({ otpRequired: true, resendCooldownSeconds: 60 });
      mockedVerifyLogin.mockResolvedValue({
        token: 'otp-jwt-token',
        user: { id: 'u1', name: 'Alice', email: 'alice@example.com', role: 'user' },
      });

      const user = userEvent.setup();
      renderAuthApp('/login');

      await user.type(screen.getByLabelText('Email'), 'alice@example.com');
      await user.type(screen.getByLabelText('Password'), 'password123');
      await user.click(screen.getByRole('button', { name: 'Log in' }));

      expect(await screen.findByLabelText('OTP digit 1')).toBeInTheDocument();
      expect(localStorage.getItem('incubyte.token')).toBeNull();
      expect(screen.getByRole('button', { name: /resend code in 60s/i })).toBeDisabled();

      await user.type(screen.getByLabelText('OTP digit 1'), '123456');
      await user.click(screen.getByRole('button', { name: /verify & log in/i }));

      expect(mockedVerifyLogin).toHaveBeenCalledWith({
        email: 'alice@example.com',
        otp: '123456',
      });
      expect(await screen.findByText('Events home')).toBeInTheDocument();
      expect(localStorage.getItem('incubyte.token')).toBe('otp-jwt-token');
    });

    it('displays a clear error message when verifyLogin fails', async () => {
      mockedLogin.mockResolvedValue({ otpRequired: true });
      mockedVerifyLogin.mockRejectedValue(new Error('Invalid or expired OTP'));

      const user = userEvent.setup();
      renderAuthApp('/login');

      await user.type(screen.getByLabelText('Email'), 'alice@example.com');
      await user.type(screen.getByLabelText('Password'), 'password123');
      await user.click(screen.getByRole('button', { name: 'Log in' }));

      await user.type(await screen.findByLabelText('OTP digit 1'), '999999');
      await user.click(screen.getByRole('button', { name: /verify & log in/i }));

      expect(await screen.findByRole('alert')).toHaveTextContent('Invalid or expired OTP');
    });

    it('enables resend button after 60s countdown and calls resendOtp for login', async () => {
      vi.useFakeTimers();
      mockedLogin.mockResolvedValue({ otpRequired: true, resendCooldownSeconds: 60 });
      mockedResendOtp.mockResolvedValue({ message: 'OTP resent', resendCooldownSeconds: 60 });

      renderAuthApp('/login');

      fireEvent.change(screen.getByLabelText('Email'), {
        target: { value: 'alice@example.com' },
      });
      fireEvent.change(screen.getByLabelText('Password'), {
        target: { value: 'password123' },
      });
      await act(async () => {
        fireEvent.submit(screen.getByRole('button', { name: 'Log in' }).closest('form')!);
      });

      const disabledBtn = screen.getByRole('button', { name: /resend code in 60s/i });
      expect(disabledBtn).toBeDisabled();

      await act(async () => {
        vi.advanceTimersByTime(60_000);
      });

      const resendBtn = screen.getByRole('button', { name: /^resend code$/i });
      expect(resendBtn).toBeEnabled();

      await act(async () => {
        fireEvent.click(resendBtn);
      });

      expect(mockedResendOtp).toHaveBeenCalledWith({
        email: 'alice@example.com',
        purpose: 'login',
      });
      expect(screen.getByRole('button', { name: /resend code in 60s/i })).toBeDisabled();
    });
  });

  describe('RegisterPage email OTP verification', () => {
    it('shows OTP verification screen after register when otpRequired is true and redirects to login after verifying', async () => {
      mockedRegister.mockResolvedValue({
        otpRequired: true,
        user: {
          id: 'u1',
          name: 'Alice',
          email: 'alice@example.com',
          role: 'user',
          isVerified: false,
        },
      });
      mockedVerifyEmail.mockResolvedValue({
        message: 'Email verified successfully.',
      });

      const user = userEvent.setup();
      renderAuthApp('/register');

      await user.type(screen.getByLabelText('Name'), 'Alice');
      await user.type(screen.getByLabelText('Email'), 'alice@example.com');
      await user.type(screen.getByLabelText('Password'), 'password123');
      await user.click(screen.getByRole('button', { name: 'Sign up' }));

      expect(await screen.findByLabelText('OTP digit 1')).toBeInTheDocument();

      await user.type(screen.getByLabelText('OTP digit 1'), '654321');
      await user.click(screen.getByRole('button', { name: /verify email/i }));

      expect(mockedVerifyEmail).toHaveBeenCalledWith({
        email: 'alice@example.com',
        otp: '654321',
      });
      expect(await screen.findByText('Welcome back')).toBeInTheDocument();
    });

    it('shows an error alert when verifyEmail rejects and allows resend after 60s', async () => {
      vi.useFakeTimers();
      mockedRegister.mockResolvedValue({
        otpRequired: true,
        resendCooldownSeconds: 60,
        user: {
          id: 'u1',
          name: 'Alice',
          email: 'alice@example.com',
          role: 'user',
          isVerified: false,
        },
      });
      mockedVerifyEmail.mockRejectedValue(new Error('Invalid or expired OTP'));
      mockedResendOtp.mockResolvedValue({ message: 'Sent', resendCooldownSeconds: 60 });

      renderAuthApp('/register');

      fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Alice' } });
      fireEvent.change(screen.getByLabelText('Email'), {
        target: { value: 'alice@example.com' },
      });
      fireEvent.change(screen.getByLabelText('Password'), {
        target: { value: 'password123' },
      });
      await act(async () => {
        fireEvent.submit(screen.getByRole('button', { name: 'Sign up' }).closest('form')!);
      });

      fireEvent.paste(screen.getByLabelText('OTP digit 1'), {
        clipboardData: { getData: () => '111111' },
      });
      await act(async () => {
        fireEvent.submit(screen.getByRole('button', { name: /verify email/i }).closest('form')!);
      });

      expect(screen.getByRole('alert')).toHaveTextContent('Invalid or expired OTP');

      await act(async () => {
        vi.advanceTimersByTime(60_000);
      });

      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: /^resend code$/i }));
      });

      expect(mockedResendOtp).toHaveBeenCalledWith({
        email: 'alice@example.com',
        purpose: 'verify_email',
      });
    });
  });

  describe('ForgotPasswordPage and ResetPasswordPage', () => {
    it('submits forgot-password request and routes to reset-password with prefilled email', async () => {
      mockedForgotPassword.mockResolvedValue({
        message: 'If an account with that email exists, a password reset code has been sent.',
        resendCooldownSeconds: 60,
      });

      const user = userEvent.setup();
      renderAuthApp('/forgot-password');

      await user.type(screen.getByLabelText('Email'), 'alice@example.com');
      await user.click(screen.getByRole('button', { name: /send reset code/i }));

      expect(mockedForgotPassword).toHaveBeenCalledWith({ email: 'alice@example.com' });
      expect(
        await screen.findByText(/a password reset code has been sent/i)
      ).toBeInTheDocument();
      expect((screen.getByLabelText('Email') as HTMLInputElement).value).toBe(
        'alice@example.com'
      );
      expect(screen.getByRole('button', { name: /resend code in 60s/i })).toBeDisabled();
    });

    it('resets password with OTP on ResetPasswordPage and shows error when resetPassword fails', async () => {
      mockedResetPassword
        .mockRejectedValueOnce(new Error('Invalid or expired OTP'))
        .mockResolvedValueOnce({ message: 'Password has been reset successfully.' });

      const user = userEvent.setup();
      renderAuthApp('/reset-password?email=alice%40example.com');

      const emailInput = screen.getByLabelText('Email') as HTMLInputElement;
      expect(emailInput.value).toBe('alice@example.com');

      await user.type(screen.getByLabelText('OTP digit 1'), '222333');
      await user.type(screen.getByLabelText(/^new password$/i), 'newpass123');
      await user.type(screen.getByLabelText(/confirm password/i), 'newpass123');
      await user.click(screen.getByRole('button', { name: /reset password/i }));

      expect(await screen.findByRole('alert')).toHaveTextContent('Invalid or expired OTP');

      await user.click(screen.getByRole('button', { name: /reset password/i }));

      expect(mockedResetPassword).toHaveBeenCalledWith({
        email: 'alice@example.com',
        otp: '222333',
        newPassword: 'newpass123',
      });
      expect(await screen.findByText('Welcome back')).toBeInTheDocument();
      expect(screen.getByRole('status')).toHaveTextContent(
        /password has been reset successfully/i
      );
    });
  });
});
