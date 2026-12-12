# StagePass — Event Ticket Booking System

A full-stack Event Ticket Booking System built using strict **Test-Driven Development (`Red → Green → Refactor`)**, clean layered architecture, and PostgreSQL row-level concurrency protection (`SELECT ... FOR UPDATE` + atomic conditional updates + database `CHECK` constraints).

**Repository:** https://github.com/shivam74/TDD-Event-Booking-  
**Live Deployment:** *Pending deployment (not yet hosted publicly; ready for container or managed Node/Static deployment).*

---

## Screenshots

| Discovery Homepage | Event Details |
| :---: | :---: |
| ![Event Discovery](./docs/screenshots/01-event-discovery.png) | ![Event Details](./docs/screenshots/04-event-details.png) |

| Login | Registration |
| :---: | :---: |
| ![Login](./docs/screenshots/02-login.png) | ![Registration](./docs/screenshots/03-registration.png) |

| Booking Confirmation | My Bookings (Active & Cancelled) |
| :---: | :---: |
| ![Booking Confirmation](./docs/screenshots/05-booking-confirmation.png) | ![My Bookings](./docs/screenshots/06-my-bookings.png) |

| Admin Dashboard | Create Event |
| :---: | :---: |
| ![Admin Dashboard](./docs/screenshots/07-admin-dashboard.png) | ![Create Event](./docs/screenshots/08-create-event.png) |

---

## Architecture

```mermaid
flowchart LR
    Browser["React 19 + Vite + Tailwind CSS\n(TanStack Query + RHF + Zod)"]
    Nginx["Nginx / Vite Dev Proxy (/api)"]
    Express["Express 5 REST API\n(Helmet, CORS, Zod Validation, JWT/RBAC)"]
    Services["Domain Services\n(AuthService, EventsService, BookingsService)"]
    Postgres["PostgreSQL 18 + Prisma ORM\n(FOR UPDATE Locks, CHECK & UNIQUE Constraints)"]

    Browser -->|HTTP JSON| Nginx
    Nginx -->|"/api/*"| Express
    Express --> Services
    Services -->|"ACID Transactions ($transaction)"| Postgres
```

### Project Structure

```text
.
├── backend/
│   ├── prisma/                  # Prisma schema, SQL migrations (with CHECK constraints), admin seed
│   ├── src/
│   │   ├── config/              # Zod-validated environment configuration
│   │   ├── db/                  # PrismaClient factory
│   │   ├── errors/              # Typed AppError hierarchy
│   │   ├── middleware/          # JWT auth, RBAC guard, Zod validation, error mapper
│   │   └── modules/             # auth, events, bookings, health (schemas, service, controller, routes)
│   └── tests/
│       ├── unit/                # Pure validation, JWT/bcrypt, middleware, and error-handler tests
│       └── integration/         # Real PostgreSQL integration, concurrency, constraints, and E2E tests
├── frontend/
│   └── src/
│       ├── api/                 # Typed fetch client + domain endpoints
│       ├── components/          # Reusable UI, Navbar, ProtectedRoute, EventCard, EventForm, EventImage
│       ├── context/             # AuthContext & ToastContext
│       └── pages/               # Discovery, Details, Login, Register, My Bookings, Admin, Create/Edit Event
├── docs/
│   ├── engineering-design.md    # Architecture, RBAC matrix, ER & sequence diagrams, trade-offs
│   ├── test-report.md           # Full verification report (94/94 tests passing)
│   ├── ci-cd-proposal.md        # Proposed GitHub Actions CI/CD workflow
│   └── screenshots/             # Live captured application screenshots
├── prompts/                     # AI conversation export guidance
└── docker-compose.yml           # Multi-service PostgreSQL + Backend + Frontend orchestration
```

---

## Technology Stack

- **Backend:** Node.js `v22`, TypeScript, Express `v5`, Zod, Prisma ORM `v6`, `bcrypt`, `jsonwebtoken`, `helmet`, `cors`
- **Frontend:** React `v19`, TypeScript, Vite `v6`, Tailwind CSS `v4`, React Router `v7`, TanStack Query `v5`, React Hook Form `v7`, Zod `v4`
- **Database:** PostgreSQL `18` (with database-level `UNIQUE`, `FOREIGN KEY ... ON DELETE RESTRICT`, and `CHECK` constraints)
- **Testing & Quality:** Vitest, Supertest, React Testing Library, ESLint, Prettier
- **Containerization:** Docker Compose (`postgres:17-alpine`, Node `22-alpine`, Nginx `1.27-alpine`)

