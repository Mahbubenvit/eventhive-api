# 🎉 EventHive API

A modular backend for community events and ticket booking: organizers publish events with a fixed seat count, attendees book and cancel tickets, and seat inventory stays correct even when many people book at once.

| | |
|---|---|
| **Live API** | https://eventhive-api-xk17.onrender.com|
| **Interview video** | https://drive.google.com/file/d/1i7xR8vD_V_IBOBgRHdYZfFfTlI7ar6fA/view?usp=sharing |
| **Base path** | `/api/v1` |

## Tech stack

Node.js 24 · TypeScript (strict) · Express 5 · PostgreSQL via native `pg` Pool (raw parameterized SQL, no ORM) · bcrypt · jsonwebtoken · Zod · tsup (build) · tsx (dev)

## Architecture

Feature-based modules, each layered **route → controller → service → repository**:

```
src/
├── app.ts                  # Express app: middleware, routes, 404 + error handler
├── server.ts               # Bootstrap: DB check, schema init, listen, graceful shutdown
├── config/
│   ├── env.ts              # Loads & validates environment variables
│   └── db.ts               # pg Pool + withTransaction() helper
├── db/
│   ├── schema.ts           # Tables, CHECK/UNIQUE/FK constraints, indexes, updated_at triggers
│   └── init.ts             # Idempotent schema runner (also `npm run db:init`)
├── middleware/
│   ├── auth.middleware.ts  # authenticate (JWT → req.user), authorize(...roles)
│   ├── validate.middleware.ts
│   └── error.middleware.ts # Centralized AppError / pg error → JSON
├── types/                  # AuthUser, roles, Express Request augmentation (req.user)
├── utils/                  # AppError, sendResponse, shared Zod schemas
└── modules/
    ├── auth/               # signup, login
    ├── event/              # CRUD + search + seat recalculation
    └── booking/            # book, list mine, cancel
```

| Layer | Responsibility |
|---|---|
| Route | Path + middleware chain (auth → role → validation) |
| Controller | Read validated request, call service, send response. No business logic. |
| Service | Business rules, permission checks, transactions |
| Repository | Parameterized SQL only |

### Key design decisions

- **Seat safety under concurrency** – booking, cancelling, updating and deleting an event all run in a transaction that locks the event row (`SELECT … FOR UPDATE`), so two requests can never both take the last seat. Locks are always taken in the same order (event → booking) to avoid deadlocks.
- **Defense in depth** – business rules are also enforced by the database (`CHECK (available_seats BETWEEN 0 AND total_seats)`, `CHECK (price >= 0)`, status/role enums, unique email, FKs with `ON DELETE CASCADE`).
- **Money is exact** – `price`/`total_price` are `NUMERIC(…,2)`; `total_price` is computed in SQL, so it never suffers float rounding. pg returns NUMERIC as a string (`"1500.00"`), which is what the API returns.
- **SQL injection** – every value is a `$n` parameter. The dynamic `PATCH` builds column names from a hard-coded whitelist, never from the request. `LIKE` wildcards in `search` are escaped.
- **Error ordering** – for `:id` routes: 400 (invalid id) → 404 (missing) → 403 (not owner).
- **Login** – same message and similar timing for unknown email and wrong password, so emails can't be enumerated.

## Getting started

```bash
git clone https://github.com/Mahbubenvit/eventhive-api.git
cd eventhive-api
npm install
cp .env.example .env      # then fill in the values
npm run dev               # http://localhost:5000
```

The schema is created automatically on startup (idempotent). You can also run it on its own with `npm run db:init`.

### Environment variables (`.env.example`)

```env
PORT=5000
DATABASE_URL=postgresql://USER:PASSWORD@HOST:5432/eventhive?sslmode=require
JWT_SECRET=replace_with_a_long_random_secret
JWT_EXPIRES_IN=7d
```

### Scripts

| Script | What it does |
|---|---|
| `npm run dev` | Watch mode with tsx |
| `npm run build` | Bundle to `dist/` with tsup |
| `npm start` | Run the production build |
| `npm run typecheck` | `tsc --noEmit` under strict mode |
| `npm run db:init` | Create/upgrade the schema |
| `node scripts/smoke-test.mjs` | End-to-end test of every endpoint (`BASE_URL=http://localhost:5000`) |

### Deploying (Render + Neon)

1. Create a Neon (or Supabase/Aiven) Postgres database and copy its connection string.
2. On Render, create a **Web Service** from the GitHub repo.
   - Build command: `npm install && npm run build`
   - Start command: `npm start`
   - Environment: `DATABASE_URL`, `JWT_SECRET`, `JWT_EXPIRES_IN` (Render sets `PORT` itself).
3. Run the smoke test against the live URL: `BASE_URL=https://<your-app>.onrender.com node scripts/smoke-test.mjs`

