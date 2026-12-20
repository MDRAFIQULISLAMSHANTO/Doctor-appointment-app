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
alter table patients add column if not exists claim_code text;
update patients
set claim_code = upper(substr(md5(random()::text || clock_timestamp()::text || id::text), 1, 8))
where claim_code is null;
alter table patients alter column claim_code set default upper(substr(md5(random()::text || clock_timestamp()::text), 1, 8));
alter table patients add column if not exists managed_by uuid references auth.users(id) on delete set null;
create index if not exists patients_managed_by_idx on patients (managed_by);
-- One portal account per phone number.
create unique index if not exists patients_one_account_per_phone on patients (phone) where user_id is not null;

commit;
