# Test & Coverage Report

- **Date:** 2026-12-13
- **Overall Status:** All **218** automated tests across **39** test files pass (`0` failed, `0` skipped).

---

## Summary Totals

| Suite | Command | Test Files | Tests | Passed | Failed | Skipped | Raw Output |
| --- | --- | ---: | ---: | ---: | ---: | ---: | --- |
| **Backend** | `npm test` | 20 | 133 | 133 | 0 | 0 | [backend-test-output.txt](./reports/backend-test-output.txt) |
| **Frontend** | `npm --prefix client test` | 19 | 85 | 85 | 0 | 0 | [frontend-test-output.txt](./reports/frontend-test-output.txt) |
| **Total** | — | **39** | **218** | **218** | **0** | **0** | — |

> **Test Environment Notes:**
> - Backend integration tests run Express + Mongoose against `mongodb-memory-server` and inject `FakeEmailService` so tests never make network calls to Brevo or external databases.
> - Frontend tests run in `jsdom` with `client/src/lib/api.ts` mocked (except `client/src/tests/api.test.ts` which tests `apiClient` configuration); `jsdom` validates DOM, accessibility roles, and responsive Tailwind classes rather than real browser pixel layout.

---

## Coverage Summary (`@vitest/coverage-v8`)

| Suite | Scope | Command | Stmts | Branch | Funcs | Lines | Raw Output |
| --- | --- | --- | ---: | ---: | ---: | ---: | --- |
| **Backend** | `src/**/*.ts` | `npx vitest run --coverage --coverage.reporter=text --coverage.include="src/**/*.ts"` | 93.12% | 88.51% | 97.84% | 93.12% | [backend-coverage.txt](./reports/backend-coverage.txt) |
| **Frontend** | `client/src/**/*.{ts,tsx}` (excl. `src/tests/**`) | `cd client && npx vitest run --coverage --coverage.reporter=text --coverage.include="src/**/*.ts" --coverage.include="src/**/*.tsx" --coverage.exclude="src/tests/**"` | 87.77% | 81.79% | 64.74% | 87.77% | [frontend-coverage.txt](./reports/frontend-coverage.txt) |

**Notable uncovered modules/gaps reported by V8 coverage:**
- **Backend:** `src/server.ts` (`0%` — process startup, `mongoose.connect`, and signal handling tested via runtime execution rather than unit tests) and `src/repositories/mongo-errors.ts` (`14.28%` — duplicate-key fallback branch).
- **Frontend:** `client/src/main.tsx` (`0%` — React DOM mount entry), `client/src/components/EventFormModal.tsx` (`57.14%`), `client/src/pages/VerifyEmailPage.tsx` (`52.00%` — standalone route page covered primarily via `OtpVerificationForm` and `VerifyEmailFlow`), and `client/src/lib/api.ts` (`61.14%` — many HTTP endpoint helpers are mocked in component suites).

---

## Feature-to-Test File Mapping

### Backend (`tests/`)

| Feature / Area | Endpoint(s) / Module | Test File | Tests |
| --- | --- | --- | ---: |
| User Registration | `POST /api/auth/register` | [`tests/auth.register.test.ts`](./tests/auth.register.test.ts) | 8 |
| Register Email Verification & Resend OTP | `POST /api/auth/verify-email`, `/api/auth/resend-otp` | [`tests/auth.register-verify.test.ts`](./tests/auth.register-verify.test.ts) | 5 |
| User Login (JWT, `OTP_ENABLED=false`) | `POST /api/auth/login` | [`tests/auth.login.test.ts`](./tests/auth.login.test.ts) | 7 |
| Two-Step Login with OTP | `POST /api/auth/login`, `/api/auth/login/verify` | [`tests/auth.login-otp.test.ts`](./tests/auth.login-otp.test.ts) | 8 |
| Forgot & Reset Password (OTP) | `POST /api/auth/forgot-password`, `/api/auth/reset-password` | [`tests/auth.forgot-password.test.ts`](./tests/auth.forgot-password.test.ts) | 8 |
| OTP Core Rules (generation, hash, TTL, attempts, cooldown) | `OtpService`, `MongooseOtpRepository` | [`tests/otp.core.test.ts`](./tests/otp.core.test.ts) | 6 |
| Configurable OTP Resend Cooldown | `OTP_RESEND_COOLDOWN_SECONDS` | [`tests/otp.cooldown.test.ts`](./tests/otp.cooldown.test.ts) | 4 |
| Email Service (Fake & Brevo `fetch`) | `FakeEmailService`, `BrevoEmailService` | [`tests/email.service.test.ts`](./tests/email.service.test.ts) | 4 |
| Admin-Only Role Guard | `requireAuth`, `requireAdmin` | [`tests/admin-guard.test.ts`](./tests/admin-guard.test.ts) | 6 |
| Add Event (Unique Code) | `POST /api/events` | [`tests/events.add.test.ts`](./tests/events.add.test.ts) | 9 |
| List Upcoming Events | `GET /api/events` | [`tests/events.list.test.ts`](./tests/events.list.test.ts) | 3 |
| Multi-Criteria Event Search | `GET /api/events/search` | [`tests/events.search.test.ts`](./tests/events.search.test.ts) | 11 |
| Update Event (Admin) | `PATCH /api/events/:id` | [`tests/events.update.test.ts`](./tests/events.update.test.ts) | 10 |
| Delete Event (Admin) | `DELETE /api/events/:id` | [`tests/events.delete.test.ts`](./tests/events.delete.test.ts) | 6 |
| Add Seats (Admin) | `PATCH /api/events/:id/seats` | [`tests/events.add-seats.test.ts`](./tests/events.add-seats.test.ts) | 6 |
| Book Tickets & Concurrency Control | `POST /api/bookings` | [`tests/bookings.create.test.ts`](./tests/bookings.create.test.ts) | 9 |
| My Bookings List | `GET /api/bookings/me` | [`tests/bookings.my-bookings.test.ts`](./tests/bookings.my-bookings.test.ts) | 4 |
| Cancel Booking & Seat Return | `POST /api/bookings/:id/cancel` | [`tests/bookings.cancel.test.ts`](./tests/bookings.cancel.test.ts) | 7 |
| PDF Route Aliases | `PUT /api/events/:id`, `POST /api/events/:id/add-seats`, `POST /api/events/:id/book` | [`tests/events.pdf-routes.test.ts`](./tests/events.pdf-routes.test.ts) | 6 |
| Idempotent Seed & Relative Dates | `src/seed.ts` | [`tests/seed.test.ts`](./tests/seed.test.ts) | 6 |

