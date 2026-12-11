import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { MyBookingsPage } from '../pages/MyBookingsPage';
import type { BookingWithEvent } from '../hooks/useBookings';

vi.mock('../hooks/useBookings', () => ({
  useMyBookings: vi.fn(),
}));

import { useMyBookings } from '../hooks/useBookings';

const mockedUseMyBookings = vi.mocked(useMyBookings);

function booking(overrides: Partial<BookingWithEvent> = {}): BookingWithEvent {
  return {
    id: 'b1',
    userId: 'u1',
    eventId: 'e1',
    tickets: 2,
    totalPrice: 50,
    bookingDate: new Date().toISOString(),
    status: 'confirmed',
    canCancel: true,
    event: {
      id: 'e1', code: 'E1', title: 'Jazz Night', description: '',
      venue: 'Garden', category: 'concert',
      startTime: new Date(Date.now() + 864e5).toISOString(),
      totalSeats: 100, availableSeats: 98, price: 25,
    },
    ...overrides,
  };
}

function mockBookings(bookings: BookingWithEvent[]) {
  mockedUseMyBookings.mockReturnValue({
    bookings,
    loading: false,
    error: null,
    refresh: vi.fn(),
  });
}

describe('MyBookingsPage cancel visibility', () => {
  beforeEach(() => vi.clearAllMocks());

  it('shows Cancel for a confirmed booking on an upcoming event', () => {
    mockBookings([booking()]);
    render(<MemoryRouter><MyBookingsPage /></MemoryRouter>);
    expect(screen.getByRole('button', { name: 'Cancel booking' })).toBeInTheDocument();
  });

  it('hides Cancel for cancelled bookings', () => {
    mockBookings([booking({ status: 'cancelled', canCancel: false })]);
    render(<MemoryRouter><MyBookingsPage /></MemoryRouter>);
    expect(screen.queryByRole('button', { name: 'Cancel booking' })).not.toBeInTheDocument();
  });

  it('hides Cancel when the event is no longer upcoming', () => {
    mockBookings([booking({ canCancel: false, event: undefined })]);
    render(<MemoryRouter><MyBookingsPage /></MemoryRouter>);
    expect(screen.getByText('Event unavailable')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Cancel booking' })).not.toBeInTheDocument();
  });

  it('shows an empty state when there are no bookings', () => {
    mockBookings([]);
    render(<MemoryRouter><MyBookingsPage /></MemoryRouter>);
    expect(screen.getByText('No bookings yet')).toBeInTheDocument();
  });
});
