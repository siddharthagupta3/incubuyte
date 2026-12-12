# IncubyteTickets — Event Ticket Booking System

Full-stack Event Ticket Booking platform built with **Node.js, TypeScript, Express, MongoDB (Mongoose)** and **React, Vite, Tailwind CSS**, developed with **strict Red–Green–Refactor TDD** (**164 automated tests passing** across backend and frontend).

---

## Engineering Highlights

- **Strict TDD Workflow:** Backend API features, booking flow UI, and OTP / password-reset modules were built in serial `test:` -> `feat:` -> `refactor:` commits.
- **Zero-Overbooking Seat Concurrency:** Ticket reservation and booking cancellation use atomic conditional database updates to prevent double-booking and duplicate seat refunds under concurrent requests.
- **Production-Grade Auth & OTP Security:**
  - Two-step email verification on registration and login, plus Forgot/Reset Password.
  - 6-digit `crypto.randomInt` OTPs stored **only as salted SHA-256 hashes** (`10m` TTL, single-use, `5`-attempt invalidation, `60s` resend cooldown, per-purpose isolation).
  - Anti-enumeration `/api/auth/forgot-password` (identical generic `200` for known and unknown emails), `bcryptjs` password hashing, JWT (`1h`) auth, and `user` / `admin` RBAC.
- **Clean Architecture & Test Isolation:** `Router -> Controller -> Service -> Repository` layering with dependency-injected `EmailService` (`BrevoEmailService` via native `fetch` in production, `FakeEmailService` in tests so suites never trigger external emails).

---

## Tech Stack

| Layer | Stack |
| --- | --- |
| **Backend** | Node.js `>= 20`, TypeScript, Express 5, Mongoose 8, `jsonwebtoken`, `bcryptjs`, `cors`, `dotenv` |
| **Frontend** | React 18, TypeScript, React Router 6, Vite 6, Tailwind CSS 4 |
| **Testing** | Vitest, Supertest, `mongodb-memory-server`, React Testing Library, `jsdom` |

---

## Quick Start (Separate Terminals)

Copy the root env template first (`cp .env.example .env`) and configure `MONGO_URI`.

**Terminal 1 — Backend API (`http://localhost:4000`):**

```bash
npm install
npm run seed
npm run dev
```

**Terminal 2 — Frontend Dev Server (`http://localhost:5173`):**

```bash
cd client
npm install
npm run dev
```

**Production Build & Run:**

```bash
# Terminal 1 (Backend)
npm run build && npm start

# Terminal 2 (Frontend)
cd client && npm run build && npm run preview
```

### Seed Accounts (Pre-Verified)

`npm run seed` idempotently seeds **10 upcoming events** (`concert`, `conference`, `sports`, `theatre`) and two accounts:

- **Admin:** `admin@incubyte.dev` / `admin123`
- **User:** `user@incubyte.dev` / `user123`

---

## Environment Variables & Brevo OTP Setup

Backend `.env` (see `.env.example`):

| Variable | Required | Default | Purpose |
| --- | --- | --- | --- |
| `MONGO_URI` | Yes | — | MongoDB connection string |
| `PORT` | No | `4000` | Express server port |
| `JWT_SECRET` | Prod | dev fallback | JWT signing secret |
| `CLIENT_ORIGIN` | No | allow all | Comma-separated allowed CORS origins |
| `OTP_ENABLED` | No | `true` | Enforce email OTP on signup/login (`false` disables OTP) |
| `BREVO_API_KEY` | When OTP active | — | Brevo transactional API v3 key (`api-key` header) |
| `BREVO_SENDER_EMAIL` | When OTP active | — | Verified sender email in Brevo |
| `BREVO_SENDER_NAME` | No | `IncubyteTickets` | Sender display name |

Frontend `client/.env.example` proxies `/api` to `http://localhost:4000` in dev; set `VITE_API_BASE_URL` only when deploying frontend and backend on separate origins.

### Brevo Setup (for Real OTP Emails)