### Frontend (`client/src/tests/`)

| Feature / Component | Routes / Modules | Test File | Tests |
| --- | --- | --- | ---: |
| Axios Client & `VITE_API_URL` Base URL | `client/src/lib/api.ts` | [`client/src/tests/api.test.ts`](./client/src/tests/api.test.ts) | 3 |
| Protected & Admin Route Guards | `ProtectedRoute`, `AdminRoute` | [`client/src/tests/routes.test.tsx`](./client/src/tests/routes.test.tsx) | 5 |
| Public Landing Page & Auth Gate | `/`, `LandingPage`, `App` | [`client/src/tests/LandingPage.test.tsx`](./client/src/tests/LandingPage.test.tsx), [`client/src/tests/authGate.test.tsx`](./client/src/tests/authGate.test.tsx) | 7 |
| Hero Layout & Background Image | `Hero` | [`client/src/tests/Hero.test.tsx`](./client/src/tests/Hero.test.tsx) | 3 |
| Unified Tabbed Login / Sign Up Page | `/login`, `/register`, `AuthPage` | [`client/src/tests/AuthPage.test.tsx`](./client/src/tests/AuthPage.test.tsx), [`client/src/tests/LoginPage.test.tsx`](./client/src/tests/LoginPage.test.tsx) | 8 |
| Register -> Email OTP Flow & `OtpInput` | `/verify-email`, `OtpInput` | [`client/src/tests/VerifyEmailFlow.test.tsx`](./client/src/tests/VerifyEmailFlow.test.tsx) | 4 |
| Login OTP Step & Redirect | `/login`, `AuthPage` | [`client/src/tests/LoginOtpFlow.test.tsx`](./client/src/tests/LoginOtpFlow.test.tsx) | 3 |
| Forgot -> Reset Password Flow | `/forgot-password`, `/reset-password` | [`client/src/tests/ResetPasswordFlow.test.tsx`](./client/src/tests/ResetPasswordFlow.test.tsx), [`client/src/tests/OtpAuthFlow.test.tsx`](./client/src/tests/OtpAuthFlow.test.tsx) | 11 |
| Dynamic Resend Cooldown Countdown | `OtpVerificationForm`, `useCooldown` | [`client/src/tests/OtpCooldown.test.tsx`](./client/src/tests/OtpCooldown.test.tsx) | 3 |
| Post-Auth Redirect (`/` & Protected `from`) | `AuthPage`, `VerifyEmailPage` | [`client/src/tests/PostAuthRedirect.test.tsx`](./client/src/tests/PostAuthRedirect.test.tsx) | 4 |
| Event Card & Booking Link States | `EventCard` | [`client/src/tests/EventCard.test.tsx`](./client/src/tests/EventCard.test.tsx) | 5 |
| Dedicated Booking Checkout & Demo Payment | `/events/:id/book`, `BookEventPage` | [`client/src/tests/BookEventPage.test.tsx`](./client/src/tests/BookEventPage.test.tsx) | 7 |
| My Bookings & Cancellation UI | `/bookings`, `MyBookingsPage` | [`client/src/tests/MyBookingsPage.test.tsx`](./client/src/tests/MyBookingsPage.test.tsx) | 6 |
| Mobile Responsive Layout Safeguards | `Navbar`, `OtpInput`, `App`, `Hero`, `AdminPage`, `EventCard`, `MyBookingsPage` | [`client/src/tests/MobileResponsive.test.tsx`](./client/src/tests/MobileResponsive.test.tsx) | 6 |
| Mobile Hamburger Menu (`< md`) | `Navbar` | [`client/src/tests/NavbarMobileMenu.test.tsx`](./client/src/tests/NavbarMobileMenu.test.tsx) | 6 |
| Expired JWT & `401` Session Cleanup | `AuthContext`, `client/src/lib/api.ts`, `ProtectedRoute` | [`client/src/tests/SessionExpiry.test.tsx`](./client/src/tests/SessionExpiry.test.tsx) | 4 |
