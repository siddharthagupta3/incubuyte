import { Link } from 'react-router-dom';

interface HeroProps {
  isAuthenticated: boolean;
}

const PRIMARY_CTA_CLASS =
  'rounded-xl bg-gradient-to-r from-indigo-500 to-fuchsia-500 px-7 py-3 text-sm font-semibold text-white shadow-lg shadow-indigo-950/50 transition hover:brightness-110';

const SECONDARY_CTA_CLASS =
  'rounded-xl border border-slate-500/70 bg-slate-950/40 px-7 py-3 text-sm font-semibold text-slate-100 backdrop-blur-sm transition hover:border-slate-300 hover:bg-slate-900/70';

/**
 * Full-bleed landing hero with stage background, readability overlay, and purple gradient border.
 */
export function Hero({ isAuthenticated }: HeroProps) {
  return (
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
        className="pointer-events-none absolute inset-0 bg-gradient-to-b from-slate-950/85 via-slate-950/70 to-slate-950"
      />

      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-32 left-1/2 h-96 w-[42rem] max-w-full -translate-x-1/2 rounded-full bg-indigo-600/20 blur-3xl"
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
          Concerts, conferences, sports and theatre — browse what's coming up,
          grab your seats in seconds, and manage every booking in one place.
        </p>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Link to="/events" className={PRIMARY_CTA_CLASS}>
            Browse events
          </Link>
          {!isAuthenticated && (
            <Link to="/register" className={SECONDARY_CTA_CLASS}>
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
  );
}
