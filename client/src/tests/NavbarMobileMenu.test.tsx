import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '../context/AuthContext';
import { Navbar } from '../components/Navbar';

function seedAuthUser(role: 'user' | 'admin') {
  localStorage.setItem('incubyte.token', 'test-jwt');
  localStorage.setItem(
    'incubyte.user',
    JSON.stringify({
      id: 'u1',
      name: 'Siddhartha Gupta',
      email: 'sid@example.com',
      role,
    })
  );
}

function renderNavbar(initialRoute = '/') {
  return render(
    <MemoryRouter initialEntries={[initialRoute]}>
      <AuthProvider>
        <Navbar />
        <Link to="/other">External route trigger</Link>
        <Routes>
          <Route path="/" element={<div>Home view</div>} />
          <Route path="/events" element={<div>Events view</div>} />
          <Route path="/bookings" element={<div>Bookings view</div>} />
          <Route path="/admin" element={<div>Admin view</div>} />
          <Route path="/login" element={<div>Login view</div>} />
          <Route path="/register" element={<div>Register view</div>} />
          <Route path="/other" element={<div>Other view</div>} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>
  );
}

describe('Navbar mobile hamburger menu (< md)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('is closed initially with an accessible toggle button and opens/closes on click', async () => {
    const user = userEvent.setup();
    renderNavbar();

    const openButton = screen.getByRole('button', { name: /open menu/i });
    expect(openButton.tagName).toBe('BUTTON');
    expect(openButton).toHaveAttribute('aria-expanded', 'false');
    expect(openButton.className).toMatch(/\bmd:hidden\b/);

    const menuId = openButton.getAttribute('aria-controls');
    expect(menuId).toBeTruthy();
    expect(document.getElementById(menuId!)).not.toBeInTheDocument();

    await user.click(openButton);

    const closeButton = screen.getByRole('button', { name: /close menu/i });
    expect(closeButton).toHaveAttribute('aria-expanded', 'true');
    const mobileMenu = document.getElementById(menuId!);
    expect(mobileMenu).toBeInTheDocument();

    await user.click(closeButton);
    expect(screen.getByRole('button', { name: /open menu/i })).toHaveAttribute(
      'aria-expanded',
      'false'
    );
    expect(document.getElementById(menuId!)).not.toBeInTheDocument();
  });

  it('shows only guest links inside the open mobile menu when logged out', async () => {
    const user = userEvent.setup();
    renderNavbar();

    const toggle = screen.getByRole('button', { name: /open menu/i });
    const menuId = toggle.getAttribute('aria-controls')!;
    await user.click(toggle);

    const mobileMenu = document.getElementById(menuId)!;
    const scope = within(mobileMenu);
    expect(scope.getByRole('link', { name: /^events$/i })).toHaveAttribute('href', '/events');
    expect(scope.getByRole('link', { name: /^log in$/i })).toHaveAttribute('href', '/login');
    expect(scope.getByRole('link', { name: /^sign up$/i })).toHaveAttribute('href', '/register');
    expect(scope.queryByRole('link', { name: /my bookings/i })).not.toBeInTheDocument();
    expect(scope.queryByRole('link', { name: /^admin$/i })).not.toBeInTheDocument();
    expect(scope.queryByRole('button', { name: /log out/i })).not.toBeInTheDocument();
  });

  it('shows Events, My Bookings, and Log out for a regular authenticated user', async () => {
    const user = userEvent.setup();
    seedAuthUser('user');
    renderNavbar();

    const toggle = screen.getByRole('button', { name: /open menu/i });
    const menuId = toggle.getAttribute('aria-controls')!;
    await user.click(toggle);

    const mobileMenu = document.getElementById(menuId)!;
    const scope = within(mobileMenu);
    expect(scope.getByRole('link', { name: /^events$/i })).toBeInTheDocument();
    expect(scope.getByRole('link', { name: /my bookings/i })).toBeInTheDocument();
    expect(scope.getByRole('button', { name: /log out/i })).toBeInTheDocument();
    expect(scope.queryByRole('link', { name: /^admin$/i })).not.toBeInTheDocument();
    expect(scope.queryByRole('link', { name: /log in/i })).not.toBeInTheDocument();
    expect(scope.queryByRole('link', { name: /sign up/i })).not.toBeInTheDocument();
  });

  it('shows Admin link in addition to user links for an admin user', async () => {
    const user = userEvent.setup();
    seedAuthUser('admin');
    renderNavbar();

    const toggle = screen.getByRole('button', { name: /open menu/i });
    const menuId = toggle.getAttribute('aria-controls')!;
    await user.click(toggle);

    const mobileMenu = document.getElementById(menuId)!;
    const scope = within(mobileMenu);
    expect(scope.getByRole('link', { name: /^events$/i })).toBeInTheDocument();
    expect(scope.getByRole('link', { name: /my bookings/i })).toBeInTheDocument();
    expect(scope.getByRole('link', { name: /^admin$/i })).toHaveAttribute('href', '/admin');
    expect(scope.getByRole('button', { name: /log out/i })).toBeInTheDocument();
  });

  it('closes the mobile menu when a link inside it is clicked', async () => {
    const user = userEvent.setup();
    seedAuthUser('user');
    renderNavbar();

    const toggle = screen.getByRole('button', { name: /open menu/i });
    const menuId = toggle.getAttribute('aria-controls')!;
    await user.click(toggle);

    const mobileMenu = document.getElementById(menuId)!;
    await user.click(within(mobileMenu).getByRole('link', { name: /my bookings/i }));

    expect(screen.getByText('Bookings view')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /open menu/i })).toHaveAttribute(
      'aria-expanded',
      'false'
    );
    expect(document.getElementById(menuId)).not.toBeInTheDocument();
  });

  it('closes the mobile menu on Escape key and on external route change', async () => {
    const user = userEvent.setup();
    renderNavbar();

    const toggle = screen.getByRole('button', { name: /open menu/i });
    const menuId = toggle.getAttribute('aria-controls')!;

    await user.click(toggle);
    expect(document.getElementById(menuId)).toBeInTheDocument();

    await user.keyboard('{Escape}');
    expect(screen.getByRole('button', { name: /open menu/i })).toHaveAttribute(
      'aria-expanded',
      'false'
    );
    expect(document.getElementById(menuId)).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /open menu/i }));
    expect(document.getElementById(menuId)).toBeInTheDocument();

    await user.click(screen.getByRole('link', { name: /external route trigger/i }));
    expect(screen.getByText('Other view')).toBeInTheDocument();
    expect(document.getElementById(menuId)).not.toBeInTheDocument();
  });
});
