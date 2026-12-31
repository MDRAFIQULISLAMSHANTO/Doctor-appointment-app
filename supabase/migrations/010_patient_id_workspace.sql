-- 010 · Patient ID + barcode, every visit linked to a patient, one-screen
-- consultation fields, and access-rule fixes.
-- Safe to run more than once. Run it in Supabase → SQL Editor. Until it has run,
-- doctors keep the classic dashboard; the new workspace switches on by itself after.

begin;

-- ── 1. Patient ID (printed as a barcode on every prescription) ─────────────
create sequence if not exists patient_code_seq start 100001;

alter table patients add column if not exists patient_code text;

-- Give existing patients an ID in the order they joined.
with ordered as (
  select id from patients where patient_code is null order by created_at, id
)
update patients p
set patient_code = 'P' || nextval('patient_code_seq')::text
from ordered o
where p.id = o.id;

alter table patients alter column patient_code set default ('P' || nextval('patient_code_seq')::text);
alter table patients alter column patient_code set not null;
create unique index if not exists patients_patient_code_key on patients (patient_code);
create index if not exists patients_name_idx on patients (lower(name));

-- ── 1b. Each clinic keeps its own copy of a patient's details ──────────────
-- One person = one patient record (shared by phone, Patient ID and portal
-- login). What a clinic writes about them lives on its doctor_patients row,
-- so one clinic never sees or changes what another clinic or the patient wrote.
alter table doctor_patients add column if not exists name text;
alter table doctor_patients add column if not exists age integer;
alter table doctor_patients add column if not exists gender text;
alter table doctor_patients add column if not exists allergies text;
alter table doctor_patients add column if not exists blood_group text;

-- ── 1c. One phone can hold several family members ─────────────────────────
-- A mother and her son often share a number. Each is their own patient (own
-- Patient ID and records); the phone is contact, not identity. The portal
-- account for a number sees everyone on it.
alter table patients drop constraint if exists patients_phone_key;
drop index if exists patients_phone_key;
create index if not exists patients_phone_idx on patients (phone);

create or replace function norm_name(n text) returns text
language sql immutable as $$
  select lower(regexp_replace(trim(coalesce(n, '')), '\s+', ' ', 'g'))
$$;

-- ── 2. Guests become real patients, so every prescription has a patient ────
-- One patient per phone + name: a guest joins an existing patient only when
-- both match, otherwise they are a new person on that number. Records inside an
-- online account never match: nobody proved that number is theirs, so matching
-- would show a clinic's visit to whoever signed up with it. (managed_by comes
-- with 011, so it is read through to_jsonb, which is empty before then.)
insert into patients (phone, name, age, gender, has_portal_access, created_by_doctor_id)
select distinct on (g.clean_phone, norm_name(g.label))
  g.clean_phone,
  g.label,
  g.guest_age,
  case when lower(g.guest_gender) in ('male', 'female', 'other') then lower(g.guest_gender) end,
  false,
  g.doctor_id
from (
  select a.*,
    regexp_replace(coalesce(a.guest_phone, ''), '\D', '', 'g') as clean_phone,
    coalesce(nullif(trim(a.guest_name), ''), 'Patient') as label
  from appointments a
  where a.patient_id is null
) g
where length(g.clean_phone) >= 6
  and not exists (
    select 1 from patients p
    where p.phone = g.clean_phone and norm_name(p.name) = norm_name(g.label)
      and p.user_id is null and to_jsonb(p) ->> 'managed_by' is null
  )
order by g.clean_phone, norm_name(g.label), g.created_at desc;

update appointments a
set patient_id = (
  select p.id from patients p
  where p.phone = regexp_replace(coalesce(a.guest_phone, ''), '\D', '', 'g')
    and norm_name(p.name) = norm_name(coalesce(nullif(trim(a.guest_name), ''), 'Patient'))
    and p.user_id is null and to_jsonb(p) ->> 'managed_by' is null
  order by p.created_at
  limit 1
)
where a.patient_id is null
  and length(regexp_replace(coalesce(a.guest_phone, ''), '\D', '', 'g')) >= 6;

