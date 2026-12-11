import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { MyBookingsPage } from '../pages/MyBookingsPage';
import type { BookingWithEvent } from '../hooks/useBookings';

vi.mock('../hooks/useBookings', () => ({
  useMyBookings: vi.fn(),
}));

vi.mock('../lib/api', () => ({
  cancelBooking: vi.fn(),
}));

import { useMyBookings } from '../hooks/useBookings';
import { cancelBooking } from '../lib/api';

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

function mockBookings(
  bookings: BookingWithEvent[],
  refresh: () => Promise<void> = vi.fn()
) {
  mockedUseMyBookings.mockReturnValue({
    bookings,
    loading: false,
    error: null,
    refresh,
  });
  return refresh;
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

  it('calls the cancel API and refreshes after a successful cancellation', async () => {
    const refresh = vi.fn();
    mockBookings([booking()], refresh);
    vi.mocked(cancelBooking).mockResolvedValue({
      booking: { ...booking(), status: 'cancelled' },
    });
    const user = userEvent.setup();
    render(<MemoryRouter><MyBookingsPage /></MemoryRouter>);

    await user.click(screen.getByRole('button', { name: 'Cancel booking' }));

    expect(cancelBooking).toHaveBeenCalledWith('b1');
    expect(refresh).toHaveBeenCalled();
    expect(await screen.findByText('Booking updated.')).toBeInTheDocument();
  });

  it('shows the backend error when cancellation fails', async () => {
    mockBookings([booking()]);
    vi.mocked(cancelBooking).mockRejectedValue(
      new Error('Cannot cancel booking after event has started')
    );
    const user = userEvent.setup();
    render(<MemoryRouter><MyBookingsPage /></MemoryRouter>);

    await user.click(screen.getByRole('button', { name: 'Cancel booking' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Cannot cancel booking after event has started'
    );
  });
});
