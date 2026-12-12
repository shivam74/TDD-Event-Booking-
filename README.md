# StagePass --- Event Ticket Booking System

A full-stack Event Ticket Booking System built using strict
**Test-Driven Development (`Red → Green → Refactor`)**, clean layered
architecture, and PostgreSQL row-level concurrency protection
(`SELECT ... FOR UPDATE` + atomic conditional updates + database `CHECK`
constraints).

**Repository:** https://github.com/shivam74/TDD-Event-Booking-\
**Live Frontend:** https://tdd-event-booking.vercel.app/\
**Live Backend API:** https://tdd-event-booking.onrender.com\
**Backend Health Check:**
https://tdd-event-booking.onrender.com/api/health\
**Deployment:** Frontend hosted on Vercel; Express API hosted on Render;
PostgreSQL hosted on Neon.

------------------------------------------------------------------------

## Screenshots

  -----------------------------------------------------------------------------------------------------------
                    Discovery Homepage                                       Event Details
  ------------------------------------------------------- ---------------------------------------------------
                          ![Event                                               ![Event
   Discovery](./docs/screenshots/01-event-discovery.png)   Details](./docs/screenshots/04-event-details.png)

  -----------------------------------------------------------------------------------------------------------

  -----------------------------------------------------------------------------------------------------
                     Login                                          Registration
  ------------------------------------------- ---------------------------------------------------------
   ![Login](./docs/screenshots/02-login.png)   ![Registration](./docs/screenshots/03-registration.png)

  -----------------------------------------------------------------------------------------------------

  ------------------------------------------------------------------------------------------------------------------
                       Booking Confirmation                                My Bookings (Active & Cancelled)
  --------------------------------------------------------------- --------------------------------------------------
                             ![Booking                                                   ![My
   Confirmation](./docs/screenshots/05-booking-confirmation.png)   Bookings](./docs/screenshots/06-my-bookings.png)

  ------------------------------------------------------------------------------------------------------------------

  --------------------------------------------------------------------------------------------------------
                      Admin Dashboard                                       Create Event
  ------------------------------------------------------- ------------------------------------------------
                          ![Admin                                             ![Create
   Dashboard](./docs/screenshots/07-admin-dashboard.png)   Event](./docs/screenshots/08-create-event.png)

  --------------------------------------------------------------------------------------------------------

------------------------------------------------------------------------

## Architecture

