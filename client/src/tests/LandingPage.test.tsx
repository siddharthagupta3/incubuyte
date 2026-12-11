import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '../context/AuthContext';
import { LandingPage } from '../pages/LandingPage';
import type { PublicEvent } from '../types';

vi.mock('../lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../lib/api')>();
  return {
    ...actual,
    listUpcomingEvents: vi.fn(),
    searchEvents: vi.fn(),
  };
});

import { listUpcomingEvents } from '../lib/api';

function makeEvent(overrides: Partial<PublicEvent> = {}): PublicEvent {
  return {
    id: 'e1',
    code: 'EVT1',
    title: 'Neon Nights Festival',
    description: 'Music festival',
    venue: 'Riverside Amphitheatre',
    category: 'concert',
    startTime: new Date(Date.now() + 10 * 864e5).toISOString(),
    totalSeats: 100,
    availableSeats: 40,
    price: 89.99,
    ...overrides,
  };
}

function renderLanding() {
  return render(
    <MemoryRouter initialEntries={['/']}>
      <AuthProvider>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/events" element={<div>Browse dashboard</div>} />
          <Route path="/login" element={<div>Login page</div>} />
          <Route path="/register" element={<div>Register page</div>} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>
  );
}

describe('LandingPage', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
    vi.mocked(listUpcomingEvents).mockResolvedValue({
      events: [
        makeEvent(),
        makeEvent({ id: 'e2', title: 'Tech Summit', category: 'conference' }),
        makeEvent({ id: 'e3', title: 'City United Match', category: 'sports' }),
      ],
    });
  });

  it('renders a hero section with a headline and call-to-action', async () => {
    renderLanding();
    expect(
      await screen.findByRole('heading', { level: 1 })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: /browse events/i })
    ).toHaveAttribute('href', '/events');
  });

  it('shows featured upcoming events for guests', async () => {
    renderLanding();
    expect(await screen.findByText('Neon Nights Festival')).toBeInTheDocument();
    expect(screen.getByText('Tech Summit')).toBeInTheDocument();
    // Guests cannot book directly — they are sent to login instead.
    expect(screen.getAllByText('Log in to book').length).toBeGreaterThan(0);
  });
});
