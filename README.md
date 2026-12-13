# IncubyteTickets — Event Ticket Booking System

IncubyteTickets is a full-stack Event Ticket Booking application built with Node.js, TypeScript, Express, MongoDB (Mongoose), and a React, Vite, and Tailwind CSS client. Users can register, verify their email, browse and filter upcoming events, reserve tickets atomically without overbooking, and cancel bookings before an event starts, while admins manage events and seat inventory.

**Live Links:**
- Frontend (Vercel): https://incubuyte.vercel.app
- Backend API (Render): https://incubuyte-1.onrender.com
- Note: The free Render tier spins down after inactivity, so the first API request after idle time can take roughly **50 seconds** to wake up.

---

## Features

### User Features
- **Register & Log In:** Account creation and JWT authentication on a unified tabbed `/login` / `/register` page.
- **Browse & Search Upcoming Events:** View upcoming events on `/` and `/events`, and filter by name, venue, category (`concert`, `conference`, `sports`, `theatre`), date range, and price range.
- **Ticket Booking:** Dedicated `/events/:id/book` page displaying event time, available seats, ticket quantity validation, live price calculation, and a simulated demo payment selector.
- **My Bookings & Cancellation:** View booking history on `/bookings` and cancel confirmed bookings before the event begins.

### Admin Features
- **Event Management (`/admin`):** Create new events with a unique code, update existing event details, add seats to inventory (`totalSeats` and `availableSeats`), and delete events.

### Optional OTP Verification & Password Reset (Brevo)
- Controlled by `OTP_ENABLED` (`true` by default; setting `OTP_ENABLED=false` lets registration and login complete immediately without OTP).
- Supports `verify_email` on registration, two-step `login` OTP verification, `resend-otp` with configurable cooldown (`OTP_RESEND_COOLDOWN_SECONDS`), and `forgot-password` / `reset-password` via Brevo's SMTP REST API.

---

## Tech Stack & Architecture

- **Backend:** Node.js, TypeScript, Express 5, Mongoose 8, `jsonwebtoken`, `bcryptjs`, `cors`, `dotenv`
- **Frontend:** React 18, TypeScript, React Router 6, Axios, Vite 6, Tailwind CSS 4
- **Testing:** Vitest, Supertest, `mongodb-memory-server`, React Testing Library, `jsdom`, `@vitest/coverage-v8`

Backend requests follow a layered separation of concerns:

`Routes -> Controllers -> Services -> Repositories -> Mongoose Models` with centralized `AppError` handling in `src/middleware/error-handler.ts`.

```text
.
├── src/
│   ├── app.ts                  # Express composition root (CORS, DI, routers, error handler)
│   ├── server.ts               # MongoDB connection and HTTP server entrypoint
│   ├── seed.ts                 # Idempotent demo users and relative-date events seeder
│   ├── controllers/            # HTTP request/response handlers (auth, event, booking)
│   ├── errors/                 # Operational AppError HTTP classes
│   ├── middleware/             # Bearer JWT auth, admin role guard, error handler
│   ├── models/                 # Mongoose schemas (User, Event, Booking, Otp)
│   ├── repositories/           # Mongoose repository implementations & interfaces
│   ├── routes/                 # /api/auth, /api/events, /api/bookings routers
│   ├── services/               # Auth, Event, Booking, Otp, Email (Brevo/Fake), Token
│   └── utils/                  # Shared request parsing & domain validation helpers
├── tests/                      # Backend integration & unit test suites (20 files, 133 tests)
├── client/src/
│   ├── components/             # Navbar (with mobile menu), Hero, EventCard, OtpInput, guards
│   ├── context/                # AuthContext (token & user state)
│   ├── hooks/                  # useEvents, useBookings, useCooldown
│   ├── lib/                    # Axios client (VITE_API_URL), formatting, auth validation
│   ├── pages/                  # Landing, Auth, VerifyEmail, Forgot/ResetPassword, Events, Book, Bookings, Admin
│   └── tests/                  # Frontend React Testing Library suites (19 files, 85 tests)
├── docs/screenshots/           # Screenshot checklist & storage folder
├── prompts/                    # Exported AI chat transcript placeholders & redaction policy
└── reports/                    # Saved Vitest test and V8 coverage outputs
```

---

## Getting Started

Run the backend and frontend in **two separate terminals**. All commands below work identically in Windows PowerShell and macOS/Linux terminals.

