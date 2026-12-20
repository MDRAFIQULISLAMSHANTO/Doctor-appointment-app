-- 011 · Bangladesh medicine list, per-doctor AI assistant settings, and
-- patient-portal claim codes.
-- Run after 010, in Supabase → SQL Editor. Safe to run more than once.
-- Until it has run, the app keeps the short built-in medicine list, hides the
-- AI assistant, and the portal cannot add records by code.

begin;

-- ── 1. Medicine list (brand, generic, strength, form, company) ─────────────
-- Filled by the monthly import (/api/cron/medicines) from the CSV you choose
-- (MEDICINES_CSV_URL). Read only through the server.
create extension if not exists pg_trgm;

create table if not exists medicines (
  id          bigint generated always as identity primary key,
  key         text not null unique,          -- brand|strength|form|company, lower-case: one row per product
  brand       text not null,
  generic     text,
  strength    text,
  form        text,                          -- Tablet, Capsule, Syrup, Injection…
  company     text,
  active      boolean not null default true, -- false when it drops out of the latest import
  updated_at  timestamptz not null default now()
);
create index if not exists medicines_brand_trgm on medicines using gin (lower(brand) gin_trgm_ops);
create index if not exists medicines_generic_trgm on medicines using gin (lower(generic) gin_trgm_ops);
alter table medicines enable row level security;

-- ── 2. AI assistant settings, one row per doctor ───────────────────────────
-- API keys are encrypted by the app before they are stored and are never sent
-- back to a browser. No access rules: read and written only by the server.
create table if not exists doctor_ai_settings (
  doctor_id          uuid primary key references doctors(id) on delete cascade,
  enabled            boolean not null default true,
  main_provider      text check (main_provider in ('gemini', 'anthropic', 'openai')),
  main_model         text,
  main_base_url      text,
  main_key           text,
  fallback_provider  text check (fallback_provider in ('gemini', 'anthropic', 'openai')),
  fallback_model     text,
  fallback_base_url  text,
  fallback_key       text,
  updated_at         timestamptz not null default now()
);
alter table doctor_ai_settings enable row level security;

-- ── 3. Patient portal: claiming records with proof ─────────────────────────
-- A portal account never gets a clinic's records from a typed phone number.
-- The clinic that created a record prints its portal code on the prescription;
-- the patient adds the record (their own or a family member's) with the
-- Patient ID + that code. Claimed family records point at the account.
-- Codes come from gen_random_uuid(), which is cryptographically random. Codes
-- from an earlier copy of this file were shorter, so they are replaced.
alter table patients add column if not exists claim_code text;
alter table patients alter column claim_code set default upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10));
update patients
set claim_code = upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10))
where claim_code is null or length(claim_code) < 10;
alter table patients add column if not exists managed_by uuid references auth.users(id) on delete set null;
create index if not exists patients_managed_by_idx on patients (managed_by);

-- Once a person has their own login, nobody else manages their record.
create or replace function clear_manager_on_own_login() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.user_id is not null then
    new.managed_by := null;
  end if;
  return new;
end $$;
drop trigger if exists patients_clear_manager on patients;
create trigger patients_clear_manager before insert or update on patients
  for each row execute function clear_manager_on_own_login();
update patients set managed_by = null where user_id is not null and managed_by is not null;

-- Every wrong try at a portal code, so guessing can be limited per account.
-- Rows older than a day are deleted by the app. Server only.
create table if not exists portal_claim_attempts (
  id            bigint generated always as identity primary key,
  user_id       uuid not null,
  patient_code  text not null,
  created_at    timestamptz not null default now()
);
create index if not exists portal_claim_attempts_user_idx on portal_claim_attempts (user_id, created_at);
alter table portal_claim_attempts enable row level security;

-- One portal account per phone number.
create unique index if not exists patients_one_account_per_phone on patients (phone) where user_id is not null;

-- ── 4. Bookings and patient details are written by the server only ──────────
-- These let a signed-in patient write straight to the tables, past the checks
-- for free times and allowed fields. The app no longer uses them.
drop policy if exists "patient_update_own" on patients;
drop policy if exists "patient_insert_own" on patients;
drop policy if exists "patient_insert_appointment" on appointments;

commit;