---

## Features

- **Authentication & Security:** User registration (`USER` role forced; `role` tampering rejected), `bcrypt` password hashing, HS256 JWT issuance & verification, expired/invalid token differentiation, and timing-safe login fallback.
- **Event Discovery & Search:** Paginated and sortable upcoming events; multi-criteria search by name, venue, category, local-timezone date range, and min/max price; loading, empty, and error states.
- **Admin Event Management:** Role-protected event creation, editing, soft-cancellation (`CANCELLED`), deletion protection when bookings exist, and concurrency-safe `Add Seats`.
- **Concurrency-Safe Ticket Booking & Cancellation:**
  - `SELECT ... FOR UPDATE` + conditional `UPDATE ... WHERE available_seats >= quantity` prevents overselling under simultaneous bookings.
  - Historical `unitPriceCents` and `totalPriceCents` are snapshotted at booking time and preserved even if ticket prices later change.
  - Owner-only cancellation before event start restores seats atomically using deadlock-free `bookings → events` lock ordering.

---

## API Documentation

All errors follow a consistent envelope:

```json
{
  "error": {
    "code": "INSUFFICIENT_SEATS",
    "message": "Only 1 seat(s) available for this event",
    "details": [{ "field": "quantity", "message": "..." }]
  }
}
```

### Endpoints

| Method | Path | Auth / Role | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Public | Verifies PostgreSQL connectivity (`SELECT 1`) |
| `POST` | `/api/auth/register` | Public | Registers a `USER` account and returns `{ user, token }` |
| `POST` | `/api/auth/login` | Public | Authenticates credentials and returns `{ user, token }` |
| `GET` | `/api/auth/me` | Authenticated | Returns the authenticated caller's profile |
| `GET` | `/api/events` | Public | Lists upcoming `PUBLISHED` events (`page`, `limit`, `sortBy`, `sortOrder`, `upcomingOnly`) |
| `GET` | `/api/events/search` | Public | Filters events by `name`, `venue`, `category`, `startDate`, `endDate`, `minPriceCents`, `maxPriceCents` |
| `GET` | `/api/events/:id` | Public | Returns details for a single event |
| `POST` | `/api/events` | `ADMIN` | Creates an event (`availableSeats = totalSeats`) |
| `PUT` | `/api/events/:id` | `ADMIN` | Updates mutable metadata on an active upcoming event |
| `POST` | `/api/events/:id/add-seats` | `ADMIN` | Atomically increments `totalSeats` and `availableSeats` |
| `POST` | `/api/events/:id/cancel` | `ADMIN` | Soft-cancels an upcoming event (`status = CANCELLED`) |
| `DELETE` | `/api/events/:id` | `ADMIN` | Deletes an event only if zero bookings exist (`409` otherwise) |
| `POST` | `/api/events/:id/book` | Authenticated | Reserves `quantity` tickets atomically with price snapshot |
| `GET` | `/api/bookings/me` | Authenticated | Lists caller's bookings ordered newest-first |
| `POST` | `/api/bookings/:id/cancel` | Owner only | Cancels own booking before event start and restores seats |

See [Engineering Design Document](./docs/engineering-design.md) for JSON examples, ER diagram, and concurrency proofs.

---

## Database Setup & Environment Variables

### Environment Variables (`backend/.env` and `backend/.env.test`)

Templates are provided in [backend/.env.example](./backend/.env.example) and [backend/.env.test.example](./backend/.env.test.example):

| Variable | Required | Default | Purpose |
| :--- | :---: | :--- | :--- |
| `NODE_ENV` | No | `development` | `development`, `test`, or `production` |
| `PORT` | No | `4000` | Express server port |
| `DATABASE_URL` | **Yes** | — | PostgreSQL connection string (`postgresql://...`) |
| `JWT_SECRET` | **Yes** | — | Signing secret (minimum 32 characters) |
| `JWT_EXPIRES_IN` | No | `1h` | JWT expiration duration (`15m`, `1h`, `7d`, etc.) |
| `BCRYPT_SALT_ROUNDS` | No | `12` | Cost factor (`4` recommended in `.env.test`) |
| `CORS_ORIGIN` | No | `http://localhost:5173` | Allowed frontend origin(s), comma-separated |
| `MAX_TICKETS_PER_BOOKING` | No | `10` | Per-request booking cap |
| `SEED_ADMIN_NAME` / `EMAIL` / `PASSWORD` | Seed only | — | Used exclusively by `prisma/seed.ts` |

