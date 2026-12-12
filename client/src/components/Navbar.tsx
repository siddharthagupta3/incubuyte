import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const MOBILE_MENU_ID = 'mobile-nav-menu';

const NAV_CONTROL_BASE =
  'whitespace-nowrap rounded-lg px-2.5 py-1.5 text-sm font-medium transition sm:px-3 sm:py-2';

const linkClass = ({ isActive }: { isActive: boolean }) =>
  `${NAV_CONTROL_BASE} ${
    isActive
      ? 'bg-indigo-500/15 text-indigo-300'
      : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
  }`;

const mobileLinkClass = ({ isActive }: { isActive: boolean }) =>
  `block w-full rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
    isActive
      ? 'bg-indigo-500/15 text-indigo-300'
      : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
  }`;

export function Navbar() {
  const { user, isAdmin, logout } = useAuth();
  const { pathname, search } = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);

  const closeMenu = () => setMenuOpen(false);

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname, search]);

  useEffect(() => {
    if (!menuOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [menuOpen]);

  return (
    <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-slate-950/80 backdrop-blur-xl">
      <nav className="mx-auto flex min-h-16 w-full max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-2 sm:px-6">
        <Link
          to="/"
          onClick={closeMenu}
          className="shrink-0 font-display text-lg font-bold tracking-tight text-white"
        >
          Incubyte
          <span className="bg-gradient-to-r from-indigo-400 to-fuchsia-400 bg-clip-text text-transparent">
            Tickets
          </span>
        </Link>

        <button
          type="button"
          onClick={() => setMenuOpen((open) => !open)}
          aria-label={menuOpen ? 'Close menu' : 'Open menu'}
          aria-expanded={menuOpen}
          aria-controls={MOBILE_MENU_ID}
          className="inline-flex items-center justify-center rounded-lg border border-slate-700/80 bg-slate-900/70 p-2 text-slate-200 transition hover:border-slate-500 hover:bg-slate-800 hover:text-white md:hidden"
        >
          {menuOpen ? (
            <svg
              aria-hidden="true"
              className="h-5 w-5"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          ) : (
            <svg
              aria-hidden="true"
              className="h-5 w-5"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <line x1="3" y1="6" x2="21" y2="6" />
              <line x1="3" y1="12" x2="21" y2="12" />
              <line x1="3" y1="18" x2="21" y2="18" />
            </svg>
          )}
        </button>

        <div className="hidden min-w-0 flex-wrap items-center gap-1 md:flex sm:gap-2">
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
                className={`${NAV_CONTROL_BASE} border border-slate-700 text-slate-200 hover:border-slate-500 hover:bg-slate-800`}
              >
                Log out
              </button>
            </div>
          ) : (
            <div className="ml-1 flex items-center gap-1.5 sm:ml-2 sm:gap-2">
              <Link
                to="/login"
                className={`${NAV_CONTROL_BASE} text-slate-300 hover:bg-slate-800`}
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

      {menuOpen && (
        <div
          id={MOBILE_MENU_ID}
          className="w-full max-w-full border-t border-slate-800/80 bg-gradient-to-b from-slate-950/95 to-slate-900/95 px-4 pb-4 pt-3 shadow-xl backdrop-blur-xl md:hidden"
        >
          <div className="flex flex-col gap-1.5">
            <NavLink to="/events" onClick={closeMenu} className={mobileLinkClass}>
              Events
            </NavLink>
            {user && (
              <NavLink to="/bookings" onClick={closeMenu} className={mobileLinkClass}>
                My Bookings
              </NavLink>
            )}
            {isAdmin && (
              <NavLink to="/admin" onClick={closeMenu} className={mobileLinkClass}>
                Admin
              </NavLink>
            )}

            <div className="mt-2 border-t border-slate-800/80 pt-3">
              {user ? (
                <div className="flex flex-col gap-2">
                  <div className="flex min-w-0 items-center gap-2 px-1 text-sm text-slate-300">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-indigo-500 to-fuchsia-500 text-xs font-bold text-white">
                      {user.name.charAt(0).toUpperCase()}
                    </span>
                    <span className="truncate">{user.name}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      logout();
                      closeMenu();
                    }}
                    className="w-full rounded-lg border border-slate-700 px-3 py-2 text-left text-sm font-medium text-slate-200 transition hover:border-slate-500 hover:bg-slate-800"
                  >
                    Log out
                  </button>
                </div>
              ) : (
                <div className="flex flex-col gap-2">
                  <Link
                    to="/login"
                    onClick={closeMenu}
                    className="w-full rounded-lg border border-slate-700/80 px-3 py-2 text-center text-sm font-medium text-slate-200 transition hover:bg-slate-800"
                  >
                    Log in
                  </Link>
                  <Link
                    to="/register"
                    onClick={closeMenu}
                    className="w-full rounded-lg bg-gradient-to-r from-indigo-500 to-fuchsia-500 px-3 py-2 text-center text-sm font-semibold text-white shadow-md shadow-indigo-950/40 transition hover:brightness-110"
                  >
                    Sign up
                  </Link>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