## Authentication

Send the token in the `Authorization` header as either `Bearer <token>` or just `<token>`.
JWT payload: `{ "id": <user id>, "role": "attendee" | "organizer" }`.

| Status | When |
|---|---|
| 401 | Missing, malformed, expired or invalid token |
| 403 | Valid token, but wrong role or not the resource owner |

## API reference

All responses use one of two shapes:

```json
{ "success": true,  "message": "…", "data": {} }
{ "success": false, "message": "Validation Error", "errors": [{ "field": "tickets_booked", "message": "Must be at least 1" }] }
```

| # | Method | Endpoint | Access | Success |
|---|---|---|---|---|
| 1 | POST | `/api/v1/auth/signup` | Public | 201 |
| 2 | POST | `/api/v1/auth/login` | Public | 200 |
| 3 | POST | `/api/v1/events` | Organizer | 201 |
| 4 | GET | `/api/v1/events?search=` | Public | 200 |
| 5 | GET | `/api/v1/events/:id` | Public | 200 |
| 6 | PATCH | `/api/v1/events/:id` | Owner organizer | 200 |
| 7 | DELETE | `/api/v1/events/:id` | Owner organizer | 200 |
| 8 | POST | `/api/v1/bookings` | Attendee / Organizer | 201 |
| 9 | GET | `/api/v1/bookings` | Authenticated | 200 |
| 10 | PATCH | `/api/v1/bookings/:id/cancel` | Booking owner | 200 |

### 1. POST `/api/v1/auth/signup`

```json
{ "name": "Sarah Connor", "email": "sarah@eventhive.com", "password": "securePassword123", "role": "organizer" }
```
`role` is optional (default `attendee`). Password: 6–72 characters.
**201** → `{ id, name, email, role, created_at, updated_at }` · **400** validation · **409** email already registered

### 2. POST `/api/v1/auth/login`

```json
{ "email": "sarah@eventhive.com", "password": "securePassword123" }
```
**200** → `{ token, user: { id, name, email, role } }` · **400** validation · **401** invalid email or password

### 3. POST `/api/v1/events` 🔒 organizer

```json
{
  "title": "TypeScript Advanced Architecture",
  "description": "Deep dive into enterprise TS patterns and modular design.",
  "category": "tech",
  "date": "2026-12-10T10:00:00.000Z",
  "location": "Dhaka Tech Hub",
  "total_seats": 50,
  "price": 1500.00
}
```
`organizer_id` comes from the token; `available_seats` starts at `total_seats`.
**201** → event object · **400** · **401** · **403** not an organizer

Event object:
```json
{
  "id": 1, "title": "…", "description": "…", "category": "tech",
  "date": "2026-12-10T10:00:00.000Z", "location": "Dhaka Tech Hub",
  "total_seats": 50, "available_seats": 50, "price": "1500.00", "organizer_id": 1,
  "created_at": "…", "updated_at": "…"
}
```

### 4. GET `/api/v1/events`

Optional `?search=` does a case-insensitive partial match on title or description. Newest first.
**200** → array of event objects (`[]` when nothing matches)

### 5. GET `/api/v1/events/:id`

**200** → event object plus `"organizer": { "id", "name", "email" }` · **400** invalid id · **404**

### 6. PATCH `/api/v1/events/:id` 🔒 owner

Any of `title, description, category, date, location, total_seats, price` (at least one).
If `total_seats` changes: `available_seats = total_seats − confirmed tickets sold`; rejected with 400 if that would be negative. A new `price` applies only to future bookings.
**200** → updated event · **400** · **401** · **403** not the owner · **404**

### 7. DELETE `/api/v1/events/:id` 🔒 owner

Blocked with **400** if the event has confirmed bookings. Cancelled bookings are deleted with the event.
**200** → `data: null` · **400** · **401** · **403** · **404**

### 8. POST `/api/v1/bookings` 🔒

```json
{ "event_id": 1, "tickets_booked": 2 }
```
Checks in order: event exists (404) → not your own event (403) → event not passed (400) → enough seats (400). `total_price = price × tickets_booked`.
**201** → `{ id, event_id, attendee_id, tickets_booked, total_price, status, created_at, updated_at }`

### 9. GET `/api/v1/bookings` 🔒

The caller's bookings, newest first:
```json
[{ "id": 1, "event": { "id": 1, "title": "…", "date": "…", "location": "…" },
   "tickets_booked": 2, "total_price": "3000.00", "status": "confirmed", "created_at": "…" }]
```

### 10. PATCH `/api/v1/bookings/:id/cancel` 🔒 owner

Checks: exists (404) → yours (403) → not already cancelled (409) → event not started (400). Seats are returned to the event.
**200** → booking with `"status": "cancelled"` · **400** · **401** · **403** · **404** · **409**
