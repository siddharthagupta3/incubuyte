import axios from 'axios';
import type {
  AuthResult,
  CreateEventPayload,
  EventSearchParams,
  LoginResult,
  OtpActionResponse,
  OtpPurpose,
  PublicBooking,
  PublicEvent,
  PublicUser,
  RegisterResult,
  UpdateEventPayload,
} from '../types';

const API_BASE = import.meta.env.VITE_API_URL ?? '';
const TOKEN_KEY = 'incubyte.token';

export const apiClient = axios.create({
  baseURL: API_BASE,
  headers: { 'Content-Type': 'application/json' },
});

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function storeToken(token: string | null): void {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

function decodeJwtPayload(token: string): { exp?: unknown } | null {
  const parts = token.split('.');
  if (parts.length !== 3) {
    return null;
  }
  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
    return JSON.parse(atob(padded)) as { exp?: unknown };
  } catch {
    return null;
  }
}

/**
 * Returns true if a 3-part JWT has a numeric `exp` claim that has passed.
 * Opaque non-JWT test tokens return false.
 */
export function isTokenExpired(token: string): boolean {
  const payload = decodeJwtPayload(token);
  return (
    payload !== null &&
    typeof payload.exp === 'number' &&
    payload.exp * 1000 <= Date.now()
  );
}

let unauthorizedHandler: (() => void) | null = null;

export function setUnauthorizedHandler(handler: (() => void) | null): void {
  unauthorizedHandler = handler;
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  body?: unknown;
  auth?: boolean;
}

function toApiError(status: number, data: unknown): ApiError {
  const message =
    typeof data === 'object' &&
    data !== null &&
    'error' in data &&
    typeof (data as { error: unknown }).error === 'string'
      ? (data as { error: string }).error
      : `Request failed with status ${status}`;
  return new ApiError(status, message);
}

function throwRequestError(status: number, data: unknown, auth: boolean): never {
  if (auth && status === 401) {
    storeToken(null);
    unauthorizedHandler?.();
  }
  throw toApiError(status, data);
}

function buildAuthHeaders(auth: boolean): Record<string, string> {
  const token = auth ? getStoredToken() : null;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, auth = false } = options;

  try {
    const response = await apiClient.request<T>({
      url: path,
      method,
      headers: buildAuthHeaders(auth),
      data: body,
    });
    if (response.status >= 400) {
      throwRequestError(response.status, response.data, auth);
    }
    return response.data;
  } catch (err) {
    if (axios.isAxiosError(err) && err.response) {
      throwRequestError(err.response.status, err.response.data, auth);
    }
    throw err;
  }
}

function withQuery(path: string, params: EventSearchParams): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') {
      search.set(key, value);
    }
  }
  const query = search.toString();
  return query ? `${path}?${query}` : path;
}

/* ------------------------------ Auth ------------------------------ */

export function register(input: {
  name: string;
  email: string;
  password: string;
}): Promise<RegisterResult> {
  return request('/api/auth/register', { method: 'POST', body: input });
}

export function verifyEmail(input: {
  email: string;
  otp: string;
}): Promise<{ message: string; user?: PublicUser }> {
  return request('/api/auth/verify-email', { method: 'POST', body: input });
}

export function resendOtp(input: {
  email: string;
  purpose: OtpPurpose;
}): Promise<OtpActionResponse> {
  return request('/api/auth/resend-otp', { method: 'POST', body: input });
}

export function login(input: {
  email: string;
  password: string;
}): Promise<LoginResult> {
  return request('/api/auth/login', { method: 'POST', body: input });
}

export function verifyLogin(input: {
  email: string;
  otp: string;
}): Promise<AuthResult> {
  return request('/api/auth/login/verify', { method: 'POST', body: input });
}

export function forgotPassword(input: {
  email: string;
}): Promise<OtpActionResponse> {
  return request('/api/auth/forgot-password', { method: 'POST', body: input });
}

export function resetPassword(input: {
  email: string;
  otp: string;
  newPassword: string;
}): Promise<{ message: string }> {
  return request('/api/auth/reset-password', { method: 'POST', body: input });
}

/* ------------------------------ Events ---------------------------- */

export function listUpcomingEvents(): Promise<{ events: PublicEvent[] }> {
  return request('/api/events');
}

export function searchEvents(
  params: EventSearchParams
): Promise<{ events: PublicEvent[] }> {
  return request(withQuery('/api/events/search', params));
}

export function createEvent(
  payload: CreateEventPayload
): Promise<{ event: PublicEvent }> {
  return request('/api/events', { method: 'POST', body: payload, auth: true });
}

export function updateEvent(
  id: string,
  payload: UpdateEventPayload
): Promise<{ event: PublicEvent }> {
  return request(`/api/events/${id}`, {
    method: 'PATCH',
    body: payload,
    auth: true,
  });
}

export function addSeats(
  id: string,
  seats: number
): Promise<{ event: PublicEvent }> {
  return request(`/api/events/${id}/seats`, {
    method: 'PATCH',
    body: { seats },
    auth: true,
  });
}

export function deleteEvent(id: string): Promise<{ message: string }> {
  return request(`/api/events/${id}`, { method: 'DELETE', auth: true });
}

/* ----------------------------- Bookings --------------------------- */

export function createBooking(input: {
  eventId: string;
  tickets: number;
}): Promise<{ booking: PublicBooking }> {
  return request('/api/bookings', { method: 'POST', body: input, auth: true });
}

export function getMyBookings(): Promise<{ bookings: PublicBooking[] }> {
  return request('/api/bookings/me', { auth: true });
}

export function cancelBooking(id: string): Promise<{ booking: PublicBooking }> {
  return request(`/api/bookings/${id}/cancel`, { method: 'POST', auth: true });
}
