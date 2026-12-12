# Test & Quality Verification Report

**Execution Date:** 2026-12-12  
**Database Target (Backend Integration/E2E):** Dedicated PostgreSQL 18.7 (`event_booking_test`) with Prisma migrations & `CHECK` constraints applied  
**Overall Result:** **94 / 94 tests passed** across **23 / 23 test files**, with zero lint, TypeScript, or production build errors.

---

## Summary Matrix

| Suite / Check | Command | Result | Count / Output |
| :--- | :--- | :--- | :--- |
| Backend Unit & Integration Tests | `npm test` (`vitest run`) | **Passed** | `14/14` files, `71/71` tests (`199.80s`) |
| Backend ESLint | `npm run lint` | **Passed** | `0` errors |
| Backend TypeScript | `npm run typecheck` | **Passed** | `0` errors |
| Backend Production Build | `npm run build` | **Passed** | Compiled `dist/` cleanly |
| Frontend Component & Unit Tests | `npm test` (`vitest run`) | **Passed** | `9/9` files, `23/23` tests (`24.74s`) |
| Frontend ESLint | `npm run lint` | **Passed** | `0` errors |
| Frontend TypeScript | `npm run typecheck` | **Passed** | `0` errors |
| Frontend Production Build | `npm run build` | **Passed** | `dist/index.html`, CSS (`25.25 kB`), JS (`487.40 kB`) |

---

## 1. Backend Unit Tests (8 Files, 34 Tests)

| Test File | Tests Passed | Coverage Highlights |
| :--- | :---: | :--- |
| `tests/unit/app-error.test.ts` | 1 | Typed `AppError` hierarchy (`400`, `401`, `403`, `404`, `409`) |
| `tests/unit/env.test.ts` | 5 | Zod env validation, numeric coercion, PostgreSQL URL check, `JWT_SECRET` length, `JWT_EXPIRES_IN` format |
| `tests/unit/error-handler.test.ts` | 7 | `AppError` formatting, malformed JSON (`400`), Prisma `P2002`/`P2025`, Postgres `23001`/`23514` mapping, `500` masking |
| `tests/unit/auth-schemas.test.ts` | 5 | Email trimming/lowercasing, password complexity, `role: "ADMIN"` rejection, login schema |
| `tests/unit/password-jwt.test.ts` | 4 | `bcrypt` hash/verify, HS256 JWT signing/verification, `INVALID_TOKEN`, `TOKEN_EXPIRED` |
| `tests/unit/auth-middleware.test.ts` | 3 | Missing/non-Bearer header, invalid/expired token `401` codes, `requireRole('ADMIN')` |
| `tests/unit/events-schemas.test.ts` | 6 | Code normalization, future date validation, `availableSeats` rejection on `PUT`, positive seats, search ranges, blank query coercion |
| `tests/unit/bookings-schemas.test.ts` | 3 | Positive integer quantity bounds, rejecting `0`/negative/decimal/over-limit, UUID param validation |

---

## 2. Backend Integration & E2E Tests (Real PostgreSQL — 6 Files, 37 Tests)

| Test File | Tests Passed | Execution Time | Coverage Highlights |
| :--- | :---: | :---: | :--- |
| `tests/integration/health.test.ts` | 2 | `4.38s` | `GET /api/health` (`SELECT 1`), `404` JSON envelope on unknown routes |
| `tests/integration/db-constraints.test.ts` | 4 | `11.02s` | Unique email & lowercase check, unique uppercase code & enums, non-negative/bounded `available_seats`, FK checks, positive quantity, exact `total_price_cents`, `ON DELETE RESTRICT` (`23001`) |
| `tests/integration/auth.test.ts` | 7 | `8.36s` | Registration (`USER` forced), case-insensitive duplicate email (`409`), weak password & role escalation (`400`), login & uniform `401`, `/api/auth/me` invalid/expired JWTs |
| `tests/integration/events.test.ts` | 10 | `48.40s` | Admin RBAC (`401`/`403`), duplicate codes on create & update, invalid/past dates, `add-seats` preserving booked count, pagination/sorting, multi-filter search, deletion protection (`EVENT_HAS_CONFIRMED_BOOKINGS`), soft-cancel & started-event update blocking |
| `tests/integration/bookings.test.ts` | 13 | `88.22s` | Single/multi/exact-remaining booking, unauthenticated/invalid/sold-out/past/cancelled rejections, concurrent last-seat race (`Promise.all`), concurrent `addSeats` + `book`, historical price snapshot preservation, booking rollback on FK failure, owner-only cancellation, double-cancel & concurrent cancellation protection, post-start cancellation block, cancellation rollback |
| `tests/integration/e2e-flow.test.ts` | 1 | `26.88s` | Full HTTP + PostgreSQL lifecycle: seed admin, register user, create event, search with blank filters, book tickets, update price & add seats, verify historical price in `GET /api/bookings/me`, cancel booking & verify seat restoration, soft-cancel event & block subsequent booking |

---

## 3. Frontend Component & Utility Tests (9 Files, 23 Tests)

| Test File | Tests Passed | Coverage Highlights |
| :--- | :---: | :--- |
| `src/api/client.test.ts` | 2 | `buildApiUrl` relative proxy path fallback & `VITE_API_BASE_URL` trailing-slash normalization |
| `src/utils/format.test.ts` | 2 | Currency formatting (`Free`, `$49.99`) and local-timezone date boundary conversion |
| `src/components/EventForm.test.tsx` | 3 | Create code uppercasing & USD-to-cents conversion, edit-mode `totalSeats` lock & unchanged date handling, `aria-invalid` attributes |
| `src/pages/LoginPage.test.tsx` | 3 | Form validation, successful login redirect, backend `INVALID_CREDENTIALS` banner |
| `src/pages/RegisterPage.test.tsx` | 2 | Weak password rejection, successful registration, duplicate email `409` banner |
| `src/pages/EventsPage.test.tsx` | 3 | Event cards & seat badges, combined search/category/price filtering & empty-state reset, pagination |
| `src/pages/EventDetailPage.test.tsx` | 3 | Live subtotal & confirmation receipt (`quantity` + total), disabled states when sold out/started, backend `409 INSUFFICIENT_SEATS` error handling |
| `src/pages/MyBookingsPage.test.tsx` | 2 | Separate Active & Cancelled booking sections, cancellation flow, backend cancellation error banner |
| `src/pages/AdminPages.test.tsx` | 3 | Hiding Admin nav & blocking `USER` on `/admin`, `ADMIN` `addSeats` + delete conflict (`409`), soft-cancelling published events |
