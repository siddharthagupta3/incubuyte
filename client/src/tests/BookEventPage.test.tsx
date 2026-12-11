import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../context/AuthContext';
import App from '../App';
import type { PublicEvent } from '../types';

vi.mock('../lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../lib/api')>();
  return {
    ...actual,
    listUpcomingEvents: vi.fn(),
    createBooking: vi.fn(),
  };
});

import { createBooking, listUpcomingEvents } from '../lib/api';

function makeEvent(overrides: Partial<PublicEvent> = {}): PublicEvent {
  return {
    id: 'evt1',
    code: 'NEON-2026',
    title: 'Neon Nights Festival',
    description: 'Electronic music live.',
    venue: 'Riverside Amphitheatre',
    category: 'concert',
    startTime: new Date(Date.now() + 7 * 864e5).toISOString(),
    totalSeats: 100,
    availableSeats: 20,
    price: 25,
    ...overrides,
  };
}

function renderBookingRoute(
  path = '/events/evt1/book',
  { loggedIn = true }: { loggedIn?: boolean } = {}
) {
  localStorage.clear();
  if (loggedIn) {
    localStorage.setItem(
      'incubyte.user',
      JSON.stringify({ id: 'u1', name: 'Alice', email: 'a@t.dev', role: 'user' })
    );
    localStorage.setItem('incubyte.token', 'fake-jwt');
  }
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider>
        <App />
      </AuthProvider>
    </MemoryRouter>
  );
}

describe('BookEventPage (/events/:id/book)', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
    vi.mocked(listUpcomingEvents).mockResolvedValue({
      events: [makeEvent()],
    });
  });

  describe('happy path', () => {
    it('shows event details, date, ticket selector, live total price, and demo payment option', async () => {
      const user = userEvent.setup();
      renderBookingRoute();

      expect(
        await screen.findByRole('heading', { name: 'Neon Nights Festival' })
      ).toBeInTheDocument();
      expect(screen.getByText('Riverside Amphitheatre')).toBeInTheDocument();
      expect(screen.getByLabelText(/event date/i)).toBeInTheDocument();
      expect(screen.getAllByText(/\$25\.00/).length).toBeGreaterThanOrEqual(1);

      const ticketSelect = screen.getByLabelText(/number of tickets/i);
      expect(ticketSelect).toHaveValue('1');
      expect(screen.getByTestId('booking-total-price')).toHaveTextContent('$25.00');

      await user.selectOptions(ticketSelect, '3');
      expect(screen.getByTestId('booking-total-price')).toHaveTextContent('$75.00');

      expect(screen.getByText('Demo Payment')).toBeInTheDocument();
      expect(screen.getByText(/no real charge/i)).toBeInTheDocument();
      expect(
        screen.getByRole('radio', { name: /demo card/i })
      ).toBeChecked();
      expect(
        screen.getByRole('radio', { name: /demo upi/i })
      ).toBeInTheDocument();
    });

    it('submits demo payment to createBooking and displays booking confirmation', async () => {
      vi.mocked(createBooking).mockResolvedValue({
        booking: {
          id: 'bk1',
          userId: 'u1',
          eventId: 'evt1',
          tickets: 3,
          totalPrice: 75,
          bookingDate: new Date().toISOString(),
          status: 'confirmed',
        },
      });

      const user = userEvent.setup();
      renderBookingRoute();

      const ticketSelect = await screen.findByLabelText(/number of tickets/i);
      await user.selectOptions(ticketSelect, '3');
      await user.click(screen.getByRole('radio', { name: /demo upi/i }));
      await user.click(
        screen.getByRole('button', { name: /confirm demo payment/i })
      );

      expect(createBooking).toHaveBeenCalledWith({ eventId: 'evt1', tickets: 3 });
      expect(
        await screen.findByText(/booking confirmed/i)
      ).toBeInTheDocument();
      expect(
        screen.getByRole('link', { name: /view my bookings/i })
      ).toHaveAttribute('href', '/bookings');
    });
  });

  describe('edge cases', () => {
    it('disables the demo payment button while the request is in flight', async () => {
      let resolveBooking!: (value: { booking: never }) => void;
      vi.mocked(createBooking).mockReturnValue(
        new Promise((resolve) => {
          resolveBooking = resolve;
        })
      );

      const user = userEvent.setup();
      renderBookingRoute();

      const payBtn = await screen.findByRole('button', {
        name: /confirm demo payment/i,
      });
      await user.click(payBtn);

      const pendingBtn = await screen.findByRole('button', {
        name: /processing demo payment/i,
      });
      expect(pendingBtn).toBeDisabled();

      resolveBooking({
        booking: {
          id: 'bk1',
          userId: 'u1',
          eventId: 'evt1',
          tickets: 1,
          totalPrice: 25,
          bookingDate: new Date().toISOString(),
          status: 'confirmed',
        } as never,
      });
      expect(await screen.findByText(/booking confirmed/i)).toBeInTheDocument();
    });

    it('shows event not found state when event id does not exist', async () => {
      vi.mocked(listUpcomingEvents).mockResolvedValue({ events: [] });
      renderBookingRoute('/events/missing-id/book');

      expect(await screen.findByText(/event not found/i)).toBeInTheDocument();
      expect(
        screen.getByRole('link', { name: /back to events/i })
      ).toHaveAttribute('href', '/events');
    });

    it('shows sold out notice and prevents payment when availableSeats is 0', async () => {
      vi.mocked(listUpcomingEvents).mockResolvedValue({
        events: [makeEvent({ availableSeats: 0 })],
      });
      renderBookingRoute();

      expect(await screen.findByText(/sold out/i)).toBeInTheDocument();
      expect(
        screen.queryByRole('button', { name: /confirm demo payment/i })
      ).not.toBeInTheDocument();
    });
  });

  describe('error cases (unauthorized and API failure)', () => {
    it('redirects unauthenticated guests to /login', () => {
      renderBookingRoute('/events/evt1/book', { loggedIn: false });
      expect(
        screen.getByRole('heading', { name: 'Welcome back' })
      ).toBeInTheDocument();
    });

    it('displays the backend error message if demo payment booking fails', async () => {
      vi.mocked(createBooking).mockRejectedValue(
        new Error('Not enough seats available')
      );
      const user = userEvent.setup();
      renderBookingRoute();

      await user.click(
        await screen.findByRole('button', { name: /confirm demo payment/i })
      );

      expect(
        await screen.findByText('Not enough seats available')
      ).toBeInTheDocument();
    });
  });
});