1. Create a free account at [brevo.com](https://www.brevo.com).
2. **Verify Sender:** **Senders, Domains & Dedicated IPs -> Senders -> Add a sender**, confirm via inbox link, and put that email in `BREVO_SENDER_EMAIL`.
3. **Create API Key:** Account menu -> **SMTP & API -> API Keys -> Generate a new API key**, and paste it into `BREVO_API_KEY` in `.env` (never commit `.env`).
4. **Local Bypass (Optional):** Set `OTP_ENABLED=false` in `.env` to run locally without Brevo.

---

## Verification (Tests & Typecheck)

```bash
# Backend (uses mongodb-memory-server; 18 files, 120 tests passing)
npm test
npm run typecheck

# Frontend (API mocked with Vitest + RTL; 9 files, 44 tests passing)
npm --prefix client test
npm --prefix client run typecheck
```

---

## API Reference

Protected routes require `Authorization: Bearer <token>`. Errors return `{ "error": "<message>" }`.

### Auth (`/api/auth`)

| Method | Endpoint | Access | Behavior |
| --- | --- | --- | --- |
| `POST` | `/api/auth/register` | Public | Create user; sends `verify_email` OTP (`otpRequired: true`) when enabled |
| `POST` | `/api/auth/verify-email` | Public | Verify email using `{ email, otp }` |
| `POST` | `/api/auth/resend-otp` | Public | Resend 6-digit OTP (`{ email, purpose }`, `60s` cooldown) |
| `POST` | `/api/auth/login` | Public | Check credentials; sends `login` OTP (`{ otpRequired: true }`) or returns JWT if `OTP_ENABLED=false` |
| `POST` | `/api/auth/login/verify` | Public | Verify `{ email, otp }` and return `{ token, user }` |
| `POST` | `/api/auth/forgot-password` | Public | Send `reset_password` OTP if user exists; always returns generic `200` |
| `POST` | `/api/auth/reset-password` | Public | Reset password via `{ email, otp, newPassword }` (min 6 chars, single-use OTP) |

### Events (`/api/events`) & Bookings (`/api/bookings`)

| Method | Endpoint | Access | Behavior |
| --- | --- | --- | --- |
| `GET` | `/api/events` | Public | List upcoming events sorted by `startTime` |
| `GET` | `/api/events/search` | Public | Filter by `name`, `venue`, `category`, `startDate`, `endDate`, `minPrice`, `maxPrice` |
| `POST` | `/api/events` | Admin | Create event with unique uppercase `code` |
| `PATCH` | `/api/events/:id` | Admin | Update event fields keeping `code` unique |
| `PATCH` | `/api/events/:id/seats` | Admin | Increase `totalSeats` & `availableSeats` |
| `DELETE` | `/api/events/:id` | Admin | Delete event |
| `POST` | `/api/bookings` | User | Atomically reserve whole-number tickets (`totalPrice = price * tickets`) |
| `GET` | `/api/bookings/me` | User | List caller's bookings (newest first) |
| `POST` | `/api/bookings/:id/cancel` | Owner | Atomically cancel before event start and restore seats |

---

## Project Structure

```text
├── src/
│   ├── app.ts / server.ts / seed.ts
│   ├── controllers/        # Express HTTP handlers
│   ├── errors/             # Operational AppError subclasses
│   ├── middleware/         # JWT auth, admin guard, error handler
│   ├── models/             # User, Event, Booking, Otp Mongoose schemas
│   ├── repositories/       # Data-access interfaces & Mongoose repos
│   ├── routes/             # /api/auth, /api/events, /api/bookings routers
│   └── services/           # Auth, Event, Booking, Otp, Email (Brevo/Fake), Token
├── tests/                  # 18 Vitest + Supertest integration test suites
└── client/src/
    ├── components/         # Navbar, Hero, EventCard, OtpVerificationForm, AuthFormLayout, guards
    ├── context/            # AuthContext (JWT + user persistence)
    ├── hooks/              # useEvents, useBookings, useCooldown
    ├── lib/                # Typed fetch API client & formatters
    ├── pages/              # Landing, Login, Register, ForgotPassword, ResetPassword, Events, BookEvent, MyBookings, Admin
    └── tests/              # 9 Vitest + React Testing Library suites
```