insert into doctor_patients (doctor_id, patient_id, first_visit)
select doctor_id, patient_id, min(created_at)
from appointments
where patient_id is not null
group by doctor_id, patient_id
on conflict (doctor_id, patient_id) do nothing;

-- A clinic that only knew someone from guest bookings keeps the details typed
-- at booking, not the profile another clinic or the patient wrote.
update doctor_patients dp
set name = g.name, age = g.age, gender = g.gender
from (
  select distinct on (doctor_id, patient_id)
    doctor_id, patient_id,
    coalesce(nullif(trim(guest_name), ''), 'Patient') as name,
    guest_age as age,
    case when lower(guest_gender) in ('male', 'female', 'other') then lower(guest_gender) end as gender
  from appointments
  where patient_id is not null and guest_phone is not null
  order by doctor_id, patient_id, created_at desc
) g
where dp.doctor_id = g.doctor_id
  and dp.patient_id = g.patient_id
  and dp.name is null
  and not exists (
    select 1 from appointments a
    where a.doctor_id = dp.doctor_id and a.patient_id = dp.patient_id and a.guest_phone is null
  );

-- Where a clinic has no copy, it sees the patient's own profile only if the
-- link says so: patients who booked the doctor themselves, and links made
-- before this update. Set once, when the column is first added, so running
-- this file again never opens up links made later.
do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'doctor_patients' and column_name = 'shares_profile'
  ) then
    alter table doctor_patients add column shares_profile boolean not null default false;
    update doctor_patients set shares_profile = true where name is null;
  end if;
end $$;

-- Only the server (or the SQL editor) may change who an appointment belongs to.
-- Without this, a signed-in doctor could point one of their own appointments
-- at any patient and gain access to them.
create or replace function appointments_keep_patient() returns trigger
language plpgsql as $$
begin
  if new.patient_id is distinct from old.patient_id
     and coalesce(nullif(current_setting('request.jwt.claims', true), '')::json ->> 'role', '') in ('anon', 'authenticated') then
    raise exception 'An appointment''s patient can only be changed by the server.';
  end if;
  return new;
end $$;
drop trigger if exists appointments_keep_patient on appointments;
create trigger appointments_keep_patient before update on appointments
  for each row execute function appointments_keep_patient();

update prescriptions r
set patient_id = a.patient_id
from appointments a
where r.patient_id is null
  and r.appointment_id = a.id
  and a.patient_id is not null;

-- ── 3. Visit statuses: add "in consultation" and "no-show" ─────────────────
alter table appointments drop constraint if exists appointments_status_check;
alter table appointments add constraint appointments_status_check
  check (status in ('scheduled', 'checked-in', 'in-consultation', 'checked-out', 'cancelled', 'no-show'));
alter table appointments add column if not exists checked_in_at timestamptz;
alter table appointments add column if not exists completed_at timestamptz;
create index if not exists appointments_doctor_date_idx on appointments (doctor_id, date);

-- ── 4. Prescription fields for the one-screen consultation ─────────────────
alter table prescriptions add column if not exists complaints text;
alter table prescriptions add column if not exists investigations text;
alter table prescriptions add column if not exists advice text;
alter table prescriptions add column if not exists vitals jsonb default '{}'::jsonb;
alter table prescriptions add column if not exists updated_at timestamptz default now();
alter table prescriptions alter column diagnosis drop not null;
create index if not exists prescriptions_patient_idx on prescriptions (patient_id, created_at desc);
create index if not exists prescriptions_appointment_idx on prescriptions (appointment_id);

-- ── 5. Access rules ────────────────────────────────────────────────────────
-- Doctors read patients through the server (filtered to their own clinic), so
-- there is no direct read on the shared patients table for doctors.
drop policy if exists "doctor_read_patients" on patients;

drop policy if exists "doctor_read_links" on doctor_patients;
create policy "doctor_read_links" on doctor_patients for select
  using (doctor_id in (select id from doctors where user_id = auth.uid()));

-- ── 6. Security clean-up ───────────────────────────────────────────────────
-- otp_codes was readable and writable by anyone and is not used by the app.
drop table if exists otp_codes;

commit;
