# Proposed GitHub Actions CI/CD Workflow

`.github/workflows/ci.yml` is not yet configured in this repository. Below is the proposed workflow covering PostgreSQL, backend unit/integration/E2E tests, frontend component tests, ESLint, TypeScript checks, and production builds.

```yaml
name: CI

on:
  push:
    branches: [main]
  pull_request:
    branches: [main]

jobs:
  backend:
    name: Backend Lint, Typecheck, Build & Tests (PostgreSQL)
    runs-on: ubuntu-latest

    services:
      postgres:
        image: postgres:17-alpine
        env:
          POSTGRES_USER: postgres
          POSTGRES_PASSWORD: postgres_ci_password
          POSTGRES_DB: event_booking_test
        ports:
          - 5432:5432
        options: >-
          --health-cmd="pg_isready -U postgres -d event_booking_test"
          --health-interval=5s
          --health-timeout=5s
          --health-retries=10

    defaults:
      run:
        working-directory: backend

    env:
      NODE_ENV: test
      PORT: 4001
      DATABASE_URL: postgresql://postgres:postgres_ci_password@localhost:5432/event_booking_test?schema=public
      JWT_SECRET: ci-test-jwt-secret-must-be-at-least-32-characters
      JWT_EXPIRES_IN: 1h
      BCRYPT_SALT_ROUNDS: 4
      CORS_ORIGIN: http://localhost:5173
      MAX_TICKETS_PER_BOOKING: 10

    steps:
      - uses: actions/checkout@v4

      - uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: npm
          cache-dependency-path: backend/package-lock.json

      - run: npm ci
      - run: npx prisma generate
      - run: npx prisma migrate deploy
      - run: npm run lint
      - run: npm run typecheck
      - run: npm run build
      - run: npm test

  frontend:
    name: Frontend Lint, Typecheck, Build & Component Tests
    runs-on: ubuntu-latest

    defaults:
      run:
        working-directory: frontend

    steps:
      - uses: actions/checkout@v4

      - uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: npm
          cache-dependency-path: frontend/package-lock.json

      - run: npm ci
      - run: npm run lint
      - run: npm run typecheck
      - run: npm test
      - run: npm run build
```
