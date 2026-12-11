import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import App from '../App';
import { AuthProvider } from '../context/AuthContext';

vi.mock('../lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../lib/api')>();
  const empty = { events: [], bookings: [] };
  return {
    ...actual,
    listUpcomingEvents: vi.fn().mockResolvedValue(empty),
    searchEvents: vi.fn().mockResolvedValue(empty),
    getMyBookings: vi.fn().mockResolvedValue(empty),
    login: vi.fn(),
    register: vi.fn(),
    createBooking: vi.fn(),
    cancelBooking: vi.fn(),
  };
});

function renderApp(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider>
        <App />
      </AuthProvider>
    </MemoryRouter>
  );
}

function setUser(role: 'user' | 'admin') {
  localStorage.setItem(
    'incubyte.user',
    JSON.stringify({ id: 'u1', name: 'T', email: 't@t.dev', role })
  );
  localStorage.setItem('incubyte.token', 'fake-jwt');
}

describe('Authentication gate', () => {
  beforeEach(() => localStorage.clear());

  it('shows the public landing page to guests at /', async () => {
    renderApp('/');
    expect(
      await screen.findByRole('heading', { level: 1 })
    ).toBeInTheDocument();
    expect(screen.queryByText('Welcome back')).not.toBeInTheDocument();
  });

  it('redirects guests away from the event dashboard to /login', async () => {
    renderApp('/events');
    expect(await screen.findByText('Welcome back')).toBeInTheDocument();
  });

  it('redirects guests hitting /dashboard to login as well', async () => {
    renderApp('/dashboard');
    expect(await screen.findByText('Welcome back')).toBeInTheDocument();
  });

  it('lets authenticated users into the event dashboard', async () => {
    setUser('user');
    renderApp('/events');
    expect(await screen.findByText('Upcoming Events')).toBeInTheDocument();
  });

  it('sends guests who click Book on the landing page to login', async () => {
    localStorage.clear();
    const { listUpcomingEvents } = await import('../lib/api');
    vi.mocked(listUpcomingEvents).mockResolvedValueOnce({
      events: [
        {
          id: 'e1', code: 'E1', title: 'Gig', description: '', venue: 'Hall',
          category: 'concert', startTime: new Date(Date.now() + 864e5).toISOString(),
          totalSeats: 10, availableSeats: 5, price: 20,
        },
      ],
    });
    const user = userEvent.setup();
    renderApp('/');

    await user.click(await screen.findByText('Log in to book'));
    expect(await screen.findByText('Welcome back')).toBeInTheDocument();
  });
});
