import type { ReactNode } from 'react';

export const DEFAULT_POST_AUTH_PATH = '/';

export interface AuthLocationState {
  from?: string;
  notice?: string;
}

/**
 * Resolves the post-authentication redirect path, restricting open redirects to internal routes.
 */
export function getRedirectTarget(
  state: unknown,
  fallback = DEFAULT_POST_AUTH_PATH
): string {
  const from = (state as AuthLocationState | null)?.from;
  return typeof from === 'string' && from.startsWith('/') ? from : fallback;
}

export function getProtectedFrom(state: unknown): string | undefined {
  const from = (state as AuthLocationState | null)?.from;
  return typeof from === 'string' && from.startsWith('/') ? from : undefined;
}

export const AUTH_INPUT_CLASS =
  'w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus:border-indigo-500 focus:outline-none';

export const AUTH_SUBMIT_BUTTON_CLASS =
  'w-full rounded-lg bg-gradient-to-r from-indigo-500 to-fuchsia-500 py-2.5 text-sm font-semibold text-white shadow-md shadow-indigo-950/40 transition hover:brightness-110 disabled:opacity-50';

interface AuthFormLayoutProps {
  title: string;
  subtitle: string;
  children: ReactNode;
}

/**
 * Shared centered card layout for authentication, OTP, and password reset screens.
 */
export function AuthFormLayout({ title, subtitle, children }: AuthFormLayoutProps) {
  return (
    <div className="mx-auto w-full min-w-0 max-w-md">
      <h1 className="font-display text-2xl font-bold text-white">{title}</h1>
      <p className="mt-1 break-words text-sm text-slate-400">{subtitle}</p>
      <div className="mt-6 rounded-2xl border border-slate-800 bg-slate-900/80 p-5 shadow-xl shadow-black/30 backdrop-blur sm:p-6">
        {children}
      </div>
    </div>
  );
}
