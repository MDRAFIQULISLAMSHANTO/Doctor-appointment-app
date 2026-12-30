-- 014 · The patient account: health details the patient writes, the language
-- of their text messages, the day a booking was moved from, and cancelled
-- bookings they took off their list.
-- Run after 013, in Supabase → SQL Editor. Safe to run more than once.
-- Until it has run, the account works without these.

begin;

-- ── 1. What the patient tells us about their health ────────────────────────
-- Kept apart from what a clinic records (doctor_patients), so neither can
-- change the other. Doctors see it only for patients who booked them.
-- No access rules on purpose: only the server (service role) can read it.
create table if not exists patient_health (
  patient_id    uuid primary key references patients(id) on delete cascade,
  allergies     text,
  conditions    text,
  no_conditions boolean not null default false,
  updated_at    timestamptz not null default now(),
  constraint patient_health_conditions_check check (not (no_conditions and conditions is not null))
);
alter table patient_health enable row level security;

-- ── 2. Text-message language, and agreeing to keep health information ──────
alter table patients add column if not exists sms_language      text;
alter table patients add column if not exists health_consent_at timestamptz;
alter table patients drop constraint if exists patients_sms_language_check;
alter table patients add constraint patients_sms_language_check check (sms_language is null or sms_language in ('en', 'bn'));

-- ── 3. Bookings: moved from which day, and off the patient's list ──────────
alter table appointments add column if not exists moved_from        date;
alter table appointments add column if not exists hidden_by_patient boolean not null default false;

create or replace function appointments_note_move() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.date is distinct from old.date then
    new.moved_from := old.date;
  end if;
  return new;
end $$;

drop trigger if exists appointments_note_move on appointments;
create trigger appointments_note_move before update of date on appointments
  for each row execute function appointments_note_move();

commit;
