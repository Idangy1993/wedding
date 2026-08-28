-- CreateEnum
CREATE TYPE "ImportSource" AS ENUM ('VCF', 'GOOGLE_CSV', 'OUTLOOK_CSV', 'MANUAL');

-- CreateEnum
CREATE TYPE "PipelineStatus" AS ENUM ('INBOX', 'INVITE', 'MAYBE', 'EXCLUDE');

-- CreateEnum
CREATE TYPE "RsvpStatus" AS ENUM ('NOT_SENT', 'PENDING', 'ATTENDING', 'DECLINED', 'MAYBE');

-- CreateEnum
CREATE TYPE "ArrivalStatus" AS ENUM ('NONE', 'EXPECTED', 'CHECKED_IN', 'NO_SHOW');

-- CreateEnum
CREATE TYPE "GuestSide" AS ENUM ('PARTNER_A', 'PARTNER_B', 'SHARED', 'VENDOR');

-- CreateEnum
CREATE TYPE "MealKind" AS ENUM ('MEAT', 'FISH', 'VEGETARIAN', 'VEGAN', 'KIDS', 'OTHER');

-- CreateEnum
CREATE TYPE "MessageChannel" AS ENUM ('SMS', 'WHATSAPP', 'EMAIL');

-- CreateEnum
CREATE TYPE "DispatchStatus" AS ENUM ('QUEUED', 'SENT', 'DELIVERED', 'FAILED');

-- CreateEnum
CREATE TYPE "TagKind" AS ENUM ('SYSTEM', 'CUSTOM');

-- CreateEnum
CREATE TYPE "TableShape" AS ENUM ('ROUND', 'RECTANGLE', 'CUSTOM');

-- CreateEnum
CREATE TYPE "CheckInMethod" AS ENUM ('QR', 'MANUAL');

-- CreateEnum
CREATE TYPE "TaskStatus" AS ENUM ('TODO', 'IN_PROGRESS', 'DONE');

