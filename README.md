# IncubyteTickets — Event Ticket Booking System

A full-stack Event Ticket Booking application built with strict **Test-Driven Development (Red-Green-Refactor)** using **Node.js + TypeScript + Express + MongoDB (Mongoose)** on the backend and **React + TypeScript + Vite + Tailwind CSS** on the frontend.

---

## Features

- **Authentication & Authorization**
  - User registration (`POST /api/auth/register`) with email normalization, duplicate check, `bcryptjs` password hashing, and 6-digit email verification OTP (`POST /api/auth/verify-email`)
  - Two-step login with 6-digit email OTP (`POST /api/auth/login` -> `POST /api/auth/login/verify`) returning signed Bearer tokens (`1h` expiry)
  - OTP security guarantees: `crypto.randomInt` 6-digit codes stored only as salted SHA-256 hashes, 10-minute expiry, single-use invalidation, max 5 failed attempts, 60-second resend cooldown (`POST /api/auth/resend-otp`), and per-purpose isolation (`verify_email`, `login`, `reset_password`)
  - Forgot & reset password (`POST /api/auth/forgot-password` with generic 200 anti-enumeration response, `POST /api/auth/reset-password`)
  - Toggleable `OTP_ENABLED` flag (defaults to `true`; set `false` for instant register/login without OTP) and pluggable `EmailService` (Brevo HTTP API v3 in production, `FakeEmailService` in tests)
  - Role-based access control (`user` and `admin` roles) with `requireAuth` and `requireAdmin` guards
- **Event Management**
  - Browse upcoming events sorted chronologically (`GET /api/events`)
  - Multi-criteria search by name, venue, category, date range, and price range (`GET /api/events/search`)
  - Admin-only event creation with unique event code enforcement (`POST /api/events`)
  - Admin-only partial event updates (`PATCH /api/events/:id`), seat capacity expansion (`PATCH /api/events/:id/seats`), and deletion (`DELETE /api/events/:id`)
- **Ticket Bookings**
  - Atomic ticket reservation preventing overbooking under concurrent requests (`POST /api/bookings`)
  - Booking-time price snapshot (`totalPrice = event.price * tickets`), whole-number validation, and past-event protection
  - User booking history (`GET /api/bookings/me`)
  - Owner-only cancellation before event start (`POST /api/bookings/:id/cancel`) with atomic status transition and seat restoration
- **Frontend UI (`client/`)**
  - Public marketing landing page with full-width hero and featured upcoming events
  - Auth flows with email OTP verification after signup & login, 60s resend countdown timer, and Forgot Password / Reset Password screens
  - Auth-gated event browsing & filtering, ticket booking, My Bookings management, and Admin dashboard

---

## Tech Stack

| Layer | Technologies |
| --- | --- |
| **Backend** | Node.js, TypeScript (`^5.8.3`), Express (`^5.1.0`), Mongoose (`^8.15.1`), `jsonwebtoken`, `bcryptjs`, `cors`, `dotenv` |
| **Frontend** | React (`^18.3.1`), React Router (`^6.30.0`), Vite (`^6.3.5`), Tailwind CSS (`^4.1.11`) |
| **Testing** | Vitest (`^3.2.4`), Supertest (`^7.1.0`), `mongodb-memory-server`, React Testing Library, `jsdom` |

---

## Project Structure

```text
.
├── src/                        # Backend TypeScript source
│   ├── app.ts                  # Express app composition & CORS/routes wiring
│   ├── server.ts               # MongoDB connection & HTTP server entry point
│   ├── seed.ts                 # Idempotent demo users & upcoming events seeder
│   ├── controllers/            # HTTP request/response handlers
│   ├── errors/                 # Operational AppError classes
│   ├── middleware/             # JWT auth, admin guard, centralized error handler
│   ├── models/                 # Mongoose schemas (User, Event, Booking, Otp)
│   ├── repositories/           # Repository interfaces & Mongoose implementations
│   ├── routes/                 # Express routers (/api/auth, /api/events, /api/bookings)
│   ├── services/               # Auth, Event, Booking, Otp, Brevo Email, Token services
│   └── utils/                  # Shared validation & HTTP request helpers
├── tests/                      # Backend integration tests (Vitest + Supertest + mongodb-memory-server)
├── client/                     # Frontend React + Vite + Tailwind app
│   ├── public/                 # Static assets (e.g. hero-bg.jpg)
│   └── src/
│       ├── components/         # Navbar, Hero, EventCard, OtpVerificationForm, route guards
│       ├── context/            # AuthContext (JWT & user persistence)
│       ├── hooks/              # useEvents, useBookings, useCooldown
│       ├── lib/                # API client & formatters
│       ├── pages/              # Landing, Login, Register, ForgotPassword, ResetPassword, Events, BookEvent, MyBookings, Admin
│       └── tests/              # Frontend Vitest + React Testing Library tests
├── .env.example                # Backend environment template
├── package.json                # Backend scripts & dependencies
└── tsconfig.json               # TypeScript compiler configuration
```

---

## Getting Started

### Prerequisites

- **Node.js** `>= 20` (developed on `v24.11.1`)
- **MongoDB** running locally or a MongoDB Atlas connection string

### 1. Install Dependencies

```bash
# Backend dependencies
npm install

# Frontend dependencies
npm --prefix client install
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env` in the repository root:

```bash
cp .env.example .env
```

