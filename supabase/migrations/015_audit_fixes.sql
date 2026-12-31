-- 015 · Fixes from the December 2026 audit.
-- Run after 014, in Supabase → SQL Editor. Safe to run more than once.

begin;

-- ── 1. No two people get the same serial ───────────────────────────────────
-- The app reads the last serial and adds one, so two bookings in the same
-- moment could both get it. This runs one at a time per doctor, day and
-- session, and gives the later one the next number.
create or replace function appointments_one_serial() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.serial_number is null then return new; end if;
  if tg_op = 'UPDATE' and new.date = old.date and new.session = old.session
     and new.serial_number is not distinct from old.serial_number then
    return new;
  end if;
  perform pg_advisory_xact_lock(hashtextextended(new.doctor_id::text || new.date::text || new.session::text, 0));
  if exists (
    select 1 from appointments a
    where a.doctor_id = new.doctor_id and a.date = new.date and a.session = new.session
      and a.serial_number = new.serial_number and a.id <> new.id
  ) then
    select max(a.serial_number) + 1 into new.serial_number from appointments a
    where a.doctor_id = new.doctor_id and a.date = new.date and a.session = new.session;
  end if;
  return new;
end $$;
drop trigger if exists appointments_one_serial on appointments;
create trigger appointments_one_serial before insert or update of date, session, serial_number on appointments
  for each row execute function appointments_one_serial();

-- ── 2. Records are written by the server only ──────────────────────────────
-- With only the browser key, a doctor could add a prescription to another
-- clinic's patient, delete one without a trace, or change a fee with no reason
-- kept. The new workspace writes everything through the server.
revoke insert, update, delete on prescriptions, appointments, booked_slots, patients, doctor_patients from anon, authenticated;

-- ── 3. Removing a login never removes medical records ──────────────────────
-- Deleting a patient's login used to delete their visits and prescriptions at
-- every clinic. Now the record stays, without a login. A doctor's login can't
-- be deleted while the doctor's records exist.
alter table patients drop constraint if exists patients_user_id_fkey;
alter table patients add constraint patients_user_id_fkey foreign key (user_id) references auth.users(id) on delete set null;
alter table doctors drop constraint if exists doctors_user_id_fkey;
alter table doctors add constraint doctors_user_id_fkey foreign key (user_id) references auth.users(id) on delete restrict;

commit;