-- CreateTable
CREATE TABLE "weddings" (
    "id" UUID NOT NULL,
    "owner_id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "partner_a_name" TEXT NOT NULL,
    "partner_b_name" TEXT NOT NULL,
    "event_at" TIMESTAMP(3) NOT NULL,
    "timezone" TEXT NOT NULL DEFAULT 'Asia/Jerusalem',
    "venue_name" TEXT,
    "venue_address" TEXT,
    "venue_lat" DOUBLE PRECISION,
    "venue_lng" DOUBLE PRECISION,
    "locale" TEXT NOT NULL DEFAULT 'he',
    "currency" TEXT NOT NULL DEFAULT 'ILS',
    "venue_capacity" INTEGER,
    "budget_per_guest" DECIMAL(10,2),
    "total_budget" DECIMAL(12,2),
    "theme_json" JSONB,
    "calendar_title" TEXT,
    "calendar_description" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "weddings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "contact_imports" (
    "id" UUID NOT NULL,
    "wedding_id" UUID NOT NULL,
    "source" "ImportSource" NOT NULL,
    "filename" TEXT NOT NULL,
    "file_hash" TEXT NOT NULL,
    "row_count" INTEGER NOT NULL DEFAULT 0,
    "created_count" INTEGER NOT NULL DEFAULT 0,
    "duplicate_count" INTEGER NOT NULL DEFAULT 0,
    "error_count" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "contact_imports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "contacts" (
    "id" UUID NOT NULL,
    "wedding_id" UUID NOT NULL,
    "import_id" UUID,
    "full_name" TEXT NOT NULL,
    "given_name" TEXT,
    "family_name" TEXT,
    "organization" TEXT,
    "note" TEXT,
    "emails" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "phones_original" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "phones_e164" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "heuristic_tags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "fingerprint" TEXT NOT NULL,
    "pipeline_status" "PipelineStatus" NOT NULL DEFAULT 'INBOX',
    "raw_json" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "contacts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "households" (
    "id" UUID NOT NULL,
    "wedding_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "allocated_seats" INTEGER NOT NULL DEFAULT 1,
    "address" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "households_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "guests" (
    "id" UUID NOT NULL,
    "wedding_id" UUID NOT NULL,
    "contact_id" UUID,
    "household_id" UUID,
    "table_id" UUID,
    "display_name" TEXT NOT NULL,
    "given_name" TEXT,
    "family_name" TEXT,
    "phone_e164" TEXT,
    "email" TEXT,
    "side" "GuestSide" NOT NULL DEFAULT 'SHARED',
    "allocated_seats" INTEGER NOT NULL DEFAULT 1,
    "plus_ones_allowed" INTEGER NOT NULL DEFAULT 0,
    "pipeline_status" "PipelineStatus" NOT NULL DEFAULT 'INVITE',
    "rsvp_status" "RsvpStatus" NOT NULL DEFAULT 'NOT_SENT',
    "arrival_status" "ArrivalStatus" NOT NULL DEFAULT 'NONE',
    "rsvp_token" TEXT NOT NULL,
    "dietary_notes" TEXT,
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "guests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tags" (
    "id" UUID NOT NULL,
    "wedding_id" UUID NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "color" TEXT NOT NULL,
    "kind" "TagKind" NOT NULL DEFAULT 'CUSTOM',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tags_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "guest_tags" (
    "guest_id" UUID NOT NULL,
    "tag_id" UUID NOT NULL,

    CONSTRAINT "guest_tags_pkey" PRIMARY KEY ("guest_id","tag_id")
);

-- CreateTable
CREATE TABLE "meal_options" (
    "id" UUID NOT NULL,
    "wedding_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "kind" "MealKind" NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "meal_options_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rsvp_responses" (
    "id" UUID NOT NULL,
    "guest_id" UUID NOT NULL,
    "attending" BOOLEAN NOT NULL,
    "headcount" INTEGER NOT NULL,
    "message" TEXT,
    "user_agent" TEXT,
    "responded_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "rsvp_responses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "meal_selections" (
    "id" UUID NOT NULL,
    "rsvp_response_id" UUID NOT NULL,
    "meal_option_id" UUID NOT NULL,
    "quantity" INTEGER NOT NULL,
    "guest_label" TEXT,

    CONSTRAINT "meal_selections_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tables" (
    "id" UUID NOT NULL,
    "wedding_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "capacity" INTEGER NOT NULL,
    "shape" "TableShape" NOT NULL DEFAULT 'ROUND',
    "pos_x" DOUBLE PRECISION,
    "pos_y" DOUBLE PRECISION,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tables_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "seat_assignments" (
    "id" UUID NOT NULL,
    "table_id" UUID NOT NULL,
    "guest_id" UUID NOT NULL,
    "seat_index" INTEGER,

    CONSTRAINT "seat_assignments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "message_templates" (
    "id" UUID NOT NULL,
    "wedding_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "channel" "MessageChannel" NOT NULL,
    "body" TEXT NOT NULL,
    "is_default" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "message_templates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "dispatch_logs" (
    "id" UUID NOT NULL,
    "wedding_id" UUID NOT NULL,
    "guest_id" UUID NOT NULL,
    "template_id" UUID,
    "channel" "MessageChannel" NOT NULL,
    "to_address" TEXT NOT NULL,
    "body_rendered" TEXT NOT NULL,
    "status" "DispatchStatus" NOT NULL,
    "provider_message_id" TEXT,
    "error" TEXT,
    "sent_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "dispatch_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "check_in_events" (
    "id" UUID NOT NULL,
    "guest_id" UUID NOT NULL,
    "checked_in_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "method" "CheckInMethod" NOT NULL DEFAULT 'MANUAL',
    "notes" TEXT,

    CONSTRAINT "check_in_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "planning_tasks" (
    "id" UUID NOT NULL,
    "wedding_id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "status" "TaskStatus" NOT NULL DEFAULT 'TODO',
    "due_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "planning_tasks_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "weddings_owner_id_idx" ON "weddings"("owner_id");

-- CreateIndex
CREATE INDEX "contact_imports_wedding_id_idx" ON "contact_imports"("wedding_id");

-- CreateIndex
CREATE INDEX "contacts_wedding_id_pipeline_status_idx" ON "contacts"("wedding_id", "pipeline_status");

-- CreateIndex
CREATE UNIQUE INDEX "contacts_wedding_id_fingerprint_key" ON "contacts"("wedding_id", "fingerprint");

-- CreateIndex
CREATE INDEX "households_wedding_id_idx" ON "households"("wedding_id");

-- CreateIndex
CREATE UNIQUE INDEX "guests_contact_id_key" ON "guests"("contact_id");

-- CreateIndex
CREATE UNIQUE INDEX "guests_rsvp_token_key" ON "guests"("rsvp_token");

-- CreateIndex
CREATE INDEX "guests_wedding_id_pipeline_status_idx" ON "guests"("wedding_id", "pipeline_status");

-- CreateIndex
CREATE INDEX "guests_wedding_id_rsvp_status_idx" ON "guests"("wedding_id", "rsvp_status");

-- CreateIndex
CREATE INDEX "guests_phone_e164_idx" ON "guests"("phone_e164");

-- CreateIndex
CREATE UNIQUE INDEX "tags_wedding_id_slug_key" ON "tags"("wedding_id", "slug");

-- CreateIndex
CREATE INDEX "meal_options_wedding_id_idx" ON "meal_options"("wedding_id");

-- CreateIndex
CREATE INDEX "rsvp_responses_guest_id_idx" ON "rsvp_responses"("guest_id");

-- CreateIndex
CREATE INDEX "meal_selections_rsvp_response_id_idx" ON "meal_selections"("rsvp_response_id");

-- CreateIndex
CREATE INDEX "tables_wedding_id_idx" ON "tables"("wedding_id");

-- CreateIndex
CREATE UNIQUE INDEX "seat_assignments_guest_id_key" ON "seat_assignments"("guest_id");

-- CreateIndex
CREATE INDEX "message_templates_wedding_id_idx" ON "message_templates"("wedding_id");

-- CreateIndex
CREATE INDEX "dispatch_logs_guest_id_idx" ON "dispatch_logs"("guest_id");

-- CreateIndex
CREATE INDEX "dispatch_logs_wedding_id_idx" ON "dispatch_logs"("wedding_id");

-- CreateIndex
CREATE INDEX "check_in_events_guest_id_idx" ON "check_in_events"("guest_id");

-- CreateIndex
CREATE INDEX "planning_tasks_wedding_id_idx" ON "planning_tasks"("wedding_id");

-- AddForeignKey
ALTER TABLE "contact_imports" ADD CONSTRAINT "contact_imports_wedding_id_fkey" FOREIGN KEY ("wedding_id") REFERENCES "weddings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contacts" ADD CONSTRAINT "contacts_wedding_id_fkey" FOREIGN KEY ("wedding_id") REFERENCES "weddings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contacts" ADD CONSTRAINT "contacts_import_id_fkey" FOREIGN KEY ("import_id") REFERENCES "contact_imports"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "households" ADD CONSTRAINT "households_wedding_id_fkey" FOREIGN KEY ("wedding_id") REFERENCES "weddings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "guests" ADD CONSTRAINT "guests_wedding_id_fkey" FOREIGN KEY ("wedding_id") REFERENCES "weddings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "guests" ADD CONSTRAINT "guests_contact_id_fkey" FOREIGN KEY ("contact_id") REFERENCES "contacts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "guests" ADD CONSTRAINT "guests_household_id_fkey" FOREIGN KEY ("household_id") REFERENCES "households"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "guests" ADD CONSTRAINT "guests_table_id_fkey" FOREIGN KEY ("table_id") REFERENCES "tables"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tags" ADD CONSTRAINT "tags_wedding_id_fkey" FOREIGN KEY ("wedding_id") REFERENCES "weddings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "guest_tags" ADD CONSTRAINT "guest_tags_guest_id_fkey" FOREIGN KEY ("guest_id") REFERENCES "guests"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "guest_tags" ADD CONSTRAINT "guest_tags_tag_id_fkey" FOREIGN KEY ("tag_id") REFERENCES "tags"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "meal_options" ADD CONSTRAINT "meal_options_wedding_id_fkey" FOREIGN KEY ("wedding_id") REFERENCES "weddings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rsvp_responses" ADD CONSTRAINT "rsvp_responses_guest_id_fkey" FOREIGN KEY ("guest_id") REFERENCES "guests"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "meal_selections" ADD CONSTRAINT "meal_selections_rsvp_response_id_fkey" FOREIGN KEY ("rsvp_response_id") REFERENCES "rsvp_responses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "meal_selections" ADD CONSTRAINT "meal_selections_meal_option_id_fkey" FOREIGN KEY ("meal_option_id") REFERENCES "meal_options"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tables" ADD CONSTRAINT "tables_wedding_id_fkey" FOREIGN KEY ("wedding_id") REFERENCES "weddings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "seat_assignments" ADD CONSTRAINT "seat_assignments_table_id_fkey" FOREIGN KEY ("table_id") REFERENCES "tables"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "seat_assignments" ADD CONSTRAINT "seat_assignments_guest_id_fkey" FOREIGN KEY ("guest_id") REFERENCES "guests"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "message_templates" ADD CONSTRAINT "message_templates_wedding_id_fkey" FOREIGN KEY ("wedding_id") REFERENCES "weddings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dispatch_logs" ADD CONSTRAINT "dispatch_logs_wedding_id_fkey" FOREIGN KEY ("wedding_id") REFERENCES "weddings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dispatch_logs" ADD CONSTRAINT "dispatch_logs_guest_id_fkey" FOREIGN KEY ("guest_id") REFERENCES "guests"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dispatch_logs" ADD CONSTRAINT "dispatch_logs_template_id_fkey" FOREIGN KEY ("template_id") REFERENCES "message_templates"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "check_in_events" ADD CONSTRAINT "check_in_events_guest_id_fkey" FOREIGN KEY ("guest_id") REFERENCES "guests"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "planning_tasks" ADD CONSTRAINT "planning_tasks_wedding_id_fkey" FOREIGN KEY ("wedding_id") REFERENCES "weddings"("id") ON DELETE CASCADE ON UPDATE CASCADE;
