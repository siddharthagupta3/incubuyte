import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider } from '../context/AuthContext';
import { Navbar } from '../components/Navbar';
import { ProtectedRoute } from '../components/ProtectedRoute';
import { AuthPage } from '../pages/AuthPage';
import { VerifyEmailPage } from '../pages/VerifyEmailPage';

vi.mock('../lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../lib/api')>();
  return {
    ...actual,
    login: vi.fn(),
    verifyLogin: vi.fn(),
    register: vi.fn(),
  };
});

import { login, register, verifyLogin } from '../lib/api';

const mockedLogin = vi.mocked(login);
const mockedVerifyLogin = vi.mocked(verifyLogin);
const mockedRegister = vi.mocked(register);

function LocationDisplay() {
  const { pathname } = useLocation();
  return <div data-testid="location-display">{pathname}</div>;
}

function renderAuthShell(initialEntry = '/login') {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <AuthProvider>
        <Navbar />
        <LocationDisplay />
        <Routes>
          <Route path="/" element={<div>Upcoming events home</div>} />
          <Route path="/login" element={<AuthPage />} />
          <Route path="/register" element={<AuthPage />} />
          <Route path="/verify-email" element={<VerifyEmailPage />} />
          <Route
            path="/bookings"
            element={
              <ProtectedRoute>
                <div>Bookings page</div>
              </ProtectedRoute>
            }
          />
        </Routes>
      </AuthProvider>
    </MemoryRouter>
  );
}

describe('Unified AuthPage (Log in / Sign up tabs)', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
  });

  it('shows Log in tab active on /login and Sign up tab active on /register inside the same card', () => {
    renderAuthShell('/login');

    const loginTab = screen.getByRole('tab', { name: 'Log in' });
    const signupTab = screen.getByRole('tab', { name: 'Sign up' });

    expect(loginTab).toHaveAttribute('aria-selected', 'true');
    expect(signupTab).toHaveAttribute('aria-selected', 'false');
    expect(screen.getByRole('heading', { name: 'Welcome back' })).toBeInTheDocument();
    expect(screen.queryByLabelText('Name')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /forgot password\?/i })).toHaveAttribute(
      'href',
      '/forgot-password'
    );
  });

  it('shows Sign up tab active when landing directly on /register', () => {
    renderAuthShell('/register');

    expect(screen.getByRole('tab', { name: 'Sign up' })).toHaveAttribute(
      'aria-selected',
      'true'
    );
    expect(screen.getByRole('tab', { name: 'Log in' })).toHaveAttribute(
      'aria-selected',
      'false'
    );
    expect(screen.getByRole('heading', { name: 'Create your account' })).toBeInTheDocument();
    expect(screen.getByLabelText('Name')).toBeInTheDocument();
  });

  it('syncs the URL when switching tabs via tab buttons or Navbar links without reloading', async () => {
    const user = userEvent.setup();
    renderAuthShell('/login');

    await user.click(screen.getByRole('tab', { name: 'Sign up' }));
    expect(screen.getByTestId('location-display')).toHaveTextContent('/register');
    expect(screen.getByRole('tab', { name: 'Sign up' })).toHaveAttribute(
      'aria-selected',
      'true'
    );
    expect(screen.getByLabelText('Name')).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Log in' }));
    expect(screen.getByTestId('location-display')).toHaveTextContent('/login');
    expect(screen.getByRole('tab', { name: 'Log in' })).toHaveAttribute(
      'aria-selected',
      'true'
    );
    expect(screen.queryByLabelText('Name')).not.toBeInTheDocument();

    await user.click(screen.getByRole('link', { name: 'Sign up' }));
    expect(screen.getByTestId('location-display')).toHaveTextContent('/register');
    expect(screen.getByRole('tab', { name: 'Sign up' })).toHaveAttribute(
      'aria-selected',
      'true'
    );
  });

  it('submits Log in form with OTP and redirects back to protected route or "/"', async () => {
    mockedLogin.mockResolvedValue({
      otpRequired: true,
      resendCooldownSeconds: 10,
    });
    mockedVerifyLogin.mockResolvedValue({
      token: 'jwt-from-tabs',
      user: { id: 'u1', name: 'Alice', email: 'alice@example.com', role: 'user' },
    });

    const user = userEvent.setup();
    renderAuthShell('/bookings');

    expect(screen.getByTestId('location-display')).toHaveTextContent('/login');

    await user.type(screen.getByLabelText('Email'), 'alice@example.com');
    await user.type(screen.getByLabelText('Password'), 'password123');
    await user.click(screen.getByRole('button', { name: 'Log in' }));

    fireEvent.paste(await screen.findByLabelText('OTP digit 1'), {
      clipboardData: { getData: () => '123456' },
    });
    await user.click(screen.getByRole('button', { name: /verify & log in/i }));

    expect(await screen.findByText('Bookings page')).toBeInTheDocument();
    expect(screen.getByTestId('location-display')).toHaveTextContent('/bookings');
  });

  it('submits Sign up form after switching tabs and navigates to /verify-email', async () => {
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

    const user = userEvent.setup();
    renderAuthShell('/login');

    await user.click(screen.getByRole('tab', { name: 'Sign up' }));
    await user.type(screen.getByLabelText('Name'), 'Alice');
    await user.type(screen.getByLabelText('Email'), 'alice@example.com');
    await user.type(screen.getByLabelText('Password'), 'password123');
    await user.click(screen.getByRole('button', { name: 'Sign up' }));

    expect(mockedRegister).toHaveBeenCalledWith({
      name: 'Alice',
      email: 'alice@example.com',
      password: 'password123',
    });
    expect(screen.getByTestId('location-display')).toHaveTextContent('/verify-email');
    expect(await screen.findByLabelText('OTP digit 1')).toBeInTheDocument();
  });
});
