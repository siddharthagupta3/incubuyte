import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider } from '../context/AuthContext';
import { LoginPage } from '../pages/LoginPage';

vi.mock('../lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../lib/api')>();
  return {
    ...actual,
    login: vi.fn(),
    verifyLogin: vi.fn(),
    resendOtp: vi.fn(),
  };
});

import { login, resendOtp, verifyLogin } from '../lib/api';

const mockedLogin = vi.mocked(login);
const mockedVerifyLogin = vi.mocked(verifyLogin);
const mockedResendOtp = vi.mocked(resendOtp);

function LocationDisplay() {
  const { pathname } = useLocation();
  return <div data-testid="location-display">{pathname}</div>;
}

function renderLoginFlow(
  initialEntry: string | { pathname: string; state?: { from?: string } } = '/login'
) {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <AuthProvider>
        <LocationDisplay />
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/events" element={<div>Event dashboard</div>} />
          <Route path="/bookings" element={<div>Bookings page</div>} />
          <Route path="/" element={<div>Landing page</div>} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>
  );
}

describe('Login OTP flow & dashboard redirect', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
  });

  it('redirects to the event dashboard (/events) after verifying login OTP', async () => {
    mockedLogin.mockResolvedValue({
      otpRequired: true,
      resendCooldownSeconds: 10,
    });
    mockedVerifyLogin.mockResolvedValue({
      token: 'jwt-after-otp',
      user: { id: 'u1', name: 'Alice', email: 'alice@example.com', role: 'user' },
    });

    const user = userEvent.setup();
    renderLoginFlow('/login');

    await user.type(screen.getByLabelText('Email'), 'alice@example.com');
    await user.type(screen.getByLabelText('Password'), 'password123');
    await user.click(screen.getByRole('button', { name: 'Log in' }));

    expect(await screen.findByLabelText('OTP digit 1')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /resend code in 10s/i })).toBeDisabled();
    expect(localStorage.getItem('incubyte.token')).toBeNull();

    fireEvent.paste(screen.getByLabelText('OTP digit 1'), {
      clipboardData: { getData: () => '123456' },
    });
    await user.click(screen.getByRole('button', { name: /verify & log in/i }));

    expect(mockedVerifyLogin).toHaveBeenCalledWith({
      email: 'alice@example.com',
      otp: '123456',
    });
    expect(await screen.findByText('Event dashboard')).toBeInTheDocument();
    expect(screen.getByTestId('location-display')).toHaveTextContent('/events');
    expect(localStorage.getItem('incubyte.token')).toBe('jwt-after-otp');
  });

  it('stores JWT directly and redirects to /events when OTP_ENABLED=false (token returned directly)', async () => {
    mockedLogin.mockResolvedValue({
      token: 'direct-jwt',
      user: { id: 'u1', name: 'Alice', email: 'alice@example.com', role: 'user' },
    });

    const user = userEvent.setup();
    renderLoginFlow('/login');

    await user.type(screen.getByLabelText('Email'), 'alice@example.com');
    await user.type(screen.getByLabelText('Password'), 'password123');
    await user.click(screen.getByRole('button', { name: 'Log in' }));

    expect(await screen.findByText('Event dashboard')).toBeInTheDocument();
    expect(screen.getByTestId('location-display')).toHaveTextContent('/events');
    expect(localStorage.getItem('incubyte.token')).toBe('direct-jwt');
    expect(mockedVerifyLogin).not.toHaveBeenCalled();
  });

  it('preserves intended destination when redirected from a protected route', async () => {
    mockedLogin.mockResolvedValue({
      otpRequired: true,
      resendCooldownSeconds: 10,
    });
    mockedVerifyLogin.mockResolvedValue({
      token: 'jwt-bookings',
      user: { id: 'u1', name: 'Alice', email: 'alice@example.com', role: 'user' },
    });
    mockedResendOtp.mockResolvedValue({ message: 'Sent', resendCooldownSeconds: 10 });

    const user = userEvent.setup();
    renderLoginFlow({ pathname: '/login', state: { from: '/bookings' } });

    await user.type(screen.getByLabelText('Email'), 'alice@example.com');
    await user.type(screen.getByLabelText('Password'), 'password123');
    await user.click(screen.getByRole('button', { name: 'Log in' }));

    fireEvent.paste(await screen.findByLabelText('OTP digit 1'), {
      clipboardData: { getData: () => '654321' },
    });
    await user.click(screen.getByRole('button', { name: /verify & log in/i }));

    expect(await screen.findByText('Bookings page')).toBeInTheDocument();
    expect(screen.getByTestId('location-display')).toHaveTextContent('/bookings');
  });
});
