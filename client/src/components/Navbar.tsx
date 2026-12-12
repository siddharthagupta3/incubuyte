import { Link, NavLink } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const linkClass = ({ isActive }: { isActive: boolean }) =>
  `whitespace-nowrap rounded-lg px-2.5 py-1.5 text-sm font-medium transition-colors sm:px-3 sm:py-2 ${
    isActive
      ? 'bg-indigo-500/15 text-indigo-300'
      : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
  }`;

export function Navbar() {
  const { user, isAdmin, logout } = useAuth();

  return (
    <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-slate-950/80 backdrop-blur-xl">
      <nav className="mx-auto flex min-h-16 w-full max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-2 sm:px-6">
        <Link
          to="/"
          className="shrink-0 font-display text-lg font-bold tracking-tight text-white"
        >
          Incubyte
          <span className="bg-gradient-to-r from-indigo-400 to-fuchsia-400 bg-clip-text text-transparent">
            Tickets
          </span>
        </Link>

        <div className="flex min-w-0 flex-wrap items-center gap-1 sm:gap-2">
          <NavLink to="/events" className={linkClass}>
            Events
          </NavLink>
          {user && (
            <NavLink to="/bookings" className={linkClass}>
              My Bookings
            </NavLink>
          )}
          {isAdmin && (
            <NavLink to="/admin" className={linkClass}>
              Admin
            </NavLink>
          )}

          {user ? (
            <div className="ml-1 flex items-center gap-2 sm:ml-2 sm:gap-3">
              <span className="hidden items-center gap-2 text-sm text-slate-400 sm:flex">
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-br from-indigo-500 to-fuchsia-500 text-xs font-bold text-white">
                  {user.name.charAt(0).toUpperCase()}
                </span>
                {user.name}
              </span>
              <button
                onClick={logout}
                className="whitespace-nowrap rounded-lg border border-slate-700 px-2.5 py-1.5 text-sm font-medium text-slate-200 transition hover:border-slate-500 hover:bg-slate-800 sm:px-3 sm:py-2"
              >
                Log out
              </button>
            </div>
          ) : (
            <div className="ml-1 flex items-center gap-1.5 sm:ml-2 sm:gap-2">
              <Link
                to="/login"
                className="whitespace-nowrap rounded-lg px-2.5 py-1.5 text-sm font-medium text-slate-300 transition hover:bg-slate-800 sm:px-3 sm:py-2"
              >
                Log in
              </Link>
              <Link
                to="/register"
                className="whitespace-nowrap rounded-lg bg-gradient-to-r from-indigo-500 to-fuchsia-500 px-3 py-1.5 text-sm font-semibold text-white shadow-md shadow-indigo-950/40 transition hover:brightness-110 sm:px-4 sm:py-2"
              >
                Sign up
              </Link>
            </div>
          )}
        </div>
      </nav>
    </header>
  );
}
