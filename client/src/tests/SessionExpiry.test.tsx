import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from '../context/AuthContext';
import { ProtectedRoute } from '../components/ProtectedRoute';
import { BookEventPage } from '../pages/BookEventPage';
import { apiClient, createBooking } from '../lib/api';

function makeJwtWithExp(expSeconds: number): string {
  const header = btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = btoa(
    JSON.stringify({ sub: 'u1', email: 'user@incubyte.dev', role: 'user', exp: expSeconds })
  );
  return `${header}.${payload}.signature`;
}

const sampleEvent = {
  id: 'e1',
  code: 'JAZZ-1',
  title: 'Jazz Night',
  description: 'Live jazz concert.',
  category: 'concert' as const,
  venue: 'City Hall',
  startTime: new Date(Date.now() + 86_400_000 * 3).toISOString(),
  price: 45,
  totalSeats: 100,
  availableSeats: 50,
};

const demoUser = {
  id: 'u1',
  name: 'Demo User',
  email: 'user@incubyte.dev',
  role: 'user' as const,
};

function LoginProbe() {
  const location = useLocation();
  const { isAuthenticated } = useAuth();
  const from = (location.state as { from?: string } | null)?.from ?? '';
  return (
    <div>
      <div>Login Screen</div>
      <div data-testid="login-from">{from}</div>
      <div data-testid="auth-state">{String(isAuthenticated)}</div>
    </div>
  );
}

describe('Session expiry & 401 token cleanup on protected booking actions', () => {
  const originalAdapter = apiClient.defaults.adapter;

  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    apiClient.defaults.adapter = originalAdapter;
  });

  it('redirects to /login and clears user when incubyte.token is missing on load', () => {
    localStorage.setItem('incubyte.user', JSON.stringify(demoUser));

    render(
      <MemoryRouter initialEntries={['/events/e1/book']}>
        <AuthProvider>
          <Routes>
            <Route path="/login" element={<LoginProbe />} />
            <Route
              path="/events/:id/book"
              element={
                <ProtectedRoute>
                  <div>Booking Page</div>
                </ProtectedRoute>
              }
            />
          </Routes>
        </AuthProvider>
      </MemoryRouter>
    );

    expect(screen.getByText('Login Screen')).toBeInTheDocument();
    expect(screen.getByTestId('login-from')).toHaveTextContent('/events/e1/book');
    expect(screen.getByTestId('auth-state')).toHaveTextContent('false');
    expect(localStorage.getItem('incubyte.user')).toBeNull();
  });

  it('clears expired JWT and redirects to /login before booking when token exp has passed', () => {
    const expiredJwt = makeJwtWithExp(Math.floor(Date.now() / 1000) - 120);
    localStorage.setItem('incubyte.token', expiredJwt);
    localStorage.setItem('incubyte.user', JSON.stringify(demoUser));

    render(
      <MemoryRouter initialEntries={['/events/e1/book']}>
        <AuthProvider>
          <Routes>
            <Route path="/login" element={<LoginProbe />} />
            <Route
              path="/events/:id/book"
              element={
                <ProtectedRoute>
                  <div>Booking Page</div>
                </ProtectedRoute>
              }
            />
          </Routes>
        </AuthProvider>
      </MemoryRouter>
    );

    expect(screen.getByText('Login Screen')).toBeInTheDocument();
    expect(screen.getByTestId('login-from')).toHaveTextContent('/events/e1/book');
    expect(localStorage.getItem('incubyte.token')).toBeNull();
    expect(localStorage.getItem('incubyte.user')).toBeNull();
  });

  it('clears stale session and logs out when authenticated POST /api/bookings fails with 401', async () => {
    const user = userEvent.setup();
    const validJwt = makeJwtWithExp(Math.floor(Date.now() / 1000) + 3600);
    localStorage.setItem('incubyte.token', validJwt);
    localStorage.setItem('incubyte.user', JSON.stringify(demoUser));

    apiClient.defaults.adapter = vi.fn().mockResolvedValue({
      status: 401,
      statusText: 'Unauthorized',
      headers: {},
      config: {},
      data: { error: 'Invalid or expired token' },
    });

    render(
      <MemoryRouter initialEntries={[{ pathname: '/events/e1/book', state: { event: sampleEvent } }]}>
        <AuthProvider>
          <Routes>
            <Route path="/login" element={<LoginProbe />} />
            <Route
              path="/events/:id/book"
              element={
                <ProtectedRoute>
                  <BookEventPage />
                </ProtectedRoute>
              }
            />
          </Routes>
        </AuthProvider>
      </MemoryRouter>
    );

    await user.click(screen.getByRole('button', { name: /confirm demo payment/i }));

    await waitFor(() => {
      expect(screen.getByText('Login Screen')).toBeInTheDocument();
    });
    expect(screen.getByTestId('login-from')).toHaveTextContent('/events/e1/book');
    expect(localStorage.getItem('incubyte.token')).toBeNull();
    expect(localStorage.getItem('incubyte.user')).toBeNull();
  });

  it('does not clear session on non-401 errors such as 409 conflict', async () => {
    const validJwt = makeJwtWithExp(Math.floor(Date.now() / 1000) + 3600);
    localStorage.setItem('incubyte.token', validJwt);
    localStorage.setItem('incubyte.user', JSON.stringify(demoUser));

    apiClient.defaults.adapter = vi.fn().mockResolvedValue({
      status: 409,
      statusText: 'Conflict',
      headers: {},
      config: {},
      data: { error: 'Not enough seats available' },
    });

    await expect(createBooking({ eventId: 'e1', tickets: 2 })).rejects.toThrow(
      'Not enough seats available'
    );
    expect(localStorage.getItem('incubyte.token')).toBe(validJwt);
    expect(localStorage.getItem('incubyte.user')).not.toBeNull();
  });
});
