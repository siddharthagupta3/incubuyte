import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider } from '../context/AuthContext';
import { ProtectedRoute } from '../components/ProtectedRoute';
import { LoginPage } from '../pages/LoginPage';
import { RegisterPage } from '../pages/RegisterPage';
import { VerifyEmailPage } from '../pages/VerifyEmailPage';

vi.mock('../lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../lib/api')>();
  return {
    ...actual,
    login: vi.fn(),
    verifyLogin: vi.fn(),
    register: vi.fn(),
    verifyEmail: vi.fn(),
  };
});

import { login, register, verifyEmail, verifyLogin } from '../lib/api';

const mockedLogin = vi.mocked(login);
const mockedVerifyLogin = vi.mocked(verifyLogin);
const mockedRegister = vi.mocked(register);
const mockedVerifyEmail = vi.mocked(verifyEmail);

function LocationDisplay() {
  const { pathname } = useLocation();
  return <div data-testid="location-display">{pathname}</div>;
}

function renderAuthRouter(initialEntry = '/login') {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <AuthProvider>
        <LocationDisplay />
        <Routes>
          <Route path="/" element={<div>Upcoming events home</div>} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/verify-email" element={<VerifyEmailPage />} />
          <Route path="/events" element={<div>Legacy events route</div>} />
          <Route
            path="/bookings"
            element={
              <ProtectedRoute>
                <div>My protected bookings</div>
              </ProtectedRoute>
            }
          />
        </Routes>
      </AuthProvider>
    </MemoryRouter>
  );
}

describe('Post-authentication redirect behavior', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
  });

  it('redirects to "/" after direct login when no protected destination was requested', async () => {
    mockedLogin.mockResolvedValue({
      token: 'jwt-direct',
      user: { id: 'u1', name: 'Alice', email: 'alice@example.com', role: 'user' },
    });

    const user = userEvent.setup();
    renderAuthRouter('/login');

    await user.type(screen.getByLabelText('Email'), 'alice@example.com');
    await user.type(screen.getByLabelText('Password'), 'password123');
    await user.click(screen.getByRole('button', { name: 'Log in' }));

    expect(await screen.findByText('Upcoming events home')).toBeInTheDocument();
    expect(screen.getByTestId('location-display')).toHaveTextContent(/^\/$/);
  });

  it('redirects to "/" after OTP login verification when no protected destination was requested', async () => {
    mockedLogin.mockResolvedValue({
      otpRequired: true,
      resendCooldownSeconds: 10,
    });
    mockedVerifyLogin.mockResolvedValue({
      token: 'jwt-otp',
      user: { id: 'u1', name: 'Alice', email: 'alice@example.com', role: 'user' },
    });

    const user = userEvent.setup();
    renderAuthRouter('/login');

    await user.type(screen.getByLabelText('Email'), 'alice@example.com');
    await user.type(screen.getByLabelText('Password'), 'password123');
    await user.click(screen.getByRole('button', { name: 'Log in' }));

    fireEvent.paste(await screen.findByLabelText('OTP digit 1'), {
      clipboardData: { getData: () => '123456' },
    });
    await user.click(screen.getByRole('button', { name: /verify & log in/i }));

    expect(await screen.findByText('Upcoming events home')).toBeInTheDocument();
    expect(screen.getByTestId('location-display')).toHaveTextContent(/^\/$/);
  });

  it('redirects to "/" after email verification when no protected destination was requested', async () => {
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
    mockedVerifyEmail.mockResolvedValue({ message: 'Email verified' });

    const user = userEvent.setup();
    renderAuthRouter('/register');

    await user.type(screen.getByLabelText('Name'), 'Alice');
    await user.type(screen.getByLabelText('Email'), 'alice@example.com');
    await user.type(screen.getByLabelText('Password'), 'password123');
    await user.click(screen.getByRole('button', { name: 'Sign up' }));

    expect(await screen.findByTestId('location-display')).toHaveTextContent(
      '/verify-email'
    );

    fireEvent.paste(screen.getByLabelText('OTP digit 1'), {
      clipboardData: { getData: () => '654321' },
    });
    await user.click(screen.getByRole('button', { name: /verify email/i }));

    expect(await screen.findByText('Upcoming events home')).toBeInTheDocument();
    expect(screen.getByTestId('location-display')).toHaveTextContent(/^\/$/);
  });

  it('returns to the originally requested protected page after OTP login verification', async () => {
    mockedLogin.mockResolvedValue({
      otpRequired: true,
      resendCooldownSeconds: 10,
    });
    mockedVerifyLogin.mockResolvedValue({
      token: 'jwt-protected',
      user: { id: 'u1', name: 'Alice', email: 'alice@example.com', role: 'user' },
    });

    const user = userEvent.setup();
    renderAuthRouter('/bookings');

    expect(await screen.findByText('Welcome back')).toBeInTheDocument();
    expect(screen.getByTestId('location-display')).toHaveTextContent('/login');

    await user.type(screen.getByLabelText('Email'), 'alice@example.com');
    await user.type(screen.getByLabelText('Password'), 'password123');
    await user.click(screen.getByRole('button', { name: 'Log in' }));

    fireEvent.paste(await screen.findByLabelText('OTP digit 1'), {
      clipboardData: { getData: () => '123456' },
    });
    await user.click(screen.getByRole('button', { name: /verify & log in/i }));

    expect(await screen.findByText('My protected bookings')).toBeInTheDocument();
    expect(screen.getByTestId('location-display')).toHaveTextContent('/bookings');
  });
});
