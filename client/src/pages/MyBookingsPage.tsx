import { useState } from 'react';
import { cancelBooking } from '../lib/api';
import { useMyBookings } from '../hooks/useBookings';
import { formatDate, formatDateTime, formatPrice } from '../lib/format';
import { EmptyState, ErrorBanner, Spinner, SuccessBanner } from '../components/ui';
import type { BookingWithEvent } from '../hooks/useBookings';

function BookingRow({
  booking,
  onChanged,
}: {
  booking: BookingWithEvent;
  onChanged: () => void;
}) {
  const [cancelling, setCancelling] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleCancel = async () => {
    setCancelling(true);
    setError(null);
    try {
      await cancelBooking(booking.id);
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Cancellation failed');
    } finally {
      setCancelling(false);
    }
  };

  return (
    <li className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="break-words font-semibold text-white">
              {booking.event?.title ?? 'Event unavailable'}
            </h3>
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ${
                booking.status === 'confirmed'
                  ? 'bg-emerald-500/15 text-emerald-300 ring-emerald-500/30'
                  : 'bg-slate-500/15 text-slate-400 ring-slate-500/30'
              }`}
            >
              {booking.status}
            </span>
          </div>
          <p className="mt-1 break-words text-sm text-slate-400">
            {booking.event
              ? `${booking.event.venue} · ${formatDateTime(booking.event.startTime)}`
              : `Booked ${formatDate(booking.bookingDate)}`}
          </p>
          <p className="mt-1 break-words text-sm text-slate-400">
            {booking.tickets} ticket{booking.tickets === 1 ? '' : 's'} · Total{' '}
            <span className="font-semibold text-slate-200">
              {formatPrice(booking.totalPrice)}
            </span>{' '}
            · Booked {formatDateTime(booking.bookingDate)}
          </p>
          {error && (
            <div className="mt-2 max-w-md">
              <ErrorBanner message={error} />
            </div>
          )}
        </div>

        {booking.canCancel && (
          <button
            onClick={handleCancel}
            disabled={cancelling}
            className="self-start rounded-lg border border-red-700 px-4 py-2 text-sm font-semibold text-red-300 hover:bg-red-950 disabled:opacity-50 sm:self-auto"
          >
            {cancelling ? 'Cancelling…' : 'Cancel booking'}
          </button>
        )}
      </div>
    </li>
  );
}

export function MyBookingsPage() {
  const { bookings, loading, error, refresh } = useMyBookings();
  const [notice, setNotice] = useState<string | null>(null);

  const handleChanged = () => {
    setNotice('Booking updated.');
    void refresh();
  };

  return (
    <div className="min-w-0 max-w-full">
      <h1 className="font-display text-2xl font-bold text-white sm:text-3xl">
        <span className="bg-gradient-to-r from-indigo-400 to-fuchsia-400 bg-clip-text text-transparent">
          My Bookings
        </span>
      </h1>
      <p className="mt-1 text-sm text-slate-400">
        View and manage the tickets you've booked.
      </p>

      <div className="mt-6 space-y-4">
        {error && <ErrorBanner message={error} />}
        {notice && <SuccessBanner message={notice} />}
        {loading ? (
          <Spinner />
        ) : bookings.length === 0 ? (
          <EmptyState
            title="No bookings yet"
            hint="Browse upcoming events and book your first tickets."
          />
        ) : (
          <ul className="space-y-4">
            {bookings.map((booking) => (
              <BookingRow key={booking.id} booking={booking} onChanged={handleChanged} />
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
