import { Link } from 'react-router-dom';
import { useEvents } from '../hooks/useEvents';
import { EventCard } from '../components/EventCard';
import { EmptyState, Spinner } from '../components/ui';
import { useAuth } from '../context/AuthContext';

/**
 * Public marketing landing page: hero, value props, and a preview of
 * featured upcoming events. Browsing/bookings live behind /events (auth).
 */
export function LandingPage() {
  const { events, loading } = useEvents();
  const { isAuthenticated } = useAuth();
  const featured = events.slice(0, 6);

  return (
    <div className="w-full">
      {/* Hero */}
      <section
        data-testid="hero-section"
        className="relative w-full overflow-hidden bg-slate-950 px-4 pb-24 pt-20 text-center sm:px-6 sm:pt-28"
      >
        <img
          src="/hero-bg.jpg"
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center"
        />
        <div
          data-testid="hero-overlay"
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-slate-950/75 bg-gradient-to-b from-slate-950/80 via-slate-950/65 to-slate-950/90"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute -top-32 left-1/2 h-96 w-[42rem] -translate-x-1/2 rounded-full bg-indigo-600/20 blur-3xl"
        />
        <div className="relative z-10 mx-auto max-w-3xl">
          <span className="inline-block rounded-full border border-indigo-400/30 bg-indigo-500/10 px-4 py-1 text-xs font-semibold uppercase tracking-widest text-indigo-300">
            Live events near you
          </span>
          <h1 className="mt-6 font-display text-4xl font-bold leading-tight tracking-tight text-white sm:text-6xl">
            Find your next{' '}
            <span className="bg-gradient-to-r from-indigo-400 via-fuchsia-400 to-amber-300 bg-clip-text text-transparent">
              unforgettable night
            </span>
          </h1>
          <p className="mx-auto mt-5 max-w-xl text-base text-slate-300 sm:text-lg">
            Concerts, conferences, sports and theatre — browse what's coming
            up, grab your seats in seconds, and manage every booking in one
            place.
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Link
              to="/events"
              className="rounded-xl bg-gradient-to-r from-indigo-500 to-fuchsia-500 px-7 py-3 text-sm font-semibold text-white shadow-lg shadow-indigo-950/50 transition hover:brightness-110"
            >
              Browse events
            </Link>
            {!isAuthenticated && (
              <Link
                to="/register"
                className="rounded-xl border border-slate-600 px-7 py-3 text-sm font-semibold text-slate-200 transition hover:border-slate-400 hover:bg-slate-800/60"
              >
                Create free account
              </Link>
            )}
          </div>
        </div>
        <div
          data-testid="hero-border"
          aria-hidden="true"
          className="absolute inset-x-0 bottom-0 z-10 h-1 w-full bg-gradient-to-r from-indigo-500 via-purple-500 to-fuchsia-500"
        />
      </section>

      {/* Featured events */}
      <section className="mx-auto w-full max-w-7xl px-4 py-14 sm:px-6">
        <div className="mb-8 flex items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-bold text-white sm:text-3xl">
              Featured events
            </h2>
            <p className="mt-1 text-sm text-slate-400">
              A taste of what's on — sign in to book.
            </p>
          </div>
          <Link
            to="/events"
            className="shrink-0 text-sm font-semibold text-indigo-400 hover:text-indigo-300"
          >
            View all →
          </Link>
        </div>

        {loading ? (
          <Spinner label="Loading events…" />
        ) : featured.length === 0 ? (
          <EmptyState title="No upcoming events" hint="Check back soon for new listings." />
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {featured.map((event) => (
              <EventCard key={event.id} event={event} onBooked={() => {}} />
            ))}
          </div>
        )}
      </section>

      {/* Bottom CTA */}
      <section className="border-t border-slate-800/70 px-4 py-14 text-center sm:px-6">
        <h2 className="font-display text-2xl font-bold text-white">
          Ready when you are.
        </h2>
        <p className="mx-auto mt-2 max-w-md text-sm text-slate-400">
          Create an account to book tickets, track your bookings, and cancel
          free of hassle before the show.
        </p>
        <Link
          to={isAuthenticated ? '/events' : '/register'}
          className="mt-6 inline-block rounded-xl bg-gradient-to-r from-indigo-500 to-fuchsia-500 px-7 py-3 text-sm font-semibold text-white shadow-lg shadow-indigo-950/50 transition hover:brightness-110"
        >
          {isAuthenticated ? 'Go to dashboard' : 'Get started'}
        </Link>
      </section>
    </div>
  );
}