``` mermaid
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

``` text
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
│   ├── test-report.md           # Test execution report (see report for dated results)
│   ├── ci-cd-proposal.md        # Proposed GitHub Actions CI/CD workflow
│   └── screenshots/             # Live captured application screenshots
├── prompts/                     # Original Antigravity conversation exports and export notes
└── docker-compose.yml           # Multi-service PostgreSQL + Backend + Frontend orchestration
```

------------------------------------------------------------------------

## Technology Stack

-   **Backend:** Node.js `v22`, TypeScript, Express `v5`, Zod, Prisma
    ORM `v6`, `bcrypt`, `jsonwebtoken`, `helmet`, `cors`
-   **Frontend:** React `v19`, TypeScript, Vite `v6`, Tailwind CSS `v4`,
    React Router `v7`, TanStack Query `v5`, React Hook Form `v7`, Zod
    `v4`
-   **Database:** PostgreSQL `18` (with database-level `UNIQUE`,
    `FOREIGN KEY ... ON DELETE RESTRICT`, and `CHECK` constraints)
-   **Testing & Quality:** Vitest, Supertest, React Testing Library,
    ESLint, Prettier
-   **Containerization:** Docker Compose (`postgres:17-alpine`, Node
    `22-alpine`, Nginx `1.27-alpine`)

------------------------------------------------------------------------

## Features

-   **Authentication & Security:** User registration (`USER` role
    forced; `role` tampering rejected), `bcrypt` password hashing, HS256
    JWT issuance & verification, expired/invalid token differentiation,
    and timing-safe login fallback.
-   **Event Discovery & Search:** Paginated and sortable upcoming
    events; multi-criteria search by name, venue, category,
    local-timezone date range, and min/max price; loading, empty, and
    error states.
-   **Admin Event Management:** Role-protected event creation, editing,
    soft-cancellation (`CANCELLED`), deletion protection when bookings
    exist, and concurrency-safe `Add Seats`.
-   **Concurrency-Safe Ticket Booking & Cancellation:**
    -   `SELECT ... FOR UPDATE` + conditional
        `UPDATE ... WHERE available_seats >= quantity` prevents
        overselling under simultaneous bookings.
    -   Historical `unitPriceCents` and `totalPriceCents` are
        snapshotted at booking time and preserved even if ticket prices
        later change.
    -   Owner-only cancellation before event start restores seats
        atomically using deadlock-free `bookings → events` lock
        ordering.

------------------------------------------------------------------------

## API Documentation

All errors follow a consistent envelope:

``` json
{
  "error": {
    "code": "INSUFFICIENT_SEATS",
    "message": "Only 1 seat(s) available for this event",
    "details": [{ "field": "quantity", "message": "..." }]
  }
}
```

### Endpoints

  ---------------------------------------------------------------------------------------------------
  Method            Path                          Auth / Role       Description
  ----------------- ----------------------------- ----------------- ---------------------------------
  `GET`             `/api/health`                 Public            Verifies PostgreSQL connectivity
                                                                    (`SELECT 1`)

  `POST`            `/api/auth/register`          Public            Registers a `USER` account and
                                                                    returns `{ user, token }`

  `POST`            `/api/auth/login`             Public            Authenticates credentials and
                                                                    returns `{ user, token }`

  `GET`             `/api/auth/me`                Authenticated     Returns the authenticated
                                                                    caller's profile

  `GET`             `/api/events`                 Public            Lists upcoming `PUBLISHED` events
                                                                    (`page`, `limit`, `sortBy`,
                                                                    `sortOrder`, `upcomingOnly`)

  `GET`             `/api/events/search`          Public            Filters events by `name`,
                                                                    `venue`, `category`, `startDate`,
                                                                    `endDate`, `minPriceCents`,
                                                                    `maxPriceCents`

  `GET`             `/api/events/:id`             Public            Returns details for a single
                                                                    event

  `POST`            `/api/events`                 `ADMIN`           Creates an event
                                                                    (`availableSeats = totalSeats`)

  `PUT`             `/api/events/:id`             `ADMIN`           Updates mutable metadata on an
                                                                    active upcoming event

  `POST`            `/api/events/:id/add-seats`   `ADMIN`           Atomically increments
                                                                    `totalSeats` and `availableSeats`

  `POST`            `/api/events/:id/cancel`      `ADMIN`           Soft-cancels an upcoming event
                                                                    (`status = CANCELLED`)

  `DELETE`          `/api/events/:id`             `ADMIN`           Deletes an event only if zero
                                                                    bookings exist (`409` otherwise)

  `POST`            `/api/events/:id/book`        Authenticated     Reserves `quantity` tickets
                                                                    atomically with price snapshot

  `GET`             `/api/bookings/me`            Authenticated     Lists caller's bookings ordered
                                                                    newest-first

  `POST`            `/api/bookings/:id/cancel`    Owner only        Cancels own booking before event
                                                                    start and restores seats
  ---------------------------------------------------------------------------------------------------

See [Engineering Design Document](./docs/engineering-design.md) for JSON
examples, ER diagram, and concurrency proofs.

------------------------------------------------------------------------

## Database Setup & Environment Variables

### Environment Variables (`backend/.env` and `backend/.env.test`)

Templates are provided in [backend/.env.example](./backend/.env.example)
and [backend/.env.test.example](./backend/.env.test.example):

  -------------------------------------------------------------------------------------------------
  Variable                          Required       Default                   Purpose
  --------------------------- -------------------- ------------------------- ----------------------
  `NODE_ENV`                           No          `development`             `development`, `test`,
                                                                             or `production`

  `PORT`                               No          `4000`                    Express server port

  `DATABASE_URL`                    **Yes**        ---                       PostgreSQL connection
                                                                             string
                                                                             (`postgresql://...`)

  `JWT_SECRET`                      **Yes**        ---                       Signing secret
                                                                             (minimum 32
                                                                             characters)

  `JWT_EXPIRES_IN`                     No          `1h`                      JWT expiration
                                                                             duration (`15m`, `1h`,
                                                                             `7d`, etc.)

  `BCRYPT_SALT_ROUNDS`                 No          `12`                      Cost factor (`4`
                                                                             recommended in
                                                                             `.env.test`)

  `CORS_ORIGIN`                        No          `http://localhost:5173`   Allowed frontend
                                                                             origin(s),
                                                                             comma-separated

  `MAX_TICKETS_PER_BOOKING`            No          `10`                      Per-request booking
                                                                             cap

  `SEED_ADMIN_NAME` / `EMAIL`      Seed only       ---                       Used exclusively by
  / `PASSWORD`                                                               `prisma/seed.ts`
  -------------------------------------------------------------------------------------------------

### Migrations & Admin Seed

``` bash
cd backend
cp .env.example .env
cp .env.test.example .env.test   # Update with dedicated test DB URL
npm install
npx prisma generate
npx prisma migrate deploy         # Applies schema + PostgreSQL CHECK constraints
npm run prisma:seed               # Idempotently provisions the initial ADMIN user
```

------------------------------------------------------------------------

## Running Locally & With Docker

### Backend (`http://localhost:4000`)

``` bash
cd backend
npm install
npx prisma generate
npm run dev
```

### Frontend (`http://localhost:5173`)

``` bash
cd frontend
cp .env.example .env
npm install
npm run dev
```

`VITE_API_URL` in [frontend/.env.example](./frontend/.env.example) is
optional: leave it empty locally to use the Vite `/api` proxy (or Nginx
`/api` proxy in Docker), or set it in Vercel to your Render backend
origin without `/api` (for example
`https://tdd-event-booking.onrender.com`).

