import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider } from '../context/AuthContext';
import { OtpInput } from '../components/OtpInput';
import { LoginPage } from '../pages/LoginPage';
import { RegisterPage } from '../pages/RegisterPage';
import { VerifyEmailPage } from '../pages/VerifyEmailPage';

vi.mock('../lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../lib/api')>();
  return {
    ...actual,
    register: vi.fn(),
    verifyEmail: vi.fn(),
    resendOtp: vi.fn(),
  };
});

import { register, resendOtp, verifyEmail } from '../lib/api';

const mockedRegister = vi.mocked(register);
const mockedVerifyEmail = vi.mocked(verifyEmail);
const mockedResendOtp = vi.mocked(resendOtp);

function LocationDisplay() {
  const { pathname, search } = useLocation();
  return <div data-testid="location-display">{`${pathname}${search}`}</div>;
}

function renderVerifyFlow(initialEntry = '/register') {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <AuthProvider>
        <LocationDisplay />
        <Routes>
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/verify-email" element={<VerifyEmailPage />} />
          <Route path="/login" element={<LoginPage />} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>
  );
}

describe('Shared OtpInput component', () => {
  it('renders 6 numeric inputs, auto-focuses on mount and next digit, and ignores non-digits', async () => {
    const onChange = vi.fn();
    let value = '';
    const { rerender } = render(
      <OtpInput
        value={value}
        onChange={(next) => {
          value = next;
          onChange(next);
        }}
        autoFocus
      />
    );

    const digits = Array.from({ length: 6 }, (_, i) =>
      screen.getByLabelText(`OTP digit ${i + 1}`)
    ) as HTMLInputElement[];

    expect(digits).toHaveLength(6);
    expect(digits[0]).toHaveFocus();
    digits.forEach((input) => {
      expect(input).toHaveAttribute('inputMode', 'numeric');
      expect(input).toHaveAttribute('maxLength', '1');
    });

    const user = userEvent.setup();
    await user.type(digits[0], 'a');
    expect(onChange).not.toHaveBeenCalled();
    expect(digits[0]).toHaveFocus();

    await user.type(digits[0], '4');
    expect(onChange).toHaveBeenLastCalledWith('4');
    rerender(<OtpInput value={value} onChange={(next) => { value = next; onChange(next); }} />);
    expect(digits[1]).toHaveFocus();

    await user.type(digits[1], '2');
    expect(onChange).toHaveBeenLastCalledWith('42');
    rerender(<OtpInput value={value} onChange={(next) => { value = next; onChange(next); }} />);
    expect(digits[2]).toHaveFocus();
  });

  it('supports pasting a 6-digit OTP across boxes and strips non-numeric characters', () => {
    const onChange = vi.fn();
    render(<OtpInput value="" onChange={onChange} />);

    const firstDigit = screen.getByLabelText('OTP digit 1');
    fireEvent.paste(firstDigit, {
      clipboardData: {
        getData: () => ' 65-4321 ',
      },
    });

    expect(onChange).toHaveBeenCalledWith('654321');
  });
});

describe('Register -> /verify-email OTP flow', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('routes to /verify-email after register, verifies 6-digit pasted OTP, and redirects to /login with a success message', async () => {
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
    });
    mockedVerifyEmail.mockResolvedValue({
      message: 'Email verified successfully',
    });

    const user = userEvent.setup();
    renderVerifyFlow('/register');

    await user.type(screen.getByLabelText('Name'), 'Alice');
    await user.type(screen.getByLabelText('Email'), 'alice@example.com');
    await user.type(screen.getByLabelText('Password'), 'password123');
    await user.click(screen.getByRole('button', { name: 'Sign up' }));

    expect(await screen.findByTestId('location-display')).toHaveTextContent(
      '/verify-email'
    );
    expect(screen.getByRole('button', { name: /resend code in 10s/i })).toBeDisabled();

    fireEvent.paste(screen.getByLabelText('OTP digit 1'), {
      clipboardData: { getData: () => '654321' },
    });

    await user.click(screen.getByRole('button', { name: /verify email/i }));

    expect(mockedVerifyEmail).toHaveBeenCalledWith({
      email: 'alice@example.com',
      otp: '654321',
    });

    expect(await screen.findByText('Welcome back')).toBeInTheDocument();
    expect(screen.getByTestId('location-display')).toHaveTextContent('/login');
    expect(screen.getByRole('status')).toHaveTextContent(/verified/i);
  });

  it('shows clear errors for wrong/expired OTP, too many attempts, and wait N seconds, and supports resend countdown', async () => {
    vi.useFakeTimers();
    mockedVerifyEmail
      .mockRejectedValueOnce(new Error('Invalid or expired OTP'))
      .mockRejectedValueOnce(
        new Error('Too many invalid OTP attempts; please request a new OTP')
      );
    mockedResendOtp
      .mockRejectedValueOnce(new Error('Please wait 8s before requesting another OTP'))
      .mockResolvedValueOnce({ message: 'OTP sent', resendCooldownSeconds: 10 });

    renderVerifyFlow('/verify-email?email=alice%40example.com');

    fireEvent.paste(screen.getByLabelText('OTP digit 1'), {
      clipboardData: { getData: () => '111111' },
    });
    await act(async () => {
      fireEvent.submit(
        screen.getByRole('button', { name: /verify email/i }).closest('form')!
      );
    });
    expect(screen.getByRole('alert')).toHaveTextContent('Invalid or expired OTP');

    await act(async () => {
      fireEvent.submit(
        screen.getByRole('button', { name: /verify email/i }).closest('form')!
      );
    });
    expect(screen.getByRole('alert')).toHaveTextContent(/too many invalid otp attempts/i);

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /^resend code$/i }));
    });
    expect(screen.getByRole('alert')).toHaveTextContent(/wait 8s/i);

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /^resend code$/i }));
    });
    expect(mockedResendOtp).toHaveBeenLastCalledWith({
      email: 'alice@example.com',
      purpose: 'verify_email',
    });
    expect(screen.getByRole('button', { name: /resend code in 10s/i })).toBeDisabled();

    await act(async () => {
      vi.advanceTimersByTime(10_000);
    });
    expect(screen.getByRole('button', { name: /^resend code$/i })).toBeEnabled();
  });
});
