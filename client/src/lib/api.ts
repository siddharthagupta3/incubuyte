import type {
  CreateEventPayload,
  EventSearchParams,
  PublicBooking,
  PublicEvent,
  PublicUser,
  UpdateEventPayload,
} from '../types';

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? '';
const TOKEN_KEY = 'incubyte.token';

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

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  body?: unknown;
  auth?: boolean;
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, auth = false } = options;

  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (auth) {
    const token = getStoredToken();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
  }

  const response = await fetch(`${API_BASE}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  const data: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    const message =
      typeof data === 'object' &&
      data !== null &&
      'error' in data &&
      typeof (data as { error: unknown }).error === 'string'
        ? (data as { error: string }).error
        : `Request failed with status ${response.status}`;
    throw new ApiError(response.status, message);
  }

  return data as T;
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
}): Promise<{ user: PublicUser }> {
  return request('/api/auth/register', { method: 'POST', body: input });
}

export function login(input: {
  email: string;
  password: string;
}): Promise<{ token: string; user: PublicUser }> {
  return request('/api/auth/login', { method: 'POST', body: input });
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
