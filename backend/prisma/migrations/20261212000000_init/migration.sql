-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('USER', 'ADMIN');

-- CreateEnum
CREATE TYPE "EventCategory" AS ENUM ('CONFERENCE', 'CONCERT', 'WORKSHOP', 'SPORTS', 'THEATER', 'OTHER');

-- CreateEnum
CREATE TYPE "EventStatus" AS ENUM ('PUBLISHED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "BookingStatus" AS ENUM ('CONFIRMED', 'CANCELLED');

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "role" "UserRole" NOT NULL DEFAULT 'USER',
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "events" (
    "id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "venue" TEXT NOT NULL,
    "category" "EventCategory" NOT NULL DEFAULT 'OTHER',
    "starts_at" TIMESTAMPTZ NOT NULL,
    "total_seats" INTEGER NOT NULL,
    "available_seats" INTEGER NOT NULL,
    "price_cents" INTEGER NOT NULL,
    "status" "EventStatus" NOT NULL DEFAULT 'PUBLISHED',
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "bookings" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "event_id" UUID NOT NULL,
    "quantity" INTEGER NOT NULL,
    "unit_price_cents" INTEGER NOT NULL,
    "total_price_cents" INTEGER NOT NULL,
    "status" "BookingStatus" NOT NULL DEFAULT 'CONFIRMED',
    "cancelled_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "bookings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "events_code_key" ON "events"("code");

-- CreateIndex
CREATE INDEX "events_status_starts_at_idx" ON "events"("status", "starts_at");

-- CreateIndex
CREATE INDEX "events_category_starts_at_idx" ON "events"("category", "starts_at");

-- CreateIndex
CREATE INDEX "bookings_user_id_created_at_idx" ON "bookings"("user_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "bookings_event_id_status_idx" ON "bookings"("event_id", "status");

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "events"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Database-level CHECK constraints
ALTER TABLE "users"
  ADD CONSTRAINT "users_email_lowercase_chk"
  CHECK ("email" = LOWER(BTRIM("email")) AND CHAR_LENGTH("email") > 0);

ALTER TABLE "events"
  ADD CONSTRAINT "events_code_uppercase_chk"
  CHECK ("code" = UPPER(BTRIM("code")) AND CHAR_LENGTH("code") >= 3),
  ADD CONSTRAINT "events_total_seats_positive_chk"
  CHECK ("total_seats" > 0),
  ADD CONSTRAINT "events_available_seats_range_chk"
  CHECK ("available_seats" >= 0 AND "available_seats" <= "total_seats"),
  ADD CONSTRAINT "events_price_cents_non_negative_chk"
  CHECK ("price_cents" >= 0);

ALTER TABLE "bookings"
  ADD CONSTRAINT "bookings_quantity_positive_chk"
  CHECK ("quantity" > 0),
  ADD CONSTRAINT "bookings_unit_price_non_negative_chk"
  CHECK ("unit_price_cents" >= 0),
  ADD CONSTRAINT "bookings_total_price_exact_chk"
  CHECK ("total_price_cents" = "unit_price_cents" * "quantity"),
  ADD CONSTRAINT "bookings_cancelled_at_consistency_chk"
  CHECK (
    ("status" = 'CONFIRMED' AND "cancelled_at" IS NULL) OR
    ("status" = 'CANCELLED' AND "cancelled_at" IS NOT NULL)
  );
