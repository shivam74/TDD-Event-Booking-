# Engineering Design Document: Event Ticket Booking System

> [!NOTE]
> **Status:** Draft for Review — No application code has been written yet.  
> **Scope:** Full-stack Event Ticket Booking System (Node.js / TypeScript / Express / Prisma / PostgreSQL + React / TypeScript / Vite / Tailwind CSS + Docker Compose), built under strict TDD (Red → Green → Refactor).

---

## 1. Functional Requirements

### 1.1 Authentication & User Accounts
- **FR-1.1:** Prospective attendees can register an account with `name`, `email`, and `password`. Public registration always creates a standard `USER` account.
- **FR-1.2:** Registered users and admins can log in with `email` and `password` to obtain a signed JWT access token.
- **FR-1.3:** Authenticated users can fetch their own profile (`GET /api/auth/me`) without exposing password hashes.

### 1.2 Event Management
- **FR-2.1:** Anyone (or authenticated users; see [Section 14](#14-ambiguities-and-proposed-resolutions)) can browse published upcoming events with pagination, search (`q` matching title/venue/code), and status/date filters.
- **FR-2.2:** Anyone can view full details of a single event, including current `availableSeats`, `totalSeats`, `priceCents`, `code`, `startsAt`, and `status`.
- **FR-2.3:** `ADMIN` users can create new events with a unique `code`, `title`, `description`, `venue`, `startsAt`, `totalSeats`, and `priceCents`.
- **FR-2.4:** `ADMIN` users can update an existing event (`code`, `title`, `description`, `venue`, `startsAt`, `totalSeats`, `priceCents`).
  - Updating `totalSeats` must adjust `availableSeats` by the seat delta (`newTotalSeats - oldTotalSeats`) and reject reductions below already-booked seats.
  - Updating `priceCents` affects **future** bookings only; historical bookings retain their original purchase price.
- **FR-2.5:** `ADMIN` users can cancel an event (`POST /api/events/:id/cancel`), preventing any new bookings while preserving historical booking records.

### 1.3 Ticket Booking & Cancellation
- **FR-3.1:** Authenticated users can book `quantity >= 1` tickets for a `PUBLISHED` event that has not yet started and has sufficient `availableSeats`.
- **FR-3.2:** At booking time, the system captures `unitPriceCents` and `totalPriceCents = unitPriceCents * quantity` on the booking record so later event price changes never alter past bookings.
- **FR-3.3:** Authenticated users can list their own bookings (`GET /api/bookings/me`) and view details of a booking they own (`GET /api/bookings/:id`).
- **FR-3.4:** `ADMIN` users can view all bookings for a specific event (`GET /api/events/:id/bookings`).
- **FR-3.5:** Authenticated users can cancel their own `CONFIRMED` booking before the event starts (`POST /api/bookings/:id/cancel`), atomically restoring `quantity` back to `event.availableSeats`.

---

## 2. Non-Functional Requirements

| Category | Requirement | Target / Enforcement |
| :--- | :--- | :--- |
| **Correctness & Consistency** | Zero overselling under concurrent requests; historical price immutability. | PostgreSQL ACID transactions + `SELECT ... FOR UPDATE` row locks + DB `CHECK` constraints. |
| **Security** | Passwords never stored or logged in plaintext; strict RBAC and ownership checks. | `bcrypt` hashing (cost `12` in prod, configurable `4` in test); JWT HS256; `helmet`; strict CORS; Zod input validation. |
| **Type Safety** | No `any`; end-to-end strict TypeScript types across API, services, and React UI. | `strict: true`, `noUncheckedIndexedAccess: true` in `tsconfig.json`. |
| **Testability & Reliability** | Every feature built Red → Green → Refactor; real database integration tests. | Vitest + Supertest against dedicated PostgreSQL test DB (`event_booking_test`); React Testing Library for frontend. |
| **Observability & Error Handling** | Uniform JSON error payloads; zero unhandled promise rejections or leaked stack traces in production. | Centralized Express error middleware mapping domain errors and Prisma/PostgreSQL constraint errors. |
| **Portability** | Reproducible local & containerized runtime. | `docker-compose.yml` for PostgreSQL, backend, and frontend + local PostgreSQL 18 support. |

---

## 3. User Roles and Permissions

Two roles are defined via the PostgreSQL enum `UserRole`: `USER` and `ADMIN`.

> [!IMPORTANT]
> Public `POST /api/auth/register` **never** accepts a `role` field from the client (unknown fields are rejected or stripped, and role is hard-coded to `USER`). Initial `ADMIN` accounts are provisioned via a controlled CLI seed script (`prisma/seed.ts`) using environment variables.

### Permission Matrix

| Capability / Endpoint | Public (Unauthenticated) | `USER` | `ADMIN` |
| :--- | :---: | :---: | :---: |
| `GET /api/health` | Allow | Allow | Allow |
| `POST /api/auth/register` | Allow | Allow | Allow |
| `POST /api/auth/login` | Allow | Allow | Allow |
| `GET /api/auth/me` | `401` | Own profile | Own profile |
| `GET /api/events` | Allow (published) | Allow (published) | Allow (published) |
| `GET /api/events/search` | Allow (published) | Allow (published) | Allow (published) |
| `GET /api/events/:id` | Allow | Allow | Allow |
| `POST /api/events` | `401` | `403` | Allow |
| `PUT /api/events/:id` | `401` | `403` | Allow |
| `POST /api/events/:id/add-seats` | `401` | `403` | Allow |
| `POST /api/events/:id/cancel` | `401` | `403` | Allow |
| `DELETE /api/events/:id` | `401` | `403` | Allow (no bookings) |
| `POST /api/events/:id/book` | `401` | Allow | Allow |
| `GET /api/bookings/me` | `401` | Own bookings | Own bookings |
| `POST /api/bookings/:id/cancel` | `401` | Owner only (`403` otherwise) | Owner only (`403` otherwise) |

---

## 4. Database Schema and Entity Relationships

### 4.1 Entity-Relationship Diagram

```mermaid
erDiagram
    USER {
        uuid id PK
        string email UK
        string name
        string password_hash
        UserRole role
        datetime created_at
        datetime updated_at
    }

    EVENT {
        uuid id PK
        string code UK
        string title
        string description
        string venue
        EventCategory category
        datetime starts_at
        int total_seats
        int available_seats
        int price_cents
        EventStatus status
        datetime created_at
        datetime updated_at
    }

    BOOKING {
        uuid id PK
        uuid user_id FK
        uuid event_id FK
        int quantity
        int unit_price_cents
        int total_price_cents
        BookingStatus status
        datetime cancelled_at
        datetime created_at
        datetime updated_at
    }

    USER ||--o{ BOOKING : "places"
    EVENT ||--o{ BOOKING : "receives"
```

### 4.2 Design Decisions on Schema

1. **Aggregate `BOOKING` row with `quantity` vs. per-seat `TICKET` rows:**
   - Unless assigned seating (e.g., Row A Seat 12) is required, storing one `BOOKING` row with `quantity`, `unit_price_cents`, and `total_price_cents` avoids inserting 100s of rows for group orders while keeping seat accounting atomic on `events.available_seats`.
2. **Historical Price Preservation:**
   - `events.price_cents` stores the current ticket price as a non-negative integer (avoiding floating-point rounding bugs).
   - `bookings.unit_price_cents` snapshots `events.price_cents` inside the booking transaction, and `bookings.total_price_cents` stores `unit_price_cents * quantity`. Subsequent `PATCH /api/events/:id` updates to `price_cents` never mutate existing `bookings` rows.
3. **Database-Level Constraints (PostgreSQL `CHECK`, `UNIQUE`, `FK`):**
   - Prisma handles `PRIMARY KEY`, `UNIQUE`, `NOT NULL`, `ENUM`, and `FOREIGN KEY` (`ON DELETE RESTRICT` to prevent deleting users or events that have financial/booking history).
   - Because Prisma schema syntax does not natively declare `CHECK` constraints, we add them explicitly in a SQL migration file so the database itself rejects invalid states even if a bug or direct SQL bypasses application logic:

```sql
-- Users
ALTER TABLE "users"
  ADD CONSTRAINT "users_email_lowercase_chk" CHECK ("email" = LOWER("email"));

-- Events
ALTER TABLE "events"
  ADD CONSTRAINT "events_code_uppercase_chk" CHECK ("code" = UPPER(BTRIM("code")) AND CHAR_LENGTH("code") >= 3),
  ADD CONSTRAINT "events_total_seats_positive_chk" CHECK ("total_seats" > 0),
  ADD CONSTRAINT "events_available_seats_range_chk" CHECK ("available_seats" >= 0 AND "available_seats" <= "total_seats"),
  ADD CONSTRAINT "events_price_cents_non_negative_chk" CHECK ("price_cents" >= 0);

-- Bookings
ALTER TABLE "bookings"
  ADD CONSTRAINT "bookings_quantity_positive_chk" CHECK ("quantity" > 0),
  ADD CONSTRAINT "bookings_unit_price_non_negative_chk" CHECK ("unit_price_cents" >= 0),
  ADD CONSTRAINT "bookings_total_price_exact_chk" CHECK ("total_price_cents" = "unit_price_cents" * "quantity"),
  ADD CONSTRAINT "bookings_cancelled_at_consistency_chk" CHECK (
    ("status" = 'CONFIRMED' AND "cancelled_at" IS NULL) OR
    ("status" = 'CANCELLED' AND "cancelled_at" IS NOT NULL)
  );
```

4. **Indexes & Enums:**
   - Enums: `UserRole` (`USER`, `ADMIN`), `EventCategory` (`CONFERENCE`, `CONCERT`, `WORKSHOP`, `SPORTS`, `THEATER`, `OTHER`), `EventStatus` (`PUBLISHED`, `CANCELLED`), `BookingStatus` (`CONFIRMED`, `CANCELLED`).
   - `users.email` (Unique index)
   - `events.code` (Unique index)
   - `events(status, starts_at)` (Composite index for upcoming published event listings)
   - `events(category, starts_at)` (Composite index for category filtering)
   - `bookings(user_id, created_at DESC)` (User booking history)
   - `bookings(event_id, status)` (Admin event attendee/booking lookup)

---

## 5. REST API Endpoint Specifications

**Base Path:** `/api`  
**Content-Type:** `application/json`

### 5.1 Health
- `GET /api/health` — Executes `SELECT 1` against PostgreSQL; returns `200 OK` if healthy or `503 Service Unavailable` if DB is unreachable.

### 5.2 Auth
- `POST /api/auth/register` — Creates a `USER` account and returns `{ user, token }` (`201 Created`).
- `POST /api/auth/login` — Authenticates credentials and returns `{ user, token }` (`200 OK`).
- `GET /api/auth/me` — Returns `{ user }` for the authenticated caller (`200 OK`).

### 5.3 Events
- `GET /api/events` — Lists published events. Query params: `page` (default `1`), `limit` (default `10`, max `50`), `sortBy`, `sortOrder`, `upcomingOnly` (`true`/`false`, default `true`).
- `GET /api/events/search` — Searches published events by `name`, `venue`, `category`, `startDate`, `endDate`, `minPriceCents`, `maxPriceCents`, plus pagination & sorting.
- `GET /api/events/:id` — Returns single event (`200 OK`, or `404` if unknown UUID).
- `POST /api/events` (`ADMIN`) — Creates event with `availableSeats = totalSeats` (`201 Created`).
- `PUT /api/events/:id` (`ADMIN`) — Updates mutable metadata (`code`, `title`, `description`, `venue`, `category`, `startsAt`, `priceCents`) under `FOR UPDATE` (`200 OK`).
- `POST /api/events/:id/add-seats` (`ADMIN`) — Atomically increments `totalSeats` and `availableSeats` under `FOR UPDATE` (`200 OK`).
- `POST /api/events/:id/cancel` (`ADMIN`) — Transitions event `status` to `CANCELLED` (`200 OK`; `409` if already cancelled or started).
- `DELETE /api/events/:id` (`ADMIN`) — Deletes an event only if it has zero confirmed or historical bookings (`200 OK`; `409` otherwise).

### 5.4 Bookings
- `POST /api/events/:id/book` (`USER` | `ADMIN`) — Books `quantity` seats for an upcoming published event inside a `FOR UPDATE` + conditional `UPDATE` transaction (`201 Created`).
- `GET /api/bookings/me` (`USER` | `ADMIN`) — Lists caller's bookings ordered by `createdAt DESC`, including event summary (`200 OK`).
- `POST /api/bookings/:id/cancel` (`USER` owner | `ADMIN` owner) — Owner-only cancellation of a `CONFIRMED` booking before event start, restoring seats atomically (`200 OK`).

---

## 6. Request and Response JSON Examples

### 6.1 Register (`POST /api/auth/register`)
**Request:**
```json
{
  "name": "Ada Lovelace",
  "email": "ada@example.com",
  "password": "StrongPassword123!"
}
```
**Response (`201 Created`):**
```json
{
  "user": {
    "id": "b6d9f3a2-5b19-4a2b-8f1d-2d1a0b7c9e11",
    "name": "Ada Lovelace",
    "email": "ada@example.com",
    "role": "USER",
    "createdAt": "2026-12-12T09:30:00.000Z"
  },
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
}
```

### 6.2 Create Event (`POST /api/events` — `ADMIN`)
**Request:**
```json
{
  "code": "ts-conf-2027",
  "title": "TypeScript Summit 2027",
  "description": "Deep-dive talks on type-level programming and testing.",
  "venue": "Bengaluru Convention Center",
  "startsAt": "2027-03-15T09:00:00.000Z",
  "totalSeats": 200,
  "priceCents": 4999
}
```
**Response (`201 Created`):**
```json
{
  "event": {
    "id": "e1a2b3c4-1111-4222-8333-444455556666",
    "code": "TS-CONF-2027",
    "title": "TypeScript Summit 2027",
    "description": "Deep-dive talks on type-level programming and testing.",
    "venue": "Bengaluru Convention Center",
    "startsAt": "2027-03-15T09:00:00.000Z",
    "totalSeats": 200,
    "availableSeats": 200,
    "priceCents": 4999,
    "status": "PUBLISHED",
    "createdAt": "2026-12-12T09:35:00.000Z",
    "updatedAt": "2026-12-12T09:35:00.000Z"
  }
}
```

### 6.3 List Events (`GET /api/events?page=1&limit=10`)
**Response (`200 OK`):**
```json
{
  "events": [
    {
      "id": "e1a2b3c4-1111-4222-8333-444455556666",
      "code": "TS-CONF-2027",
      "title": "TypeScript Summit 2027",
      "venue": "Bengaluru Convention Center",
      "startsAt": "2027-03-15T09:00:00.000Z",
      "totalSeats": 200,
      "availableSeats": 197,
      "priceCents": 4999,
      "status": "PUBLISHED"
    }
  ],
  "meta": {
    "page": 1,
    "limit": 10,
    "total": 1,
    "totalPages": 1
  }
}
```

### 6.4 Create Booking (`POST /api/bookings`)
**Request:**
```json
{
  "eventId": "e1a2b3c4-1111-4222-8333-444455556666",
  "quantity": 3
}
```
**Response (`201 Created`):**
```json
{
  "booking": {
    "id": "7f8e9d0c-aaaa-4bbb-8ccc-111122223333",
    "userId": "b6d9f3a2-5b19-4a2b-8f1d-2d1a0b7c9e11",
    "eventId": "e1a2b3c4-1111-4222-8333-444455556666",
    "quantity": 3,
    "unitPriceCents": 4999,
    "totalPriceCents": 14997,
    "status": "CONFIRMED",
    "cancelledAt": null,
    "createdAt": "2026-12-12T09:40:00.000Z",
    "event": {
      "id": "e1a2b3c4-1111-4222-8333-444455556666",
      "code": "TS-CONF-2027",
      "title": "TypeScript Summit 2027",
      "venue": "Bengaluru Convention Center",
      "startsAt": "2027-03-15T09:00:00.000Z"
    }
  }
}
```

### 6.5 Cancel Booking (`POST /api/bookings/:id/cancel`)
**Response (`200 OK`):**
```json
{
  "booking": {
    "id": "7f8e9d0c-aaaa-4bbb-8ccc-111122223333",
    "status": "CANCELLED",
    "cancelledAt": "2026-12-12T09:45:00.000Z",
    "quantity": 3,
    "unitPriceCents": 4999,
    "totalPriceCents": 14997
  }
}
```

---

## 7. Validation Rules

All incoming `body`, `params`, and `query` objects are validated in middleware using **Zod** before controllers execute. Unknown body properties are stripped or rejected (`z.object(...).strict()` on sensitive endpoints like register/booking).

| Field | Validation Rule |
| :--- | :--- |
| `id` / `eventId` (params/body) | Valid UUID v4 (`z.string().uuid()`). |
| `email` | Trimmed, lowercased, valid email format, max 255 chars. |
| `name` | Trimmed string, 2–100 chars. |
| `password` (register) | 8–72 chars (72-byte bcrypt limit), must contain at least 1 letter and 1 digit. |
| `code` (event) | Trimmed, uppercased, regex `^[A-Z0-9][A-Z0-9-]{1,30}[A-Z0-9]$` (3–32 chars). |
| `title` | Trimmed string, 3–150 chars. |
| `description` | Trimmed string, 1–2000 chars. |
| `venue` | Trimmed string, 2–200 chars. |
| `startsAt` | ISO-8601 datetime string with timezone; on `POST /api/events` must be strictly in the future (`> now`). |
| `totalSeats` | Safe integer, `1 <= totalSeats <= 100000`. |
| `priceCents` | Safe integer, `0 <= priceCents <= 100000000`. |
| `quantity` (booking) | Safe integer, `1 <= quantity <= 10` (per-booking cap; configurable in config). |
| `PATCH /api/events/:id` | At least one mutable field must be present in the body. |
| Pagination (`page`, `limit`) | Coerced positive integers; `page >= 1`, `1 <= limit <= 50`. |

---

## 8. Error Response Format

All error responses share a single deterministic JSON envelope:

```json
{
  "error": {
    "code": "INSUFFICIENT_SEATS",
    "message": "Only 1 seat available for this event.",
    "details": [
      {
        "field": "quantity",
        "message": "Requested 3 seats, but only 1 seat remains."
      }
    ]
  }
}
```

(`details` is omitted when not applicable, e.g., on `401` or generic `404`.)

### HTTP Status & Error Code Mapping

| HTTP Status | Meaning | Standard Error `code` Examples |
| :--- | :--- | :--- |
| `400 Bad Request` | Malformed JSON or Zod schema validation failure | `VALIDATION_ERROR`, `INVALID_JSON` |
| `401 Unauthorized` | Missing, malformed, or expired Bearer JWT, or bad login credentials | `UNAUTHORIZED`, `INVALID_CREDENTIALS`, `TOKEN_EXPIRED` |
| `403 Forbidden` | Authenticated caller lacks role or resource ownership | `FORBIDDEN` |
| `404 Not Found` | Target user, event, or booking UUID does not exist | `NOT_FOUND`, `EVENT_NOT_FOUND`, `BOOKING_NOT_FOUND` |
| `409 Conflict` | Domain state or uniqueness violation | `EMAIL_ALREADY_EXISTS`, `EVENT_CODE_ALREADY_EXISTS`, `INSUFFICIENT_SEATS`, `BOOKING_ALREADY_CANCELLED`, `EVENT_ALREADY_STARTED`, `EVENT_CANCELLED`, `INVALID_SEAT_REDUCTION` |
| `500 Internal Server Error` | Unexpected fault (masked in HTTP response; logged server-side) | `INTERNAL_SERVER_ERROR` |

### Database Error Mapping (Defense-in-Depth)
Centralized error middleware also translates unhandled PostgreSQL/Prisma constraint errors into clean `409` responses:
- Prisma `P2002` (unique violation) → inspects target constraint (`email` → `EMAIL_ALREADY_EXISTS`, `code` → `EVENT_CODE_ALREADY_EXISTS`).
- PostgreSQL `23514` (`CHECK` constraint violation) → `409 Conflict` or `400 Bad Request` rather than leaking raw SQL errors.

---

## 9. Authentication and Authorization Strategy

1. **Password Hashing:** `bcrypt.hash(password, saltRounds)` with `saltRounds = 12` in development/production and `4` in test (`NODE_ENV=test`) so real bcrypt verification runs quickly across suites.
2. **JWT Strategy:**
   - Signed with `HS256` using `JWT_SECRET` (validated at startup; minimum 32 chars).
   - Claims payload: `{ sub: user.id, role: user.role }` with `expiresIn` (e.g., `1h`).
   - Verified via `authenticate` middleware extracting `Authorization: Bearer <token>`.
   - After verifying signature & claims, `authenticate` checks `user` existence (or resolves user record) so deleted/missing test users immediately receive `401` instead of dangling foreign keys.
3. **Authorization Middleware:**
   - `requireRole('ADMIN')` checks `req.user.role === 'ADMIN'` and throws `ForbiddenError` (`403`) otherwise.
   - Resource ownership (e.g., `GET /api/bookings/:id`, `POST /api/bookings/:id/cancel`) is verified in the service layer against `booking.userId === actor.id`.
4. **Trust Boundaries:**
   - `userId` for bookings is **always** taken from `req.user.id` (never from `req.body`).
   - `unitPriceCents` and `totalPriceCents` are **always** computed server-side from the locked database `events` row (never trusted from the client).

---

## 10. Booking and Cancellation Workflows

### 10.1 Booking Sequence

```mermaid
sequenceDiagram
    actor User
    participant API as Express Controller
    participant Svc as BookingService
    participant DB as PostgreSQL (TX)

    User->>API: POST /api/bookings (eventId, quantity)
    API->>API: Validate JWT & Zod Schema
    API->>Svc: createBooking(userId, eventId, quantity)
    Svc->>DB: BEGIN TRANSACTION
    Svc->>DB: SELECT *, NOW() AS db_now FROM events WHERE id = eventId FOR UPDATE
    alt Event not found
        Svc->>DB: ROLLBACK
        Svc-->>API: 404 EVENT_NOT_FOUND
    else status != PUBLISHED
        Svc->>DB: ROLLBACK
        Svc-->>API: 409 EVENT_CANCELLED
    else starts_at <= db_now
        Svc->>DB: ROLLBACK
        Svc-->>API: 409 EVENT_ALREADY_STARTED
    else available_seats < quantity
        Svc->>DB: ROLLBACK
        Svc-->>API: 409 INSUFFICIENT_SEATS
    else Valid & seats available
        Svc->>DB: UPDATE events SET available_seats = available_seats - quantity
        Svc->>DB: INSERT INTO bookings (unit_price_cents = event.price_cents, ...)
        Svc->>DB: COMMIT
        Svc-->>API: 201 Created (Booking + Event Summary)
    end
```

### 10.2 Cancellation Sequence
1. Validate JWT and `:id` UUID parameter.
2. Begin PostgreSQL transaction (`BEGIN`).
3. Lock the booking row first: `SELECT * FROM bookings WHERE id = $1 FOR UPDATE`.
4. If not found → rollback & throw `404 BOOKING_NOT_FOUND`.
5. Check authorization: if `booking.user_id !== actor.id && actor.role !== 'ADMIN'` → rollback & throw `403 FORBIDDEN`.
6. Check idempotency/state: if `booking.status === 'CANCELLED'` → rollback & throw `409 BOOKING_ALREADY_CANCELLED`.
7. Lock the event row and read DB clock: `SELECT *, NOW() AS db_now FROM events WHERE id = $1 FOR UPDATE`.
8. If `event.starts_at <= db_now` → rollback & throw `409 EVENT_ALREADY_STARTED` (unless policy permits post-start cancellation; see Section 14).
9. Update booking: `status = 'CANCELLED'`, `cancelled_at = db_now`.
10. Restore seats: `UPDATE events SET available_seats = available_seats + booking.quantity`.
11. `COMMIT` and return `200 OK`.

---

## 11. Database Transaction Strategy

- **Isolation Level:** PostgreSQL default `READ COMMITTED` combined with **explicit pessimistic row-level locks (`SELECT ... FOR UPDATE`)**.
  - *Why not `SERIALIZABLE` everywhere?* Under high contention on a popular event, `SERIALIZABLE` throws `40001` serialization failures even on non-overlapping predicates, requiring application-level retry loops. `READ COMMITTED` + `FOR UPDATE` cleanly queues concurrent transactions targeting the *same* event row without affecting transactions for *other* events, and needs no retry loop.
- **Keep Transactions Short & Pure:** No external HTTP calls, email sending, or slow password hashing inside any `$transaction` block.
- **Deadlock Prevention (Strict Lock Ordering):**
  - `createBooking`: locks `events` → inserts new `bookings` row (never locks an existing `bookings` row).
  - `updateEvent`: locks `events` only.
  - `cancelBooking`: locks `bookings` → locks `events`.
  - Because **no transaction ever acquires `events` first and then waits on an existing `bookings` row**, there is no cyclic lock dependency (`A -> B` and `B -> A`) and deadlocks between these operations are structurally impossible.

---

## 12. Concurrency Handling & Critical Scenarios

Below is exactly how the architecture handles all seven critical edge cases:

### Scenario 1: Two users attempting to book the last available seat simultaneously
- Both requests pass Zod validation and start a transaction.
- Both issue `SELECT ... FROM events WHERE id = $1 FOR UPDATE`.
- PostgreSQL grants the exclusive row lock to Transaction A and **blocks** Transaction B until A commits or rolls back.
- Transaction A sees `available_seats = 1 >= 1`, decrements `available_seats` to `0`, inserts the booking, and commits.
- Transaction B wakes up, reads the **newly committed** row state (`available_seats = 0`), fails `available_seats >= 1`, rolls back, and returns `409 Conflict` (`INSUFFICIENT_SEATS`).
- Even if a bug skipped the check, `CHECK (available_seats >= 0)` would abort the `UPDATE`.

### Scenario 2: An admin updating an event code to an existing code
- `code` is normalized (`trim().toUpperCase()`) before validation/persistence so `"conf-1"` and `"CONF-1"` are treated identically.
- `events.code` has a PostgreSQL `UNIQUE` constraint (`events_code_key`).
- Even if two admins submit the same new code simultaneously (defeating any pre-read check), PostgreSQL rejects the second `UPDATE` with unique constraint error `23505` (Prisma `P2002`), which the service/error handler maps to `409 Conflict` (`EVENT_CODE_ALREADY_EXISTS`).

### Scenario 3: A user booking more tickets than available
- If `quantity <= 0` or `quantity > maxPerBooking`: rejected immediately at Zod middleware (`400 VALIDATION_ERROR`).
- If `quantity <= maxPerBooking` but `quantity > event.availableSeats`: locked transaction check rejects with `409 Conflict` (`INSUFFICIENT_SEATS`) and reports remaining availability, without mutating `events` or inserting a `bookings` row.

### Scenario 4: A user attempting to cancel someone else's booking
- Inside `cancelBooking`, after locking the `bookings` row, ownership is checked **before** checking booking status (`if (booking.userId !== actor.id && actor.role !== 'ADMIN') throw ForbiddenError`).
- Checking ownership before status ensures an unauthorized user gets `403 Forbidden` and cannot probe whether another user's booking is `CONFIRMED` or `CANCELLED`.

### Scenario 5: A user attempting to cancel a booking twice
- **Sequential double-cancel:** The booking row has `status = 'CANCELLED'`. The service returns `409 Conflict` (`BOOKING_ALREADY_CANCELLED`) and never restores seats.
- **Concurrent double-cancel (double-click / race):** Both requests execute `SELECT ... FROM bookings WHERE id = $1 FOR UPDATE`. Request A locks the row (`CONFIRMED`), restores `quantity` to `events`, sets `status = 'CANCELLED'`, and commits. Request B then reads the committed row (`status = 'CANCELLED'`) and immediately rolls back with `409 Conflict` (`BOOKING_ALREADY_CANCELLED`), preventing double seat restoration.

### Scenario 6: An event starting while a booking request is being processed
- The booking transaction checks `event.starts_at <= db_now` using **PostgreSQL's `NOW()`** fetched in the locked query (`SELECT *, NOW() AS db_now FROM events WHERE id = $1 FOR UPDATE`), eliminating Node.js vs. DB clock skew.
- If the event start timestamp has arrived by the time the row lock is acquired, the transaction rolls back and returns `409 Conflict` (`EVENT_ALREADY_STARTED`).

### Scenario 7: An admin adding seats while users are booking tickets
- Suppose `totalSeats = 50`, `availableSeats = 5` (45 booked). Admin adds 20 seats (`totalSeats: 70`) while User B books 3 seats concurrently.
- **Naive bug to avoid:** Admin API must **not** compute `availableSeats = newTotalSeats - staleBookedCount` outside a lock, nor let the client send `availableSeats` directly.
- **Safe implementation:** `updateEvent` runs inside a transaction with `SELECT ... FROM events WHERE id = $1 FOR UPDATE`, computes `seatDelta = newTotalSeats - currentEvent.total_seats`, validates `currentEvent.available_seats + seatDelta >= 0`, and updates `available_seats = available_seats + seatDelta`.
- Because both `updateEvent` and `createBooking` lock the same `events` row with `FOR UPDATE`, they serialize cleanly: whether User B books first (`5 -> 2`, then admin `+20 -> 22`) or Admin adds seats first (`5 -> 25`, then User B `-3 -> 22`), the final state is **always** `totalSeats = 70`, `availableSeats = 22`, `booked = 48`.

---

## 13. Test Strategy (Strict TDD + Real PostgreSQL)

### 13.1 TDD Workflow per Feature Slice
1. **Red:** Write failing unit/integration test(s) specifying the contract, validation rule, or concurrency invariant; run Vitest and confirm failure for the right reason.
2. **Green:** Implement the minimal schema, service, controller, or UI code needed to pass.
3. **Refactor:** Remove duplication, sharpen types, verify all tests pass with zero warnings/skips.
4. **Commit:** Small scoped commit (e.g., `test(bookings): ...`, `feat(bookings): ...`).

### 13.2 Backend Testing Layers (Vitest + Supertest + PostgreSQL)
- **No mock or in-memory databases** (`pg-mem` / SQLite / mocked Prisma) for integration tests.
- **Dedicated Test Database:** `event_booking_test` on PostgreSQL 18, initialized with Prisma migrations (`prisma migrate deploy`) and truncated between test cases (`TRUNCATE TABLE bookings, events, users CASCADE`).
- **Unit Tests (`backend/tests/unit/`):**
  - Zod schemas (boundary values, whitespace/case normalization, strict unknown-field rejection).
  - Password hashing & JWT verification helpers.
  - Error mapping & pure domain helpers.
- **Integration Tests (`backend/tests/integration/`):**
  - Full HTTP round-trips via `supertest(app)` hitting real routes, middleware, services, Prisma, and PostgreSQL.
  - Explicit test coverage for **all 7 concurrency & edge-case scenarios** (including firing `Promise.all` of 10+ simultaneous `POST /api/bookings` requests for a 1-seat or 3-seat event and asserting exact `201` vs `409` counts and final `availableSeats` in PostgreSQL).
  - Direct SQL / constraint verification tests ensuring database `CHECK` constraints uphold invariants.

### 13.3 Frontend Testing Layer (Vitest + React Testing Library)
- **Component & Page Integration Tests (`frontend/src/**/*.test.tsx`):**
  - Render pages/components in `jsdom` using accessible queries (`getByRole`, `getByLabelText`, `findByText`).
  - Mock only the HTTP transport boundary (e.g., `msw` or typed API client mock) since backend behavior is verified against real PostgreSQL.
  - Cover login/registration validation, role-based UI (`ADMIN` event management vs `USER` booking), optimistic/loading states, error banner rendering (e.g., `409 INSUFFICIENT_SEATS`), and booking cancellation confirmation.

---

## 14. Ambiguities and Proposed Resolutions

Because real-world specs leave policy edges open, here are the ambiguities identified and the proposed defaults for your sign-off:

| # | Ambiguity | Proposed Resolution | Alternative |
| :--- | :--- | :--- | :--- |
| 1 | **Event Pricing / Payment** | Store `priceCents` (`>= 0`) on events and snapshot `unitPriceCents`/`totalPriceCents` on bookings. No external payment gateway; booking confirms immediately. | Add a `PENDING_PAYMENT` state if integrating Stripe later. |
| 2 | **Multiple Bookings per User per Event** | **Allowed** (a user may make multiple separate bookings for the same event, each capped at `10` seats per request). | Enforce 1 active booking per `(userId, eventId)` via partial unique index. |
| 3 | **Admin Cancelling Someone Else's Booking** | Allow `ADMIN` to cancel any booking (e.g., customer support), while `USER` can only cancel their own (`403` for others). | Restrict cancellation strictly to the booking owner, even for admins. |
| 4 | **Cancelling After Event Starts** | **Disallowed** (`409 EVENT_ALREADY_STARTED`) once `startsAt <= NOW()`. | Allow cancellations up to event start or anytime. |
| 5 | **Event Deletion vs. Soft Cancellation** | Provide `POST /api/events/:id/cancel` (`status = CANCELLED`) instead of hard `DELETE`, preserving historical booking & pricing audit trails. | Hard `DELETE` allowed only when 0 bookings exist. |
| 6 | **Public Event Browsing** | Allow unauthenticated visitors to view `GET /api/events` and `GET /api/events/:id`, requiring login only when booking. | Require JWT for all event endpoints. |
| 7 | **Admin Account Provisioning** | Public registration always assigns `USER`; an idempotent `prisma/seed.ts` script creates the initial `ADMIN` from env vars (`SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`). | Allow `ADMIN` promotion via CLI script only. |

---

## 15. Proposed Folder Structure

```text
TDD - Event Booking/
├── docker-compose.yml
├── README.md
├── docs/
│   └── engineering-design.md
├── backend/
│   ├── Dockerfile
│   ├── package.json
│   ├── tsconfig.json
│   ├── vitest.config.ts
│   ├── .env.example
│   ├── .env.test.example
│   ├── prisma/
│   │   ├── schema.prisma
│   │   ├── seed.ts
│   │   └── migrations/
│   ├── src/
│   │   ├── server.ts                 # HTTP server entrypoint
│   │   ├── app.ts                    # Express app wiring (no listen side-effect)
│   │   ├── config/
│   │   │   └── env.ts                # Zod-validated environment variables
│   │   ├── db/
│   │   │   └── prisma.ts             # PrismaClient singleton + graceful shutdown
│   │   ├── errors/
│   │   │   └── app-error.ts          # Typed AppError subclasses
│   │   ├── middleware/
│   │   │   ├── authenticate.ts       # JWT verification -> req.user
│   │   │   ├── require-role.ts       # RBAC guard
│   │   │   ├── validate.ts           # Zod request validation middleware
│   │   │   └── error-handler.ts      # Centralized Express error mapper
│   │   ├── modules/
│   │   │   ├── health/
│   │   │   │   └── health.routes.ts
│   │   │   ├── auth/
│   │   │   │   ├── auth.schemas.ts
│   │   │   │   ├── auth.service.ts
│   │   │   │   ├── auth.controller.ts
│   │   │   │   ├── auth.routes.ts
│   │   │   │   └── password.ts
│   │   │   ├── events/
│   │   │   │   ├── events.schemas.ts
│   │   │   │   ├── events.service.ts
│   │   │   │   ├── events.controller.ts
│   │   │   │   └── events.routes.ts
│   │   │   └── bookings/
│   │   │       ├── bookings.schemas.ts
│   │   │       ├── bookings.service.ts
│   │   │       ├── bookings.controller.ts
│   │   │       └── bookings.routes.ts
│   │   └── types/
│   │       └── express.d.ts          # Typed req.user augmentation
│   └── tests/
│       ├── helpers/
│       │   ├── db.ts                 # Real PostgreSQL test truncation/setup
│       │   └── factories.ts          # Test fixtures (users, events, tokens)
│       ├── unit/
│       └── integration/
└── frontend/
    ├── Dockerfile
    ├── package.json
    ├── tsconfig.json
    ├── vite.config.ts
    ├── index.html
    └── src/
        ├── main.tsx
        ├── App.tsx
        ├── api/
        │   ├── client.ts             # Typed fetch wrapper + auth header + ApiError
        │   ├── auth.ts
        │   ├── events.ts
        │   └── bookings.ts
        ├── context/
        │   └── AuthContext.tsx
        ├── components/
        │   ├── Navbar.tsx
        │   ├── ProtectedRoute.tsx
        │   ├── EventCard.tsx
        │   └── BookingForm.tsx
        ├── pages/
        │   ├── EventsPage.tsx
        │   ├── EventDetailPage.tsx
        │   ├── MyBookingsPage.tsx
        │   ├── AdminEventsPage.tsx
        │   ├── LoginPage.tsx
        │   └── RegisterPage.tsx
        ├── types/
        │   └── api.ts
        └── test/
            └── setup.ts
```

---

## 16. Important Architectural Decisions & Trade-offs

1. **Pessimistic Row Locking (`FOR UPDATE`) vs. Optimistic Concurrency Control (`version` column) vs. `SERIALIZABLE`:**
   - *Chosen:* `READ COMMITTED` + `SELECT ... FOR UPDATE` on `events` (and `bookings` on cancel).
   - *Trade-off:* Slightly holds a row lock for a few milliseconds during a single booking transaction, in exchange for **zero retry complexity** and deterministic behavior under heavy flash-sale contention on one event.
2. **Prisma ORM + Targeted Raw SQL for `FOR UPDATE` & `CHECK` Constraints:**
   - *Chosen:* Use Prisma for type-safe queries, migrations, and schema modeling, plus `$queryRaw` inside `prisma.$transaction` specifically where PostgreSQL `SELECT ... FOR UPDATE` and DB clock (`NOW()`) are required, and SQL migrations for `CHECK` constraints.
   - *Trade-off:* Avoids abandoning type-safe ORM ergonomics while still using PostgreSQL's full concurrency and constraint primitives.
3. **Integer `priceCents` vs. `DECIMAL`:**
   - *Chosen:* Integer `priceCents` (`Int` in Prisma / `INTEGER` in Postgres).
   - *Trade-off:* Eliminates JS floating-point precision loss (`0.1 + 0.2 !== 0.3`) and `Decimal.js` serialization boilerplate across JSON and React. Assumes single-currency minor units (cents/paise).
4. **Short-lived Stateless JWT vs. Refresh Token / DB Session Table:**
   - *Chosen:* Single JWT access token (`1h` expiry) without refresh-token rotation.
   - *Trade-off:* Keeps auth focused and avoids unnecessary complexity (`Rule 15`), while noting that immediate token revocation on logout/ban would require a token denylist or refresh table in a future iteration.
5. **App / Server Separation (`app.ts` vs `server.ts`):**
   - *Chosen:* `createApp()` returns an Express instance without binding a port; `server.ts` calls `app.listen()`.
   - *Trade-off:* Supertest binds ephemeral ports cleanly in parallel/isolated integration tests without port conflicts.
