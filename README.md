# IncubyteTickets — Event Ticket Booking System

A full-stack Event Ticket Booking application built with strict **Test-Driven Development (Red-Green-Refactor)** using **Node.js + TypeScript + Express + MongoDB (Mongoose)** on the backend and **React + TypeScript + Vite + Tailwind CSS** on the frontend.

---

## Features

- **Authentication & Authorization**
  - User registration (`POST /api/auth/register`) with email normalization, duplicate check, and `bcryptjs` password hashing
  - JWT login (`POST /api/auth/login`) returning signed Bearer tokens (`1h` expiry)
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
│   ├── models/                 # Mongoose schemas (User, Event, Booking)
│   ├── repositories/           # Repository interfaces & Mongoose implementations
│   ├── routes/                 # Express routers (/api/auth, /api/events, /api/bookings)
│   ├── services/               # Business logic & JWT token service
│   └── utils/                  # Shared validation & HTTP request helpers
├── tests/                      # Backend integration tests (Vitest + Supertest + mongodb-memory-server)
├── client/                     # Frontend React + Vite + Tailwind app
│   ├── public/                 # Static assets (e.g. hero-bg.jpg)
│   └── src/
│       ├── components/         # Navbar, Hero, EventCard, EventFormModal, route guards
│       ├── context/            # AuthContext (JWT & user persistence)
│       ├── hooks/              # useEvents, useBookings
│       ├── lib/                # API client & formatters
│       ├── pages/              # LandingPage, LoginPage, RegisterPage, EventsPage, MyBookingsPage, AdminPage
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

Frontend dev server proxies `/api` to `http://localhost:4000` via `client/vite.config.ts`. See `client/.env.example` if deploying the frontend on a separate origin (`VITE_API_BASE_URL`).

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
| `POST` | `/api/auth/register` | Public | Register a new user (`role` is always `'user'`) |
| `POST` | `/api/auth/login` | Public | Authenticate and receive `{ token, user }` |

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
