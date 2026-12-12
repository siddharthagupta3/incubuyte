import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '../context/AuthContext';
import { LoginPage } from '../pages/LoginPage';

vi.mock('../lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../lib/api')>();
  return {
    ...actual,
    login: vi.fn(),
    register: vi.fn(),
  };
});

import { login } from '../lib/api';

const mockedLogin = vi.mocked(login);

function renderLogin() {
  return render(
    <MemoryRouter initialEntries={['/login']}>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/events" element={<div>Events home</div>} />
          <Route path="/bookings" element={<div>Bookings page</div>} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>
  );
}

describe('LoginPage', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
  });

  it('requires email and password before submitting', () => {
    renderLogin();
    expect(screen.getByLabelText('Email')).toBeRequired();
    expect(screen.getByLabelText('Password')).toBeRequired();
  });

  it('calls the API and navigates home on successful login', async () => {
    mockedLogin.mockResolvedValue({
      token: 'jwt-token',
      user: { id: 'u1', name: 'Test', email: 't@t.dev', role: 'user' },
    });
    const user = userEvent.setup();
    renderLogin();

    await user.type(screen.getByLabelText('Email'), 't@t.dev');
    await user.type(screen.getByLabelText('Password'), 'password123');
    await user.click(screen.getByRole('button', { name: 'Log in' }));

    expect(mockedLogin).toHaveBeenCalledWith({
      email: 't@t.dev',
      password: 'password123',
    });
    expect(await screen.findByText('Events home')).toBeInTheDocument();
    expect(localStorage.getItem('incubyte.token')).toBe('jwt-token');
  });

  it('shows the backend error message on failed login', async () => {
    mockedLogin.mockRejectedValue(new Error('Invalid email or password'));
    const user = userEvent.setup();
    renderLogin();

    await user.type(screen.getByLabelText('Email'), 't@t.dev');
    await user.type(screen.getByLabelText('Password'), 'wrong');
    await user.click(screen.getByRole('button', { name: 'Log in' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Invalid email or password'
    );
    expect(screen.queryByText('Events home')).not.toBeInTheDocument();
  });
});
