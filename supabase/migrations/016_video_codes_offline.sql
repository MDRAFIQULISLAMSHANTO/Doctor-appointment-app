-- 016 · Video visits, codes by SMS, and working offline.
-- Run after 015, in Supabase → SQL Editor. Safe to run more than once.
--
-- Every table here is for the server only: access rules are on with no rule
-- for the browser key, so nothing in them can be read or changed from outside.

begin;

-- ── 1. Video visits ────────────────────────────────────────────────────────
-- One row per video visit. The two browsers find each other through it; the
-- picture and sound go straight between them and are never stored.
create table if not exists video_calls (
  appointment_id  uuid primary key references appointments(id) on delete cascade,
  mode            text not null default 'video' check (mode in ('video', 'phone')),
  doctor_peer     text,
  doctor_seen_at  timestamptz,
  patient_peer    text,
  patient_seen_at timestamptz,
  offer           jsonb,
  answer          jsonb,
  link_sent_at    timestamptz,
  updated_at      timestamptz not null default now()
);

-- ── 2. Codes sent by SMS ───────────────────────────────────────────────────
-- Only a hash of each code is kept. A code works once, for 10 minutes.
create table if not exists phone_codes (
  id          uuid primary key default gen_random_uuid(),
  phone       text not null,
  purpose     text not null,
  code_hash   text not null,
  attempts    integer not null default 0,
  ip_hash     text,
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null,
  used_at     timestamptz
);
create index if not exists phone_codes_phone on phone_codes (phone, purpose, created_at desc);
create index if not exists phone_codes_ip on phone_codes (ip_hash, created_at desc);

-- The evening-before message goes out once per booked day, even if the
-- booking is moved to another day afterwards.
alter table appointments add column if not exists reminded_for date;

-- ── 3. Working offline ─────────────────────────────────────────────────────
-- Everything a device sends carries its own number (ref), so sending it again
-- after a lost connection never adds a visit or a payment twice.
create table if not exists device_changes (
  doctor_id  uuid not null references doctors(id) on delete cascade,
  ref        text not null,
  result     jsonb,
  created_at timestamptz not null default now(),
  primary key (doctor_id, ref)
);
create index if not exists device_changes_age on device_changes (created_at);

-- Two answers for the same thing, until someone chooses the right one.
create table if not exists sync_conflicts (
  id             uuid primary key default gen_random_uuid(),
  doctor_id      uuid not null references doctors(id) on delete cascade,
  appointment_id uuid not null references appointments(id) on delete cascade,
  kind           text not null check (kind in ('payment', 'prescription')),
  first          jsonb not null,
  second         jsonb not null,
  created_at     timestamptz not null default now(),
  resolved_at    timestamptz,
  resolved_by    text,
  kept           text
);
create index if not exists sync_conflicts_open on sync_conflicts (doctor_id) where resolved_at is null;

-- What an assistant saved offline and sent after the doctor removed them.
create table if not exists held_changes (
  id          uuid primary key default gen_random_uuid(),
  doctor_id   uuid not null references doctors(id) on delete cascade,
  staff_name  text not null,
  ref         text not null,
  change      jsonb not null,
  created_at  timestamptz not null default now(),
  resolved_at timestamptz,
  kept        boolean,
  unique (doctor_id, ref)
);
create index if not exists held_changes_open on held_changes (doctor_id) where resolved_at is null;

-- Which screens are open at the chamber, to notice one that lost its internet.
create table if not exists chamber_devices (
  doctor_id uuid not null references doctors(id) on delete cascade,
  device    text not null,
  name      text not null,
  is_doctor boolean not null default false,
  seen_at   timestamptz not null default now(),
  open      boolean not null default true,
  primary key (doctor_id, device)
);

do $$
declare
  t text;
begin
  foreach t in array array['video_calls', 'phone_codes', 'device_changes', 'sync_conflicts', 'held_changes', 'chamber_devices'] loop
    execute format('alter table %I enable row level security', t);
    if exists (select 1 from pg_roles where rolname = 'anon') then
      execute format('revoke all on %I from anon, authenticated', t);
    end if;
  end loop;
end $$;

commit;
