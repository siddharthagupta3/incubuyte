import { useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { EmptyState, ErrorBanner, Spinner } from '../components/ui';
import { createBooking, listUpcomingEvents } from '../lib/api';
import { categoryBadgeClass, formatDateTime, formatPrice } from '../lib/format';
import type { PublicBooking, PublicEvent } from '../types';

type DemoPaymentMethod = 'card' | 'upi' | 'wallet';

interface LocationState {
  event?: PublicEvent;
}

const DEMO_PAYMENT_OPTIONS: ReadonlyArray<{
  value: DemoPaymentMethod;
  label: string;
}> = [
  { value: 'card', label: 'Demo Card (•••• 4242)' },
  { value: 'upi', label: 'Demo UPI (demo@upi)' },
  { value: 'wallet', label: 'Demo Wallet' },
];

const FIELD_LABEL_CLASS =
  'mb-1 block text-xs font-medium uppercase tracking-wide text-slate-400';
const FIELD_INPUT_CLASS =
  'w-full rounded-lg border border-slate-700 bg-slate-950/70 px-3 py-2 text-sm text-slate-100 focus:border-indigo-500 focus:outline-none';
const PRIMARY_BUTTON_CLASS =
  'rounded-xl bg-gradient-to-r from-indigo-500 to-fuchsia-500 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-indigo-950/50 transition hover:brightness-110 disabled:opacity-50';

interface DemoPaymentFieldsetProps {
  selected: DemoPaymentMethod;
  onChange: (method: DemoPaymentMethod) => void;
}

function DemoPaymentFieldset({
  selected,
  onChange,
}: DemoPaymentFieldsetProps) {
  return (
    <fieldset className="rounded-xl border border-indigo-500/30 bg-indigo-950/20 p-4">
      <legend className="px-2 text-xs font-semibold uppercase tracking-wider text-indigo-300">
        Demo Payment
      </legend>
      <p className="mb-3 text-xs text-slate-300">
        Simulated checkout for testing — no real charge will be made.
      </p>

      <div className="space-y-2">
        {DEMO_PAYMENT_OPTIONS.map((option) => (
          <label
            key={option.value}
            className="flex cursor-pointer items-center gap-3 rounded-lg border border-slate-800 bg-slate-900/70 px-3 py-2.5 text-sm text-slate-200 transition hover:border-indigo-400/50"
          >
            <input
              type="radio"
              name="demoPaymentMethod"
              value={option.value}
              checked={selected === option.value}
              onChange={() => onChange(option.value)}
              className="accent-indigo-500"
            />
            <span>{option.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

interface BookingConfirmationCardProps {
  event: PublicEvent;
  booking: PublicBooking;
  paymentMethod: DemoPaymentMethod;
}

function BookingConfirmationCard({
  event,
  booking,
  paymentMethod,
}: BookingConfirmationCardProps) {
  return (
    <div className="mx-auto max-w-2xl rounded-2xl border border-emerald-800/70 bg-slate-900/90 p-6 shadow-xl">
      <span className="inline-block rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-300 ring-1 ring-emerald-500/30">
        Demo Payment Successful
      </span>
      <h1 className="mt-3 font-display text-2xl font-bold text-white">
        Booking confirmed!
      </h1>
      <p className="mt-1 text-sm text-slate-400">
        Your demo ticket reservation for{' '}
        <span className="font-semibold text-slate-200">{event.title}</span> is
        complete.
      </p>

      <dl className="mt-6 grid grid-cols-2 gap-4 rounded-xl border border-slate-800 bg-slate-950/60 p-4 text-sm">
        <div>
          <dt className="text-slate-400">Event Date</dt>
          <dd className="mt-0.5 font-medium text-slate-100">
            {formatDateTime(event.startTime)}
          </dd>
        </div>
        <div>
          <dt className="text-slate-400">Tickets</dt>
          <dd className="mt-0.5 font-medium text-slate-100">
            {booking.tickets}
          </dd>
        </div>
        <div>
          <dt className="text-slate-400">Payment Mode</dt>
          <dd className="mt-0.5 font-medium text-slate-100">
            Demo ({paymentMethod.toUpperCase()})
          </dd>
        </div>
        <div>
          <dt className="text-slate-400">Total Paid (Demo)</dt>
          <dd className="mt-0.5 font-semibold text-emerald-300">
            {formatPrice(booking.totalPrice)}
          </dd>
        </div>
      </dl>

      <div className="mt-6 flex flex-wrap gap-3">
        <Link to="/bookings" className={PRIMARY_BUTTON_CLASS}>
          View My Bookings
        </Link>
        <Link
          to="/events"
          className="rounded-xl border border-slate-700 px-5 py-3 text-sm font-medium text-slate-200 transition hover:bg-slate-800"
        >
          Back to events
        </Link>
      </div>
    </div>
  );
}

/**
 * Dedicated event booking checkout page showing event date, ticket count,
 * live total price, and a simulated demo payment selector.
 */
export function BookEventPage() {
  const { id } = useParams<{ id: string }>();
  const location = useLocation();
  const initialEvent = (location.state as LocationState | null)?.event;

  const [event, setEvent] = useState<PublicEvent | null>(
    initialEvent && initialEvent.id === id ? initialEvent : null
  );
  const [loading, setLoading] = useState(!event);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [tickets, setTickets] = useState(1);
  const [paymentMethod, setPaymentMethod] = useState<DemoPaymentMethod>('card');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [confirmedBooking, setConfirmedBooking] =
    useState<PublicBooking | null>(null);

  useEffect(() => {
    if (initialEvent && initialEvent.id === id) {
      setEvent(initialEvent);
      setLoading(false);
      return;
    }

    if (!id) {
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setLoadError(null);

    listUpcomingEvents()
      .then(({ events }) => {
        if (cancelled) return;
        setEvent(events.find((e) => e.id === id) ?? null);
        setLoading(false);
      })
      .catch((err) => {
        if (cancelled) return;
        setLoadError(
          err instanceof Error ? err.message : 'Failed to load event'
        );
        setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [id, initialEvent]);

  if (loading) {
    return <Spinner label="Loading event details…" />;
  }

  if (loadError) {
    return (
      <div className="mx-auto max-w-2xl space-y-4">
        <ErrorBanner message={loadError} />
        <Link
          to="/events"
          className="inline-block text-sm font-semibold text-indigo-400 hover:text-indigo-300"
        >
          ← Back to events
        </Link>
      </div>
    );
  }

  if (!event) {
    return (
      <div className="mx-auto max-w-2xl space-y-4">
        <EmptyState
          title="Event not found"
          hint="This event may have been removed or already started."
        />
        <Link
          to="/events"
          className="inline-block text-sm font-semibold text-indigo-400 hover:text-indigo-300"
        >
          Back to events
        </Link>
      </div>
    );
  }

  if (confirmedBooking) {
    return (
      <BookingConfirmationCard
        event={event}
        booking={confirmedBooking}
        paymentMethod={paymentMethod}
      />
    );
  }

  const soldOut = event.availableSeats <= 0;
  const started = new Date(event.startTime).getTime() <= Date.now();
  const maxTickets = Math.min(event.availableSeats, 10);
  const totalPrice = event.price * tickets;
  const eventDateValue = new Date(event.startTime).toISOString().slice(0, 10);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setSubmitError(null);
    try {
      const { booking } = await createBooking({ eventId: event.id, tickets });
      setConfirmedBooking(booking);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Booking failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl">
      <Link
        to="/events"
        className="mb-4 inline-block text-sm font-semibold text-indigo-400 hover:text-indigo-300"
      >
        ← Back to events
      </Link>

      <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4 border-b border-slate-800 pb-5">
          <div>
            <span
              className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ${categoryBadgeClass(event.category)}`}
            >
              {event.category}
            </span>
            <h1 className="mt-2 font-display text-2xl font-bold text-white">
              {event.title}
            </h1>
            <p className="mt-1 text-sm text-slate-400">{event.venue}</p>
          </div>
          <div className="text-right">
            <p className="bg-gradient-to-r from-indigo-300 to-fuchsia-300 bg-clip-text text-2xl font-bold text-transparent">
              {formatPrice(event.price)}
            </p>
            <p className="text-xs text-slate-400">per ticket</p>
          </div>
        </div>

        {soldOut || started ? (
          <div className="mt-6 rounded-xl border border-amber-800/70 bg-amber-950/40 p-4 text-sm text-amber-200">
            {soldOut
              ? 'This event is Sold out.'
              : 'This event has already started.'}
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-6 space-y-6">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="event-date" className={FIELD_LABEL_CLASS}>
                  Event date
                </label>
                <input
                  id="event-date"
                  type="date"
                  value={eventDateValue}
                  readOnly
                  className={FIELD_INPUT_CLASS}
                />
                <p className="mt-1 text-xs text-slate-400">
                  {formatDateTime(event.startTime)}
                </p>
              </div>

              <div>
                <label htmlFor="ticket-count" className={FIELD_LABEL_CLASS}>
                  Number of tickets
                </label>
                <select
                  id="ticket-count"
                  value={tickets}
                  onChange={(e) => setTickets(Number(e.target.value))}
                  className={FIELD_INPUT_CLASS}
                >
                  {Array.from({ length: maxTickets }, (_, i) => i + 1).map(
                    (n) => (
                      <option key={n} value={n}>
                        {n}
                      </option>
                    )
                  )}
                </select>
                <p className="mt-1 text-xs text-emerald-400">
                  {event.availableSeats} seats available
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
              <div className="flex items-center justify-between text-sm text-slate-300">
                <span>
                  {tickets} × {formatPrice(event.price)}
                </span>
                <span
                  data-testid="booking-total-price"
                  className="text-lg font-bold text-white"
                >
                  {formatPrice(totalPrice)}
                </span>
              </div>
            </div>

            <DemoPaymentFieldset
              selected={paymentMethod}
              onChange={setPaymentMethod}
            />

            {submitError && <ErrorBanner message={submitError} />}

            <button
              type="submit"
              disabled={submitting}
              className={`w-full ${PRIMARY_BUTTON_CLASS}`}
            >
              {submitting ? 'Processing demo payment…' : 'Confirm Demo Payment'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
