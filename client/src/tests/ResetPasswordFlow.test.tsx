import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider } from '../context/AuthContext';
import { ForgotPasswordPage } from '../pages/ForgotPasswordPage';
import { LoginPage } from '../pages/LoginPage';
import { ResetPasswordPage } from '../pages/ResetPasswordPage';

vi.mock('../lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../lib/api')>();
  return {
    ...actual,
    forgotPassword: vi.fn(),
    resetPassword: vi.fn(),
  };
});

import { forgotPassword, resetPassword } from '../lib/api';

const mockedForgotPassword = vi.mocked(forgotPassword);
const mockedResetPassword = vi.mocked(resetPassword);

function LocationDisplay() {
  const { pathname, search } = useLocation();
  return <div data-testid="location-display">{`${pathname}${search}`}</div>;
}

function renderResetFlow(initialEntry = '/forgot-password') {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <AuthProvider>
        <LocationDisplay />
        <Routes>
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          <Route path="/login" element={<LoginPage />} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>
  );
}

describe('Forgot -> Reset Password flow', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('routes from /forgot-password to /reset-password with prefilled email, shared OtpInput, confirm password, and redirects to /login on success', async () => {
    mockedForgotPassword.mockResolvedValue({
      message: 'If an account exists, a password reset code has been sent.',
      resendCooldownSeconds: 10,
    });
    mockedResetPassword.mockResolvedValue({
      message: 'Password has been reset successfully.',
    });

    const user = userEvent.setup();
    renderResetFlow('/forgot-password');

    await user.type(screen.getByLabelText('Email'), 'alice@example.com');
    await user.click(screen.getByRole('button', { name: /send reset code/i }));

    expect(mockedForgotPassword).toHaveBeenCalledWith({ email: 'alice@example.com' });
    expect(await screen.findByTestId('location-display')).toHaveTextContent(
      '/reset-password?email=alice%40example.com'
    );
    expect((screen.getByLabelText('Email') as HTMLInputElement).value).toBe(
      'alice@example.com'
    );
    expect(screen.getByLabelText('OTP digit 1')).toBeInTheDocument();
    expect(screen.getByLabelText(/^new password$/i)).toHaveAttribute('minLength', '6');
    expect(screen.getByLabelText(/confirm password/i)).toHaveAttribute('minLength', '6');
    expect(screen.getByRole('button', { name: /resend code in 10s/i })).toBeDisabled();

    fireEvent.paste(screen.getByLabelText('OTP digit 1'), {
      clipboardData: { getData: () => '222333' },
    });
    await user.type(screen.getByLabelText(/^new password$/i), 'newpass123');
    await user.type(screen.getByLabelText(/confirm password/i), 'newpass123');
    await user.click(screen.getByRole('button', { name: /reset password/i }));

    expect(mockedResetPassword).toHaveBeenCalledWith({
      email: 'alice@example.com',
      otp: '222333',
      newPassword: 'newpass123',
    });

    expect(await screen.findByText('Welcome back')).toBeInTheDocument();
    expect(screen.getByTestId('location-display')).toHaveTextContent('/login');
    expect(screen.getByRole('status')).toHaveTextContent(
      /password has been reset successfully/i
    );
  });

  it('rejects mismatched new password and confirm password without calling resetPassword API', async () => {
    const user = userEvent.setup();
    renderResetFlow('/reset-password?email=alice%40example.com');

    fireEvent.paste(screen.getByLabelText('OTP digit 1'), {
      clipboardData: { getData: () => '222333' },
    });
    await user.type(screen.getByLabelText(/^new password$/i), 'newpass123');
    await user.type(screen.getByLabelText(/confirm password/i), 'different123');
    await user.click(screen.getByRole('button', { name: /reset password/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/do not match/i);
    expect(mockedResetPassword).not.toHaveBeenCalled();
  });

  it('shows backend reset errors and supports resend with dynamic countdown on ResetPasswordPage', async () => {
    vi.useFakeTimers();
    mockedResetPassword.mockRejectedValue(new Error('Invalid or expired OTP'));
    mockedForgotPassword.mockResolvedValue({
      message: 'Sent',
      resendCooldownSeconds: 10,
    });

    renderResetFlow('/reset-password?email=alice%40example.com');

    fireEvent.paste(screen.getByLabelText('OTP digit 1'), {
      clipboardData: { getData: () => '999999' },
    });
    fireEvent.change(screen.getByLabelText(/^new password$/i), {
      target: { value: 'newpass123' },
    });
    fireEvent.change(screen.getByLabelText(/confirm password/i), {
      target: { value: 'newpass123' },
    });

    await act(async () => {
      fireEvent.submit(
        screen.getByRole('button', { name: /reset password/i }).closest('form')!
      );
    });
    expect(screen.getByRole('alert')).toHaveTextContent('Invalid or expired OTP');

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /^resend code$/i }));
    });
    expect(mockedForgotPassword).toHaveBeenCalledWith({ email: 'alice@example.com' });
    expect(screen.getByRole('button', { name: /resend code in 10s/i })).toBeDisabled();

    await act(async () => {
      vi.advanceTimersByTime(10_000);
    });
    expect(screen.getByRole('button', { name: /^resend code$/i })).toBeEnabled();
  });
});
