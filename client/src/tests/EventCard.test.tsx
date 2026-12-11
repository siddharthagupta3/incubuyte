import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../context/AuthContext';
import { EventCard } from '../components/EventCard';
import type { PublicEvent } from '../types';

vi.mock('../lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../lib/api')>();
  return {
    ...actual,
    createBooking: vi.fn(),
  };
});

import { createBooking } from '../lib/api';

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
    localStorage.setItem(
      'incubyte.user',
      JSON.stringify({ id: 'u1', name: 'Test', email: 't@t.dev', role: 'user' })
    );
  } else {
    localStorage.clear();
  }
  return render(
    <MemoryRouter>
      <AuthProvider>
        <EventCard event={event} onBooked={() => {}} />
      </AuthProvider>
    </MemoryRouter>
  );
}

describe('EventCard booking controls', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
  });

  it('shows quantity selector and enabled Book button for a bookable event', () => {
    renderCard(makeEvent());
    expect(screen.getByRole('button', { name: 'Book' })).toBeEnabled();
    expect(screen.getByLabelText('Number of tickets')).toBeInTheDocument();
    expect(screen.getByText('50 seats left')).toBeInTheDocument();
  });

  it('shows Sold out and no Book button when no seats remain', () => {
    renderCard(makeEvent({ availableSeats: 0 }));
    expect(screen.getByText('Sold out')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Book' })).not.toBeInTheDocument();
  });

  it('shows "Event started" and no Book button for past events', () => {
    renderCard(
      makeEvent({ startTime: new Date(Date.now() - 864e5).toISOString() })
    );
    expect(screen.getByText('Event started')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Book' })).not.toBeInTheDocument();
  });

  it('prompts guests to log in instead of showing Book', () => {
    renderCard(makeEvent(), { loggedIn: false });
    expect(screen.getByText('Log in to book')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Book' })).not.toBeInTheDocument();
  });

  it('books the selected number of tickets', async () => {
    vi.mocked(createBooking).mockResolvedValue({
      booking: {
        id: 'b1', userId: 'u1', eventId: 'evt1', tickets: 3,
        totalPrice: 75, bookingDate: new Date().toISOString(), status: 'confirmed',
      },
    });
    const user = userEvent.setup();
    renderCard(makeEvent());

    await user.selectOptions(screen.getByLabelText('Number of tickets'), '3');
    await user.click(screen.getByRole('button', { name: 'Book' }));

    expect(createBooking).toHaveBeenCalledWith({ eventId: 'evt1', tickets: 3 });
    expect(await screen.findByText(/Booked 3 ticket/)).toBeInTheDocument();
  });

  it('disables the Book button while the booking request is in flight', async () => {
    let resolveBooking!: (value: { booking: never }) => void;
    vi.mocked(createBooking).mockReturnValue(
      new Promise((resolve) => {
        resolveBooking = resolve;
      })
    );
    const user = userEvent.setup();
    renderCard(makeEvent());

    const bookButton = screen.getByRole('button', { name: 'Book' });
    await user.click(bookButton);

    const pendingButton = await screen.findByRole('button', { name: 'Booking…' });
    expect(pendingButton).toBeDisabled();

    resolveBooking({
      booking: {
        id: 'b1', userId: 'u1', eventId: 'evt1', tickets: 1,
        totalPrice: 25, bookingDate: new Date().toISOString(), status: 'confirmed',
      } as never,
    });
    expect(await screen.findByRole('button', { name: 'Book' })).toBeEnabled();
  });
});