Backend environment variables (`.env`):

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `MONGO_URI` | Yes | — | MongoDB connection string (e.g. `mongodb://localhost:27017/incubuyte`) |
| `PORT` | No | `4000` | Port the Express API server listens on |
| `JWT_SECRET` | No (set in prod) | dev fallback | Secret key used to sign and verify JWTs |
| `CLIENT_ORIGIN` | No | allow all | Comma-separated allowed CORS origins (e.g. `http://localhost:5173`) |
| `OTP_ENABLED` | No | `true` | Enforce email OTP verification on registration and login (`false` disables OTP) |
| `BREVO_API_KEY` | When OTP active | — | Brevo transactional API v3 key sent in `api-key` header |
| `BREVO_SENDER_EMAIL` | When OTP active | — | Verified sender email address in your Brevo account |
| `BREVO_SENDER_NAME` | No | `IncubyteTickets` | Display name used in outgoing OTP emails |

Frontend dev server proxies `/api` to `http://localhost:4000` via `client/vite.config.ts`. See `client/.env.example` if deploying the frontend on a separate origin (`VITE_API_BASE_URL`).

#### Setting up Brevo for OTP Emails

To send real OTP verification and password-reset emails in development or production:

1. **Create a Brevo account** at [brevo.com](https://www.brevo.com) (the free tier supports transactional emails via API).
2. **Verify your sender email**:
   - Open **Senders, Domains & Dedicated IPs** -> **Senders** -> **Add a sender**.
   - Enter your name and sender email address, then click the verification link Brevo sends to that inbox.
   - Copy that exact verified email into `BREVO_SENDER_EMAIL` in `.env` (unverified senders are rejected by Brevo).
3. **Create an API key**:
   - Open your account menu (top right) -> **SMTP & API** -> **API Keys** tab -> **Generate a new API key**.
   - Name the key (e.g. `incubuyte-local`), copy it immediately, and paste it into `BREVO_API_KEY` in `.env`. **Never commit `.env` or your key.**
4. **Optional local bypass**: If you want to run locally without configuring Brevo, set `OTP_ENABLED=false` in `.env` (seeded accounts `admin@incubyte.dev` and `user@incubyte.dev` are already pre-verified).

### 3. Seed Demo Data (Optional)

```bash
npm run seed
```

This idempotently creates 10 upcoming events (across `concert`, `conference`, `sports`, and `theatre`) plus two demo accounts:

- **Admin:** `admin@incubyte.dev` / `admin123`
- **User:** `user@incubyte.dev` / `user123`

### 4. Run Locally (Separate Terminals)

Open two separate terminals from the project root and run each block independently:

**Terminal 1 — Backend API (`http://localhost:4000`):**

```bash
npm install
npm run seed
npm run dev
```

**Terminal 2 — Frontend Vite Dev Server (`http://localhost:5173`):**

```bash
cd client
npm install
npm run dev
```

For production builds:

**Terminal 1 — Backend (Production):**

```bash
npm run build
npm start
```

**Terminal 2 — Frontend (Production):**

```bash
cd client
npm run build
npm run preview
```

---

## Testing & Typechecking

Backend tests use `mongodb-memory-server` (no external MongoDB needed). Frontend tests use Vitest + React Testing Library (`jsdom`).

```bash
# Run backend tests & typecheck
npm test
npm run typecheck

# Run frontend tests & typecheck
npm --prefix client test
npm --prefix client run typecheck
```

---

## API Endpoints

All protected endpoints require `Authorization: Bearer <token>`. Error responses follow `{ "error": "<message>" }`.

### Auth (`/api/auth`)

| Method | Path | Access | Description |
| --- | --- | --- | --- |
| `POST` | `/api/auth/register` | Public | Register a new user (`role` is `'user'`); when `OTP_ENABLED=true`, creates unverified user and sends `verify_email` OTP |
| `POST` | `/api/auth/verify-email` | Public | Verify email with `{ email, otp }` to activate account |
| `POST` | `/api/auth/resend-otp` | Public | Resend a 6-digit OTP (`{ email, purpose }`, 60s cooldown) |
| `POST` | `/api/auth/login` | Public | Validate password; returns `{ otpRequired: true }` and sends `login` OTP when `OTP_ENABLED=true`, or `{ token, user }` when `false` |
| `POST` | `/api/auth/login/verify` | Public | Verify `{ email, otp }` for `login` and return `{ token, user }` |
| `POST` | `/api/auth/forgot-password` | Public | Send `reset_password` OTP if user exists; always returns generic `200` to prevent email enumeration |
| `POST` | `/api/auth/reset-password` | Public | Reset password with `{ email, otp, newPassword }` (min 6 chars, invalidates OTP after use) |

### Events (`/api/events`)

| Method | Path | Access | Description |
| --- | --- | --- | --- |
| `GET` | `/api/events` | Public | List upcoming events sorted by `startTime` |
| `GET` | `/api/events/search` | Public | Search events by `name`, `venue`, `category`, `startDate`, `endDate`, `minPrice`, `maxPrice` |
| `POST` | `/api/events` | Admin | Create an event with a unique uppercase `code` |
| `PATCH` | `/api/events/:id` | Admin | Partially update event fields while keeping `code` unique |
| `PATCH` | `/api/events/:id/seats` | Admin | Add seats (`{ seats }`), increasing `totalSeats` and `availableSeats` |
| `DELETE` | `/api/events/:id` | Admin | Delete an event |

### Bookings (`/api/bookings`)

| Method | Path | Access | Description |
| --- | --- | --- | --- |
| `POST` | `/api/bookings` | Authenticated | Book whole-number tickets for an upcoming event (`{ eventId, tickets }`) |
| `GET` | `/api/bookings/me` | Authenticated | List the authenticated user's bookings (newest first) |
| `POST` | `/api/bookings/:id/cancel` | Booking Owner | Cancel a confirmed booking before event start and restore seats |