### Prerequisites
- Node.js `20+` and `npm`
- A running MongoDB instance (local MongoDB or MongoDB Atlas URI)

### 1. Backend Setup (Terminal 1)

Install dependencies:

```bash
npm install
```

Copy `.env.example` to `.env` and fill in your values:

```bash
cp .env.example .env
```

#### Backend Environment Variables (`.env.example`)

| Variable | Purpose | Example Value |
| --- | --- | --- |
| `MONGO_URI` | MongoDB connection string (required by server and seed script) | `mongodb://127.0.0.1:27017/incubuyte_demo` |
| `PORT` | Port Express listens on (defaults to `4000`) | `4000` |
| `JWT_SECRET` | Secret used to sign and verify 1-hour JWT tokens | `replace-with-random-dev-secret` |
| `CLIENT_ORIGIN` | Comma-separated allowed CORS origins (defaults to allow all if unset) | `http://localhost:5173` |
| `OTP_ENABLED` | Set to `false` to skip email OTP on registration and login | `true` |
| `OTP_RESEND_COOLDOWN_SECONDS` | Minimum wait in seconds before resending an OTP (defaults to `60`) | `60` |
| `BREVO_API_KEY` | Brevo v3 SMTP API key (required when `OTP_ENABLED=true` and sending emails) | `your-brevo-api-key-here` |
| `BREVO_SENDER_EMAIL` | Verified sender email address in your Brevo account | `noreply@example.com` |
| `BREVO_SENDER_NAME` | Sender display name on outgoing OTP emails | `IncubyteTickets` |

Seed sample upcoming events (10 events) and two pre-verified demo accounts:

```bash
npm run seed
```

Demo accounts created by `src/seed.ts`:
- **Admin:** `admin@incubyte.dev` / `admin123`
- **User:** `user@incubyte.dev` / `user123`

Start backend development or production server:

```bash
# Development (watch mode on port 4000)
npm run dev

# Production build & start
npm run build
npm start
```

Run backend tests, typecheck, and coverage:

```bash
npm test
npm run typecheck
npx vitest run --coverage --coverage.reporter=text --coverage.include="src/**/*.ts"
```

### 2. Frontend Setup (Terminal 2)

Install client dependencies:

```bash
cd client
npm install
```

#### Frontend Environment Variables (`client/.env.example`)

| Variable | Purpose | Example Value |
| --- | --- | --- |
| `VITE_PORT` | Documents local dev server port (`vite.config.ts` runs on `5173`) | `5173` |
| `VITE_API_URL` | Axios `baseURL` for deployed separate-origin APIs (leave unset locally to use Vite `/api` proxy) | `https://your-backend.onrender.com` |

Start frontend dev or production preview:

```bash
# Development (from client/, runs on http://localhost:5173)
npm run dev

# Production build & preview (from client/)
npm run build
npm run preview
```

Run frontend tests, typecheck, and coverage (from the repository root or `client/`):

```bash
npm --prefix client test
npm --prefix client run typecheck

# Coverage (from client/)
npx vitest run --coverage --coverage.reporter=text --coverage.include="src/**/*.ts" --coverage.include="src/**/*.tsx" --coverage.exclude="src/tests/**"
```

---

## API Reference

Protected endpoints require `Authorization: Bearer <token>`. Error responses return JSON `{ "error": "<message>" }`.

| Method | Path | Auth | Role |
| --- | --- | --- | --- |
| `POST` | `/api/auth/register` | Public | None |
| `POST` | `/api/auth/verify-email` | Public | None |
| `POST` | `/api/auth/resend-otp` | Public | None |
| `POST` | `/api/auth/login` | Public | None |
| `POST` | `/api/auth/login/verify` | Public | None |
| `POST` | `/api/auth/forgot-password` | Public | None |
| `POST` | `/api/auth/reset-password` | Public | None |
| `GET` | `/api/events` | Public | None |
| `GET` | `/api/events/search` | Public | None |
| `POST` | `/api/events` | Bearer JWT | `admin` |
| `PUT` / `PATCH` | `/api/events/:id` | Bearer JWT | `admin` |
| `POST` | `/api/events/:id/add-seats` (alias `PATCH /api/events/:id/seats`) | Bearer JWT | `admin` |
| `DELETE` | `/api/events/:id` | Bearer JWT | `admin` |
| `GET` | `/api/bookings/me` | Bearer JWT | Authenticated (`user` / `admin`) |
| `POST` | `/api/events/:id/book` (alias `POST /api/bookings`) | Bearer JWT | Authenticated (`user` / `admin`) |
| `POST` | `/api/bookings/:id/cancel` | Bearer JWT | Booking owner |

