# Event Ticket Booking System

A production-minded full-stack Event Ticket Booking System built using strict Test-Driven Development (`Red → Green → Refactor`) with real PostgreSQL concurrency protection.

## Tech Stack

- **Backend:** Node.js, TypeScript, Express, Zod, Prisma ORM, PostgreSQL
- **Frontend:** React, TypeScript, Vite, Tailwind CSS
- **Authentication:** JWT (`jsonwebtoken`) + `bcrypt`
- **Testing:** Vitest, Supertest, React Testing Library (against a dedicated real PostgreSQL test database)
- **Containerization:** Docker Compose

## Documentation

- [Engineering Design Document](./docs/engineering-design.md) — Requirements, RBAC matrix, PostgreSQL schema & `CHECK` constraints, Mermaid ER & sequence diagrams, API spec, concurrency strategy, and test plan.

## Project Structure

```text
.
├── backend/              # Express + TypeScript + Prisma API & integration tests
├── frontend/             # React + Vite + Tailwind CSS UI & RTL tests
├── docs/                 # Engineering design & architecture documentation
└── docker-compose.yml    # Multi-service PostgreSQL + Backend + Frontend setup
```

## Local Development Setup (Phase 0 Scaffold)

### Prerequisites

- Node.js `v22+` and npm
- PostgreSQL (local PostgreSQL 18 or Docker Compose)

### Backend Environment

1. Copy environment templates:
   - `backend/.env.example` → `backend/.env`
   - `backend/.env.test.example` → `backend/.env.test`
2. Configure PostgreSQL connection strings for `event_booking_dev` and `event_booking_test`.
3. Run Prisma migrations and tests (available once Phase 1+ modules are implemented):

```bash
cd backend
npm install
npx prisma generate
npx prisma migrate deploy
npm run prisma:seed   # Optional: creates initial ADMIN account from .env
npm test
```

## Implemented API Endpoints

- `GET /api/health` — Database readiness check
- `POST /api/auth/register` — Public `USER` registration (rejects `role` tampering, enforces email & password rules)
- `POST /api/auth/login` — Credential verification & JWT issuance
- `GET /api/auth/me` — Authenticated user profile (`Authorization: Bearer <token>`)
- `GET /api/events` — List upcoming published events (paginated & sortable)
- `GET /api/events/search` — Filter events by `name`, `venue`, `category`, date range, and price range
- `GET /api/events/:id` — Get single event details
- `POST /api/events` — Create event (`ADMIN`)
- `PUT /api/events/:id` — Update event metadata (`ADMIN`)
- `POST /api/events/:id/add-seats` — Atomically add capacity to an active event (`ADMIN`)
- `POST /api/events/:id/cancel` — Soft-cancel an upcoming event while preserving booking history (`ADMIN`)
- `DELETE /api/events/:id` — Delete an event with no confirmed or historical bookings (`ADMIN`)
- `POST /api/events/:id/book` — Atomically reserve tickets with historical price snapshot (`USER` | `ADMIN`)
- `GET /api/bookings/me` — List authenticated user's bookings with pagination (`USER` | `ADMIN`)
- `POST /api/bookings/:id/cancel` — Owner-only cancellation restoring available seats atomically (`USER` | `ADMIN` owner)

### Frontend Setup

```bash
cd frontend
npm install
npm run lint
npm test
npm run typecheck
npm run build
npm run dev
```

#### Frontend Pages

- `/` — Event discovery homepage (search, venue/category/date/price filters, sorting, pagination)
- `/events/:id` — Event details, seat availability, quantity selector, and booking confirmation
- `/login` & `/register` — Authentication forms with React Hook Form + Zod
- `/bookings` — User booking history (active & cancelled bookings separated) and cancellation
- `/admin`, `/admin/events/new`, `/admin/events/:id/edit` — Admin event console, creation, editing, seat additions, and deletion

### Docker Compose

```bash
docker compose up --build
```
