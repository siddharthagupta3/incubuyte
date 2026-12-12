import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { categoryBadgeClass, formatDateTime, formatPrice } from '../lib/format';
import type { PublicEvent } from '../types';

interface Props {
  event: PublicEvent;
  onBooked?: () => void;
}

/**
 * Event card displaying event details and a link to the dedicated booking page.
 * Booking is hidden for guests (prompted to log in), sold-out, or started events.
 */
export function EventCard({ event }: Props) {
  const { isAuthenticated } = useAuth();

  const soldOut = event.availableSeats <= 0;
  const started = new Date(event.startTime).getTime() <= Date.now();
  const canBook = isAuthenticated && !soldOut && !started;

  return (
    <article className="group relative flex min-w-0 max-w-full flex-col overflow-hidden rounded-2xl border border-slate-800 bg-gradient-to-b from-slate-900 to-slate-950/80 p-5 shadow-lg shadow-black/30 transition duration-300 hover:-translate-y-1 hover:border-indigo-400/50 hover:shadow-indigo-950/40">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-indigo-500/10 to-transparent opacity-0 transition-opacity duration-300 group-hover:opacity-100"
      />
      <div className="relative flex min-w-0 items-start justify-between gap-3">
        <div className="min-w-0">
          <span
            className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ${categoryBadgeClass(event.category)}`}
          >
            {event.category}
          </span>
          <h3 className="mt-2 break-words font-display text-lg font-semibold text-white">
            {event.title}
          </h3>
          <p className="break-words text-sm text-slate-400">{event.venue}</p>
        </div>
        <div className="shrink-0 text-right">
          <p className="bg-gradient-to-r from-indigo-300 to-fuchsia-300 bg-clip-text text-xl font-bold text-transparent">
            {formatPrice(event.price)}
          </p>
          <p className="text-xs text-slate-500">per ticket</p>
        </div>
      </div>

      <p className="relative mt-3 text-sm font-medium text-slate-300">
        {formatDateTime(event.startTime)}
      </p>
      {event.description && (
        <p className="relative mt-2 line-clamp-2 break-words text-sm text-slate-400">
          {event.description}
        </p>
      )}

      <div className="relative mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 pt-4">
        <span
          className={`text-sm font-medium ${
            soldOut
              ? 'text-red-400'
              : event.availableSeats <= 10
                ? 'text-amber-400'
                : 'text-emerald-400'
          }`}
        >
          {soldOut ? 'Sold out' : `${event.availableSeats} seats left`}
        </span>

        {canBook ? (
          <Link
            to={`/events/${event.id}/book`}
            state={{ event }}
            className="rounded-lg bg-gradient-to-r from-indigo-500 to-fuchsia-500 px-4 py-1.5 text-sm font-semibold text-white shadow-md shadow-indigo-950/40 transition hover:brightness-110"
          >
            Book
          </Link>
        ) : started ? (
          <span className="text-sm text-slate-500">Event started</span>
        ) : soldOut ? null : (
          <Link
            to="/login"
            className="rounded-lg border border-indigo-400/50 px-4 py-1.5 text-sm font-semibold text-indigo-300 transition hover:bg-indigo-500/10"
          >
            Log in to book
          </Link>
        )}
      </div>
    </article>
  );
}