---

## Business Rules Implemented

- **Unique Event Code:** Event codes are trimmed, uppercased, and enforced unique across create and update (`409 Conflict` if duplicated).
- **Ticket Quantity Validation:** Ticket counts on booking (and added seats on `POST /api/events/:id/add-seats` / `PATCH /api/events/:id/seats`) must be positive integers (`>= 1`).
- **No Booking of Past Events:** `POST /api/events/:id/book` / `POST /api/bookings` and atomic `reserveSeats` enforce `startTime > now`; past events are rejected.
- **No Overbooking Under Concurrency:** `reserveSeats` uses an atomic `findOneAndUpdate` filter (`availableSeats: { $gte: tickets }`, `startTime: { $gt: now }`) before creating the booking record.
- **Price Captured at Booking Time:** `booking.totalPrice` stores `event.price * tickets` at booking creation time so later event price edits do not mutate historical bookings.
- **Owner-Only Cancellation Before Start:** Only the user who created the booking (`booking.userId === caller.userId`, not even other admins) can cancel it, and only while `event.startTime > now`.
- **Seats Returned & No Double Cancel:** `markCancelledIfConfirmed` transitions status atomically from `'confirmed'` to `'cancelled'`; cancelling twice returns `409 Conflict`, and seats are incremented back once on success.
- **OTP Security Rules (when enabled):** 6-digit codes generated with `crypto.randomInt`, stored as salted SHA-256 hashes, scoped per purpose (`verify_email`, `login`, `reset_password`), expire in 10 minutes, single-use, invalidated after 5 failed verification attempts, subject to configurable resend cooldown, and anti-enumeration `200` responses on `forgot-password`.

---

## Testing & TDD

Development followed the **Red -> Green -> Refactor** cycle across commits (`test:` -> `feat:` / `fix:` -> `refactor:`). See [TEST_REPORT.md](./TEST_REPORT.md) for full backend (`20` files, `133` tests) and frontend (`19` files, `85` tests) counts, coverage tables, and feature-to-test mappings.

**Honest Notes on Commit Granularity:**
- Commit `2586790` (`feat: implement OTP core service, Mongoose store, and Brevo email provider`) combined `OtpService`, `OtpModel` / `MongooseOtpRepository`, `BrevoEmailService`, and `FakeEmailService` into a single `feat:` commit rather than splitting storage and email transport separately.
- Several earlier TDD cycles (`fe8c058` / `47bf16e`, `2b93ae2` / `c6ec6b8`, `7846922` / `89d72af`, `d060155` / `4e3a8a3`, `ead950b` / `d34f7f1`) paired two closely related behaviors per Red/Green/Refactor pass.
- Initial React client pages (`b025bfb`, `f8ce19e`, `57c890d`, `0435c39`) were scaffolded before React Testing Library suites were added in subsequent commits (`8547239`, `c2c49e1`), after which new UI features followed strict TDD.

---

## Screenshots

Screenshots are stored in `docs/screenshots/`. See [docs/screenshots/README.md](./docs/screenshots/README.md) for the exact files to add.

### Login / Sign up
Unified tabbed authentication card with Log in / Sign up tabs and Forgot password? link.

![Unified Login and Sign up card](./docs/screenshots/auth-login-signup.png)

### Events Dashboard
Upcoming events grid showing category badges, ticket pricing, remaining seats, and Book actions.

![Upcoming Events dashboard showing event cards and search bar](./docs/screenshots/events-dashboard.png)

### Event Search & Filters
Filtered events view (`Concert` category with minimum price `$30`) displaying matching results.

![Filtered event search results by category and minimum price](./docs/screenshots/events-search.png)

### Booking Checkout & Demo Payment
Dedicated ticket checkout page showing event date, ticket selector, live total calculation, and simulated demo payment options.

![Event booking checkout page with ticket quantity and demo payment options](./docs/screenshots/book-event.png)

### My Bookings
User booking history showing confirmed and cancelled reservations with one-click ticket cancellation.

![My Bookings page showing confirmed booking with cancel option and past cancellations](./docs/screenshots/my-bookings.png)

### Admin Dashboard
Event management table (`+ Add event`, `Add seats`, `Edit`, `Delete`) with the event editor modal open.

