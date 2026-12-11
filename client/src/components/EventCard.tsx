import { useState } from 'react';
import { Link } from 'react-router-dom';
import { createBooking } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { categoryBadgeClass, formatDateTime, formatPrice } from '../lib/format';
import type { PublicEvent } from '../types';
import { ErrorBanner } from './ui';

interface Props {
  event: PublicEvent;
  onBooked: () => void;
}

/**
 * Event card with a ticket quantity stepper and Book action.
 * Book is disabled for guests (prompted to log in), sold-out, or started events.
 */
export function EventCard({ event, onBooked }: Props) {
  const { isAuthenticated } = useAuth();
  const [tickets, setTickets] = useState(1);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const soldOut = event.availableSeats <= 0;
  const started = new Date(event.startTime).getTime() <= Date.now();
  const canBook = isAuthenticated && !soldOut && !started;
  const maxTickets = Math.min(event.availableSeats, 10);

  const handleBook = async () => {
    setSubmitting(true);
    setError(null);
    setSuccess(null);
    try {
      const { booking } = await createBooking({ eventId: event.id, tickets });
      setSuccess(
        `Booked ${booking.tickets} ticket(s) — total ${formatPrice(booking.totalPrice)}`
      );
      setTickets(1);
      onBooked();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Booking failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <article className="flex flex-col rounded-2xl border border-slate-800 bg-slate-900 p-5 shadow-lg shadow-black/20 transition hover:border-indigo-500/50">
      <div className="flex items-start justify-between gap-3">
        <div>
          <span
            className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ${categoryBadgeClass(event.category)}`}
          >
            {event.category}
          </span>
          <h3 className="mt-2 text-lg font-semibold text-white">{event.title}</h3>
          <p className="text-sm text-slate-400">{event.venue}</p>
        </div>
        <div className="text-right">
          <p className="text-xl font-bold text-indigo-400">
            {formatPrice(event.price)}
          </p>
          <p className="text-xs text-slate-500">per ticket</p>
        </div>
      </div>

      <p className="mt-3 text-sm text-slate-300">{formatDateTime(event.startTime)}</p>
      {event.description && (
        <p className="mt-2 line-clamp-2 text-sm text-slate-400">{event.description}</p>
      )}

      <div className="mt-4 flex items-center justify-between border-t border-slate-800 pt-4">
        <span
          className={`text-sm font-medium ${
            soldOut ? 'text-red-400' : event.availableSeats <= 10 ? 'text-amber-400' : 'text-emerald-400'
          }`}
        >
          {soldOut ? 'Sold out' : `${event.availableSeats} seats left`}
        </span>

        {canBook ? (
          <div className="flex items-center gap-2">
            <label htmlFor={`qty-${event.id}`} className="sr-only">
              Number of tickets
            </label>
            <select
              id={`qty-${event.id}`}
              value={tickets}
              onChange={(e) => setTickets(Number(e.target.value))}
              className="rounded-lg border border-slate-700 bg-slate-800 px-2 py-1.5 text-sm text-slate-100"
            >
              {Array.from({ length: maxTickets }, (_, i) => i + 1).map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
            <button
              onClick={handleBook}
              disabled={submitting}
              className="rounded-lg bg-indigo-600 px-4 py-1.5 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
            >
              {submitting ? 'Booking…' : 'Book'}
            </button>
          </div>
        ) : started ? (
          <span className="text-sm text-slate-500">Event started</span>
        ) : soldOut ? null : (
          <Link
            to="/login"
            className="rounded-lg border border-indigo-500/50 px-4 py-1.5 text-sm font-semibold text-indigo-300 hover:bg-indigo-500/10"
          >
            Log in to book
          </Link>
        )}
      </div>

      {error && (
        <div className="mt-3">
          <ErrorBanner message={error} />
        </div>
      )}
      {success && (
        <p className="mt-3 rounded-lg border border-emerald-800 bg-emerald-950/60 px-3 py-2 text-sm text-emerald-200">
          {success}
        </p>
      )}
    </article>
  );
}
