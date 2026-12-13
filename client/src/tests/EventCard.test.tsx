import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '../context/AuthContext';
import { EventCard } from '../components/EventCard';
import type { PublicEvent } from '../types';

function makeEvent(overrides: Partial<PublicEvent> = {}): PublicEvent {
  return {
    id: 'evt1',
    code: 'TEST',
    title: 'Test Event',
    description: 'A test event',
    venue: 'Test Venue',
    category: 'concert',
    startTime: new Date(Date.now() + 7 * 864e5).toISOString(),
    totalSeats: 100,
    availableSeats: 50,
    price: 25,
    ...overrides,
  };
}

function renderCard(event: PublicEvent, { loggedIn = true } = {}) {
  if (loggedIn) {
    localStorage.setItem('incubyte.token', 'test-jwt');
    localStorage.setItem(
      'incubyte.user',
      JSON.stringify({ id: 'u1', name: 'Test', email: 't@t.dev', role: 'user' })
    );
  } else {
    localStorage.clear();
  }
  return render(
    <MemoryRouter initialEntries={['/events']}>
      <AuthProvider>
        <Routes>
          <Route
            path="/events"
            element={<EventCard event={event} onBooked={() => {}} />}
          />
          <Route
            path="/events/:id/book"
            element={<div>Booking checkout page</div>}
          />
          <Route path="/login" element={<div>Login page</div>} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>
  );
}

describe('EventCard booking navigation', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('shows Book action linking to the dedicated booking page for a bookable event', () => {
    renderCard(makeEvent());
    const bookLink = screen.getByRole('link', { name: 'Book' });
    expect(bookLink).toHaveAttribute('href', '/events/evt1/book');
    expect(screen.getByText('50 seats left')).toBeInTheDocument();
  });

  it('navigates to the dedicated booking page when Book is clicked', async () => {
    const user = userEvent.setup();
    renderCard(makeEvent());

    await user.click(screen.getByRole('link', { name: 'Book' }));
    expect(screen.getByText('Booking checkout page')).toBeInTheDocument();
  });

  it('shows Sold out and no Book link when no seats remain', () => {
    renderCard(makeEvent({ availableSeats: 0 }));
    expect(screen.getByText('Sold out')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Book' })).not.toBeInTheDocument();
  });

  it('shows "Event started" and no Book link for past events', () => {
    renderCard(
      makeEvent({ startTime: new Date(Date.now() - 864e5).toISOString() })
    );
    expect(screen.getByText('Event started')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Book' })).not.toBeInTheDocument();
  });

  it('prompts guests to log in instead of showing Book', () => {
    renderCard(makeEvent(), { loggedIn: false });
    expect(screen.getByText('Log in to book')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Book' })).not.toBeInTheDocument();
  });
});