![Admin Dashboard showing event management table and Edit event modal](./docs/screenshots/admin-dashboard.png)

### Mobile Navigation (`< md`)
Responsive mobile view showing the navbar hamburger menu button without horizontal overflow.

![Mobile responsive viewport showing the IncubyteTickets navbar hamburger button](./docs/screenshots/mobile-hamburger-menu.png)

---

## Deployment

### Database (MongoDB Atlas)
- Provision a MongoDB Atlas cluster and database user, allow network access for Render, and copy the connection string into `MONGO_URI`.

### Backend (Render Web Service)
- **Root Directory:** repository root
- **Build Command:** `npm install && npm run build`
- **Start Command:** `npm start` (runs `node dist/src/server.js`)
- **Environment Variables to set on Render (names only):**
  - `MONGO_URI`
  - `JWT_SECRET`
  - `CLIENT_ORIGIN` (set to the deployed Vercel URL)
  - `OTP_ENABLED`
  - `OTP_RESEND_COOLDOWN_SECONDS`
  - `BREVO_API_KEY` (if `OTP_ENABLED=true`)
  - `BREVO_SENDER_EMAIL` (if `OTP_ENABLED=true`)
  - `BREVO_SENDER_NAME`

### Frontend (Vercel)
- **Root Directory:** `client`
- **Build Command:** `npm run build`
- **Output Directory:** `dist`
- **Environment Variables to set on Vercel (names only):**
  - `VITE_API_URL` (set to the Render backend base URL)

---

## My AI Usage

AI tools were used throughout this project, and AI-assisted git commits include a `Co-authored-by:` trailer. Unedited conversation transcripts (with secrets, personal info, and local paths redacted) are archived in [`prompts/`](./prompts/README.md).

- **Claude:** Used for high-level planning, writing structured implementation prompts, debugging assistance, and deployment configuration guidance.
- **Antigravity:** Used for backend API development (`src/`), Mongoose repositories and services, OTP and forgot-password implementation, database seed fixes, bug fixes, mobile responsive layout fixes, the hamburger menu in `client/src/components/Navbar.tsx`, and test suites (`tests/`, `client/src/tests/`).
- **Devin:** Used for frontend React, Vite, and Tailwind CSS implementation (`client/src/`), hero UI styling fixes, and initial UI flows.

### My reflection

**What AI did well.** AI built the whole backend and frontend in about two days. It also told me the steps for deployment, and I deployed the app myself (Render, Vercel, MongoDB Atlas). The UI is simple; I expected something better, but it works well enough.

**Where AI struggled.** When I asked the AI to push commits automatically while doing TDD, it sometimes made test-test or feat-feat commits and could not follow the test, feat, refactor order consistently, even when my prompt was good. I had to guide it manually, one phase at a time.

**What I had to do myself.** The AI could not run TDD on its own. I typed "red", "green" and "refactor" one by one, and pushed step by step.

**How I verified the output.** I reviewed the code manually and checked the app in the browser (UI and flows) before accepting changes.

**What I learned.** I learned how TDD works in practice (red, green, refactor), and that commits must be made and pushed one step at a time.

**What I will do differently.** Next time I will use AI step by step with short, simple prompts. A long, big prompt made the AI produce wrong results; small prompts worked better.

_I wrote these notes in my own words (in Hinglish) and had them translated into English with Claude's help._

---

## Known Limitations

- **Simulated Payment Only:** Ticket booking uses a UI-only Demo Payment selector; no real payment processor or webhook reconciliation exists.
- **JWT Storage & Expiry:** The client stores the 1-hour JWT in `localStorage` (`incubyte.token`) rather than `HttpOnly` cookies, and there is no refresh-token flow.
- **Fallback Dev JWT Secret:** `JwtTokenService` falls back to an internal default string when `JWT_SECRET` is unset; setting a strong `JWT_SECRET` in production is required.
- **No Global Rate Limiter:** Resend cooldowns protect OTP requests per email/purpose, while general auth/search endpoints do not enforce IP-based rate limiting.
- **SPA Routing & Catch-All:** Unknown frontend routes redirect to `/` instead of displaying a dedicated 404 screen; client-side refreshes on Vercel subpaths require standard SPA rewrite rules.
- **Test Isolation vs. Live Integration:** Backend tests use `mongodb-memory-server` and `FakeEmailService`, while frontend Vitest suites mock `client/src/lib/api.ts`; there is no automated full-stack browser E2E suite running frontend + backend + real MongoDB together.
