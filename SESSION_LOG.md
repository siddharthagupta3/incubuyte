# Incubyte — Development Session Log

**Project:** Event Ticket Booking System (Incubyte TDD kata)
**Date:** 2026-12-11 → 2026-12-13
**Repo:** https://github.com/siddharthagupta3/incubuyte

---

## 1. Initial State

- Backend already existed: Express 5 + Mongoose + JWT/bcrypt, strict TDD
  (13 test files, 89 tests, all passing via `mongodb-memory-server`).
- Missing: server entrypoint, run scripts, CORS, env example, seed data.
- No frontend existed.

## 2. Backend Support (commits `702f4aa`, `bf3b912`)

| Change | Detail |
|---|---|
| `src/server.ts` | New bootstrap: `dotenv/config` → `mongoose.connect(MONGO_URI)` → `createApp().listen(PORT)` (default 4000), graceful SIGINT/SIGTERM shutdown. Kept separate so `createApp()` stays pure for tests. |
| CORS | `cors` middleware added inside `createApp()`; origin from `CLIENT_ORIGIN` (comma-separated), allow-all when unset. |
| Scripts | `dev` (tsx watch), `start` (node dist), `build` (tsc -p tsconfig.build.json), `seed` (tsx src/seed.ts). New deps: `cors`, `dotenv`, `tsx`, `@types/cors`. |
| `src/seed.ts` | Idempotent upserts (`findOneAndUpdate` + upsert): admin `admin@incubyte.dev`/`admin123`, user `user@incubyte.dev`/`user123`, 10 upcoming events across concert/conference/sports/theatre. Safe to re-run. |
| `tsconfig.build.json` | Build config excluding tests; emits `dist/src/*.js`. |
| `.env.example` | `MONGO_URI`, `PORT`, `JWT_SECRET`, `CLIENT_ORIGIN` (names only). |
| `tests/seed.test.ts` | 3 new tests: credentials/roles, 10 upcoming events with `availableSeats === totalSeats`, idempotency. |

**Verification:** `npm run typecheck` clean · `npm test` → 89/89 pass (13 files) · `npm run build` OK · `npx tsx src/server.ts` verified graceful failure without `MONGO_URI`.

## 3. Frontend `/client` (commits `ee2ba46` → `8547239`)

Stack: Vite 6 + React 18 + TypeScript + Tailwind CSS 4 (`@tailwindcss/vite`) + React Router 6 + Vitest + React Testing Library.

| Commit | Content |
|---|---|
| `ee2ba46` chore | Scaffold: vite/ts configs, `index.html`, `/api` dev proxy → `localhost:4000`, `.env.example`. |
| `b025bfb` feat | `lib/api.ts` typed fetch client (unwraps `{error}` → `ApiError`, Bearer token from localStorage); `AuthContext` (login/register/logout, `isAdmin`); Login/Register pages surfacing backend errors; `Navbar`. |
| `f8ce19e` feat | `useEvents` hook (no filters → `GET /api/events`; any filter → `GET /api/events/search`); filter bar (name, venue, category, date range, price range); `EventCard` with qty stepper + Book, disabled/hidden for guests/sold-out/started. |
| `57c890d` feat | `useMyBookings` joins bookings (only `eventId` returned) with upcoming events to resolve titles and cancel-eligibility; `MyBookingsPage` + `ProtectedRoute`. |
| `0435c39` feat | `AdminRoute` + `AdminPage`: all events via unfiltered search, create/edit modal (`EventFormModal`), add-seats (`PATCH /:id/seats`), delete with confirm. |
| `8547239` test | 14 RTL tests: EventCard states, route guards, cancel-button visibility. |
| `c2c49e1` test | +6 tests: LoginPage (required fields, success stores JWT + navigates, error alert), cancel flow (API call + refresh + error), Book disabled while submitting. **Total: 20 tests.** |

## 4. Premium Redesign + Auth Gate (commits `56924b7`, `c62c2c3`) — strict TDD

**RED** (`56924b7`): wrote `LandingPage.test.tsx` + `authGate.test.tsx` first →
2 test failures confirmed (landing page missing; `/events`, `/dashboard` didn't
guard guests).

**GREEN** (`c62c2c3`):

- `/` → public `LandingPage`: gradient hero, featured events (first 6 upcoming),
  CTAs, bottom CTA section.
- `/events` + `/dashboard` → event browsing/booking now behind `ProtectedRoute`;
  guests redirected to `/login`. Book on landing cards → "Log in to book" link.
- Visual refresh: Space Grotesk display font + Inter, indigo→fuchsia gradient
  accents, glassmorphism cards, gradient buttons, blurred navbar + avatar chip.

**Result:** 27/27 frontend tests pass; `vite build` clean (~62 kB gzip).

## 5. How to Run

```bash
# Backend
cp .env.example .env        # set MONGO_URI (e.g. mongodb://localhost:27017/incubuyte)
npm run dev                 # API on :4000
npm run seed                # once — demo admin/user/events

# Frontend
cd client && npm run dev    # UI on :5173 (proxies /api -> :4000)
```

Demo logins: `admin@incubyte.dev` / `admin123` (admin), `user@incubyte.dev` / `user123` (user).

## 6. Key Design Decisions

- **Bookings carry only `eventId`** → frontend joins with `GET /api/events`
  (upcoming only) to show titles and decide if Cancel is allowed.
- **Cancel button visibility** mirrors backend rules client-side: only
  `confirmed` bookings on still-upcoming events show it.
- **Search vs list**: empty filters → upcoming-only list; any filter → search
  endpoint (which can include past events unless `startDate` is passed).
- **Admin event list** uses unfiltered `GET /api/events/search` to include past events.
- No `GET /api/events/:id` exists — detail views reuse list/search data.

## 7. Known Limitations / Future Work

- No event detail page (backend lacks `GET /api/events/:id`).
- No pagination anywhere.
- Deleting an event does not cancel its bookings (backend behaviour).
- Malformed JSON → generic 500 (no dedicated handler).
- `npm audit` reports dev-dependency vulnerabilities (vitest/jsdom chain) — not addressed.
- README intentionally not written (to be added separately).