### Migrations & Admin Seed

```bash
cd backend
cp .env.example .env
cp .env.test.example .env.test   # Update with dedicated test DB URL
npm install
npx prisma generate
npx prisma migrate deploy         # Applies schema + PostgreSQL CHECK constraints
npm run prisma:seed               # Idempotently provisions the initial ADMIN user
```

---

## Running Locally & With Docker

### Backend (`http://localhost:4000`)

```bash
cd backend
npm install
npx prisma generate
npm run dev
```

### Frontend (`http://localhost:5173`)

```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```

`VITE_API_URL` in [frontend/.env.example](./frontend/.env.example) is optional: leave it empty locally to use the Vite `/api` proxy (or Nginx `/api` proxy in Docker), or set it in Vercel to your Render backend origin without `/api` (for example `https://tdd-event-booking.onrender.com`).

### Docker Compose

Provide `JWT_SECRET` (minimum 32 chars) in a root `.env` file or shell environment, then run:

```bash
JWT_SECRET="replace-with-a-secure-32-plus-character-secret" docker compose up --build
```

---

## Tests & Verification Results

### Commands

```bash
# Backend (uses backend/.env.test and a real PostgreSQL test database)
cd backend
npm run lint
npm run typecheck
npm run build
npm test

# Frontend
cd frontend
npm run lint
npm run typecheck
npm run build
npm test
```

### Verified Results (2026-12-12)

Full details are recorded in [docs/test-report.md](./docs/test-report.md):

- **Backend (`npm test` against PostgreSQL 18.7 `event_booking_test`):** **14/14 test files passed, 71/71 tests passed** (`34` unit tests across `8` files + `37` real-PostgreSQL integration, concurrency, constraint, and E2E tests across `6` files).
- **Backend Static Checks (`lint`, `typecheck`, `build`):** **All passed (`0` errors)**.
- **Frontend (`npm test`):** **9/9 test files passed, 23/23 component & utility tests passed**.
- **Frontend Static Checks (`lint`, `typecheck`, `build`):** **All passed (`0` errors)**.

---

## My AI Usage

This project was developed with AI assistance from **Antigravity (Gemini)** and **ChatGPT** as engineering collaborators under human supervision, review, and verification:

- **Architecture Planning:** Used ChatGPT and Antigravity to analyze domain requirements, compare locking strategies (`READ COMMITTED` + `SELECT ... FOR UPDATE` vs. `SERIALIZABLE`), design the PostgreSQL `CHECK` constraints, and review the REST API specification before writing code ([docs/engineering-design.md](./docs/engineering-design.md)).
- **Test Generation (TDD):** Antigravity drafted failing Vitest, Supertest, and React Testing Library test suites first (`Red → Green → Refactor`) covering schema validation, RBAC, concurrent last-seat booking races, rollback scenarios, and UI states.
- **Implementation Assistance:** Antigravity generated the initial Express/Prisma modules, React pages, Tailwind layouts, and Docker configuration based on the approved engineering design.
- **Debugging:** Together with Antigravity, real failures surfaced during live PostgreSQL 18 and React testing were diagnosed and resolved—including PostgreSQL `ON DELETE RESTRICT` SQLSTATE `23001` (`PrismaClientUnknownRequestError`) mapping, Zod blank query-string coercion (`Number("") === 0`), Zod v4 `valueAsNumber` typing in `EventForm`, Express 5 read-only `req.query` handling, and Windows `import.meta.url` path normalization in `prisma/seed.ts`.
- **Code Review:** Performed a structured QA audit across security, race conditions, timezone handling, accessibility, and CI/CD readiness, then fixed identified gaps one by one via TDD.
- **Human Verification & Modifications:** I supplied the project requirements, constraints, PostgreSQL database connection, GitHub repository, and phase approvals; reviewed outputs and diffs; ran/verified live application flows; and retained full responsibility for architectural sign-off and final assessment submission. AI-generated code is explicitly acknowledged and never claimed as manually written from scratch.
- **What I Learned:** Strict TDD combined with a real PostgreSQL test database catches real-world engine behavior (such as `23001` restrict errors, lock ordering, and clock authority) that mocked or in-memory databases hide, while disciplined QA reviews catch subtle edge cases (like empty-string query coercion and local vs. UTC date boundaries) before deployment.
