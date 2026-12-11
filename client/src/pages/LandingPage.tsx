import { Link } from 'react-router-dom';
import { EventCard } from '../components/EventCard';
import { Hero } from '../components/Hero';
import { EmptyState, Spinner } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useEvents } from '../hooks/useEvents';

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
      <Hero isAuthenticated={isAuthenticated} />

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
          <EmptyState
            title="No upcoming events"
            hint="Check back soon for new listings."
          />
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
