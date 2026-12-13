import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '../context/AuthContext';
import { ProtectedRoute } from '../components/ProtectedRoute';
import { AdminRoute } from '../components/AdminRoute';
import { AuthPage } from '../pages/AuthPage';

function setUser(role: 'user' | 'admin') {
  localStorage.setItem('incubyte.token', 'test-jwt');
  localStorage.setItem(
    'incubyte.user',
    JSON.stringify({ id: 'u1', name: 'T', email: 't@t.dev', role })
  );
}

function renderAt(path: string, role: 'user' | 'admin' | null) {
  localStorage.clear();
  if (role) setUser(role);
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<AuthPage />} />
          <Route
            path="/bookings"
            element={
              <ProtectedRoute>
                <div>Bookings content</div>
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin"
            element={
              <AdminRoute>
                <div>Admin content</div>
              </AdminRoute>
            }
          />
        </Routes>
      </AuthProvider>
    </MemoryRouter>
  );
}

describe('ProtectedRoute', () => {
  it('redirects guests to /login', () => {
    renderAt('/bookings', null);
    expect(screen.getByRole('heading', { name: 'Welcome back' })).toBeInTheDocument();
    expect(screen.queryByText('Bookings content')).not.toBeInTheDocument();
  });

  it('renders children for authenticated users', () => {
    renderAt('/bookings', 'user');
    expect(screen.getByText('Bookings content')).toBeInTheDocument();
  });
});

describe('AdminRoute', () => {
  it('redirects guests to /login', () => {
    renderAt('/admin', null);
    expect(screen.getByRole('heading', { name: 'Welcome back' })).toBeInTheDocument();
  });

  it('redirects normal users away from admin pages', () => {
    renderAt('/admin', 'user');
    // No matching route renders for '/' fallback here; admin content must be absent.
    expect(screen.queryByText('Admin content')).not.toBeInTheDocument();
  });

  it('renders children for admins', () => {
    renderAt('/admin', 'admin');
    expect(screen.getByText('Admin content')).toBeInTheDocument();
  });
});
