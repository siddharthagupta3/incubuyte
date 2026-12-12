import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '../context/AuthContext';
import { LoginPage } from '../pages/LoginPage';
import { RegisterPage } from '../pages/RegisterPage';
import { VerifyEmailPage } from '../pages/VerifyEmailPage';
import { ResetPasswordPage } from '../pages/ResetPasswordPage';

vi.mock('../lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../lib/api')>();
  return {
    ...actual,
    login: vi.fn(),
    register: vi.fn(),
    resendOtp: vi.fn(),
    forgotPassword: vi.fn(),
  };
});

import { forgotPassword, login, register, resendOtp } from '../lib/api';

const mockedLogin = vi.mocked(login);
const mockedRegister = vi.mocked(register);
const mockedResendOtp = vi.mocked(resendOtp);
const mockedForgotPassword = vi.mocked(forgotPassword);

function renderApp(initialEntry: string) {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/verify-email" element={<VerifyEmailPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>
  );
}

describe('Frontend dynamic OTP resend countdown from backend response', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows the resendCooldownSeconds returned by login API and uses new cooldown after resend', async () => {
    vi.useFakeTimers();
    mockedLogin.mockResolvedValue({
      otpRequired: true,
      resendCooldownSeconds: 10,
    } as never);
    mockedResendOtp.mockResolvedValue({
      message: 'OTP sent',
      resendCooldownSeconds: 15,
    } as never);

    renderApp('/login');

    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: 'alice@example.com' },
    });
    fireEvent.change(screen.getByLabelText('Password'), {
      target: { value: 'password123' },
    });
    await act(async () => {
      fireEvent.submit(screen.getByRole('button', { name: 'Log in' }).closest('form')!);
    });

    const countdownBtn = screen.getByRole('button', { name: /resend code in 10s/i });
    expect(countdownBtn).toBeDisabled();

    await act(async () => {
      vi.advanceTimersByTime(10_000);
    });

    const resendBtn = screen.getByRole('button', { name: /^resend code$/i });
    expect(resendBtn).toBeEnabled();

    await act(async () => {
      fireEvent.click(resendBtn);
    });

    expect(screen.getByRole('button', { name: /resend code in 15s/i })).toBeDisabled();
  });

  it('shows the resendCooldownSeconds returned by register API', async () => {
    vi.useFakeTimers();
    mockedRegister.mockResolvedValue({
      otpRequired: true,
      resendCooldownSeconds: 10,
      user: {
        id: 'u1',
        name: 'Alice',
        email: 'alice@example.com',
        role: 'user',
        isVerified: false,
      },
    } as never);

    renderApp('/register');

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

    expect(screen.getByRole('button', { name: /resend code in 10s/i })).toBeDisabled();
  });

  it('uses resendCooldownSeconds returned by forgotPassword when resending on ResetPasswordPage', async () => {
    vi.useFakeTimers();
    mockedForgotPassword.mockResolvedValue({
      message: 'Sent',
      resendCooldownSeconds: 12,
    } as never);

    renderApp('/reset-password?email=alice%40example.com');

    await act(async () => {
      vi.advanceTimersByTime(60_000);
    });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /^resend code$/i }));
    });

    expect(screen.getByRole('button', { name: /resend code in 12s/i })).toBeDisabled();
  });
});
