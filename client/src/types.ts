/** Shared API types mirroring the backend contract. */

export type UserRole = 'user' | 'admin';

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  isVerified?: boolean;
}

export type OtpPurpose = 'verify_email' | 'login' | 'reset_password';

export interface OtpActionResponse {
  message: string;
  resendCooldownSeconds?: number;
}

export interface AuthResult {
  token: string;
  user: PublicUser;
}

export type LoginResult =
  | AuthResult
  | { otpRequired: true; resendCooldownSeconds?: number };

export interface RegisterResult {
  user: PublicUser;
  otpRequired?: boolean;
  resendCooldownSeconds?: number;
}

export interface PublicEvent {
  id: string;
  code: string;
  title: string;
  description: string;
  venue: string;
  category: string;
  /** ISO-8601 string */
  startTime: string;
  totalSeats: number;
  availableSeats: number;
  price: number;
}

export type BookingStatus = 'confirmed' | 'cancelled';

export interface PublicBooking {
  id: string;
  userId: string;
  eventId: string;
  tickets: number;
  totalPrice: number;
  /** ISO-8601 string */
  bookingDate: string;
  status: BookingStatus;
}

export interface EventSearchParams {
  name?: string;
  venue?: string;
  category?: string;
  startDate?: string;
  endDate?: string;
  minPrice?: string;
  maxPrice?: string;
}

export interface CreateEventPayload {
  code: string;
  title: string;
  venue: string;
  startTime: string;
  totalSeats: number;
  price: number;
  description?: string;
  category?: string;
}

export type UpdateEventPayload = Partial<CreateEventPayload>;