### Docker Compose

Provide `JWT_SECRET` (minimum 32 chars) in a root `.env` file or shell
environment, then run:

``` bash
JWT_SECRET="replace-with-a-secure-32-plus-character-secret" docker compose up --build
```

------------------------------------------------------------------------

## Tests & Verification Results

### Commands

``` bash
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

Full details are recorded in
[docs/test-report.md](./docs/test-report.md):

-   **Backend (`npm test` against PostgreSQL 18.7
    `event_booking_test`):** **15/15 test files passed, 73/73 tests
    passed** (unit, real-PostgreSQL integration, concurrency,
    constraint, and E2E coverage; see [test
    report](./docs/test-report.md)).
-   **Backend Static Checks (`lint`, `typecheck`, `build`):** **All
    passed (`0` errors)**.
-   **Frontend (`npm test`):** **9/9 test files passed, 24/24 component
    & utility tests passed**.
-   **Frontend Static Checks (`lint`, `typecheck`, `build`):** **All
    passed (`0` errors)**.

------------------------------------------------------------------------

## Deployment Status

The application is deployed and the production API was exercised against
the Render deployment.

  ---------------------------------------------------------------------------------------------------------
  Component         Platform          URL                                                 Status
  ----------------- ----------------- --------------------------------------------------- -----------------
  Frontend SPA      Vercel            https://tdd-event-booking.vercel.app/               Deployed

  Backend REST API  Render            https://tdd-event-booking.onrender.com              Deployed

  Backend health    Render            https://tdd-event-booking.onrender.com/api/health   Health endpoint
  check                                                                                   

  Database          Neon PostgreSQL   Configured through server-side `DATABASE_URL`       Connected in
                                                                                          production
                                                                                          verification
  ---------------------------------------------------------------------------------------------------------

The frontend uses `VITE_API_URL` at build time to call the Render API.
The backend's `CORS_ORIGIN` must include the exact Vercel production
origin. Do not put database credentials, JWT secrets, or other private
values in the frontend environment: Vite variables prefixed with `VITE_`
are exposed to the browser.

For deployment configuration, set:

-   **Vercel:** `VITE_API_URL=https://tdd-event-booking.onrender.com`
-   **Render:** `CORS_ORIGIN=https://tdd-event-booking.vercel.app`
    (additional local or preview origins may be appended as
    comma-separated values if required).

After changing Vercel environment variables, trigger a new frontend
deployment because Vite embeds them during the build. After changing
Render environment variables or backend code, redeploy the backend.

### Production verification

The deployed Render API was reported as verified for health, event
listing, event search, registration, login, booking, retrieving the
current user's bookings, and cancellation. Re-run the complete browser
journey against the public frontend before assessment submission; a
successful backend API check alone does not prove every browser flow
works end to end.

## My AI Usage

This project was developed with assistance from **Google Antigravity
(Gemini)** and **ChatGPT**, with the developer responsible for
requirements, review, decisions, testing, and final verification.

-   **Antigravity:** Used as the primary coding agent for repository
    inspection, implementation assistance, TDD test drafting, debugging,
    frontend/backend changes, deployment troubleshooting, and
    documentation updates.
-   **ChatGPT:** Used for planning, prompt development, explaining
    engineering concepts, reviewing implementation approaches, and
    preparing assessment and deployment checklists.
-   **Human review and verification:** I supplied the assessment
    requirements, reviewed proposed changes, ran and inspected tests,
    checked production API behavior, configured deployment settings, and
    retained responsibility for deciding what to accept.
-   **Reflection:** AI assistance accelerated repetitive implementation
    and debugging, but generated code and suggestions still required
    review. In particular, booking correctness, PostgreSQL transaction
    behavior, authorization, environment configuration, and production
    API routing needed explicit verification.

### AI conversation history

The `prompts/` directory contains the Antigravity conversation export
files retained for this project, together with any accompanying export
notes. The assessment asks for the complete history of every AI tool
used. Since ChatGPT was also used during this work, add its original
conversation exports to `prompts/` as well if they are not already
present. Do not describe the history as complete until all
assessment-related sessions from both tools have been included.
Credential and personal-information redaction is permitted by the
assessment; preserve the original export format and do not summarize
conversations.

## Final Assessment Submission Checklist

Before submitting, verify that:

-   [ ] The public GitHub repository contains the final committed
    version.
-   [ ] The Vercel frontend and Render backend are accessible.
-   [ ] The production registration, login, event discovery, booking,
    and cancellation journey works in a browser.
-   [ ] `docs/screenshots/` contains screenshots of the actual
    application.
-   [ ] `docs/test-report.md` matches the latest test run and its date.
-   [ ] The `My AI Usage` section accurately identifies every AI tool
    used.
-   [ ] `prompts/` contains the complete, unedited exports for every AI
    tool used, with only permitted sensitive-information redactions.
-   [ ] No `.env` files, passwords, JWT secrets, or access tokens are
    committed.
-   [ ] AI co-author trailers are handled truthfully in accordance with
    the assessment instructions.
