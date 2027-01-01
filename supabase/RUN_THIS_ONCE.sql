-- RUN THIS ONCE · Book My Doc database update (010 + 011 + 012 + 013 + 014 + 015 + 016)
--
-- How to run: Supabase dashboard → your project → SQL Editor → New query →
-- paste this whole file → Run. It takes a few seconds.
--
-- Safe to run more than once: every step checks before it changes anything.
-- Each part runs in its own transaction, so if one part stops with an error,
-- the parts before it are kept and nothing half-done is left behind.
-- The app already works without it; each feature switches on by itself after.
--
-- Generated from supabase/migrations/010 to 016. Edit those, not this.

-- ════════════════════════════════════════════════════════════════════════
-- 010_patient_id_workspace.sql
-- ════════════════════════════════════════════════════════════════════════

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

-- ════════════════════════════════════════════════════════════════════════
-- 011_medicines_ai.sql
-- ════════════════════════════════════════════════════════════════════════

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

-- ════════════════════════════════════════════════════════════════════════
-- 012_figma_features.sql
-- ════════════════════════════════════════════════════════════════════════

-- 012 · Everything the Figma redesign adds: plans and bKash/Nagad payments,
-- the assistant (front desk), sessions and days off with reasons, fees per
-- service, payments and costs, saved prescription sets, closing a session,
-- video visits, guest booking links, check-in, text messages, offline sync,
-- setup calls, page reports and what BookMyDoc staff did for a doctor.
-- Run after 010 and 011, in Supabase → SQL Editor. Safe to run more than once.
-- Until it has run, the app keeps working without these features.

begin;

-- ── 1. Doctors: chamber, page, plan, online visits, language ───────────────
alter table doctors add column if not exists chamber_name     text;
alter table doctors add column if not exists area             text;
alter table doctors add column if not exists district         text;
alter table doctors add column if not exists landmark         text;
alter table doctors add column if not exists chamber_phone    text;
alter table doctors add column if not exists degrees          text;
alter table doctors add column if not exists bmdc_no          text;
-- Existing doctors stay live; new sign-ups start unpublished (set by the app).
alter table doctors add column if not exists published        boolean not null default true;
alter table doctors add column if not exists published_at     timestamptz;
alter table doctors add column if not exists bookings_paused  boolean not null default false;
alter table doctors add column if not exists setup            jsonb not null default '{}'::jsonb;
alter table doctors add column if not exists fees             jsonb not null default '[]'::jsonb; -- [{id,name,fee,follow_up_days}]
alter table doctors add column if not exists online_visits    boolean not null default false;
alter table doctors add column if not exists online_pay_number text;
alter table doctors add column if not exists online_pay_method text;
alter table doctors add column if not exists plan_until       timestamptz;
alter table doctors add column if not exists language         text not null default 'en';
alter table doctors add column if not exists sms_language     text not null default 'en';
alter table doctors add column if not exists desk_self_date   date;          -- "Run the desk myself today"
alter table doctors add column if not exists left_at          timestamptz;   -- "Leave BookMyDoc for good"
alter table doctors add column if not exists leave_reason     text;
-- The doctor's public page (template fields the doctor fills in "My page").
alter table doctors add column if not exists experience_years smallint;
alter table doctors add column if not exists languages        text[] not null default '{}';
alter table doctors add column if not exists expertise        text[] not null default '{}';   -- "Treats": back pain, stroke rehab…
alter table doctors add column if not exists education        jsonb not null default '[]'::jsonb; -- [{id,title,place,year}]
alter table doctors add column if not exists contacts         jsonb not null default '[]'::jsonb; -- [{id,label,phone,whatsapp}]
alter table doctors add column if not exists other_chambers   jsonb not null default '[]'::jsonb; -- [{id,name,address,landmark,phone,hours,map_url}]
alter table doctors add column if not exists page_sections    jsonb not null default '[]'::jsonb; -- [{id,title,body}]
alter table doctors add column if not exists notice           text;          -- "Chamber closed 1–3 January"
alter table doctors add column if not exists notice_until     date;
alter table doctors add column if not exists map_url          text;          -- the chamber's own Google Maps link
alter table doctors add column if not exists public_email     text;
alter table doctors drop constraint if exists doctors_language_check;
alter table doctors add constraint doctors_language_check check (language in ('en', 'bn') and sms_language in ('en', 'bn'));
alter table doctors drop constraint if exists doctors_online_pay_method_check;
alter table doctors add constraint doctors_online_pay_method_check check (online_pay_method is null or online_pay_method in ('bkash', 'nagad'));

-- ── 2. Hours: a second session (morning and evening) ───────────────────────
alter table doctor_schedule add column if not exists second_start text;
alter table doctor_schedule add column if not exists second_end   text;

-- Days off can close one session only, and always say why.
alter table doctor_blocked_dates add column if not exists session  smallint;   -- null = whole day, 1 or 2
alter table doctor_blocked_dates add column if not exists group_id uuid;       -- one break of several days
alter table doctor_blocked_dates add column if not exists kind     text not null default 'off'; -- off | cancelled | left-early
alter table doctor_blocked_dates add column if not exists created_at timestamptz not null default now();
alter table doctor_blocked_dates drop constraint if exists doctor_blocked_dates_doctor_id_date_key;
create unique index if not exists doctor_blocked_dates_unique on doctor_blocked_dates (doctor_id, date, coalesce(session, 0));

-- ── 3. Visits: sessions, calling, payments, cancelling, video, offline ──────
alter table appointments add column if not exists session       smallint not null default 1;
alter table appointments add column if not exists emergency     boolean not null default false;
alter table appointments add column if not exists called_at     timestamptz;
alter table appointments add column if not exists paid_amount   integer;
alter table appointments add column if not exists paid_method   text;
alter table appointments add column if not exists paid_at       timestamptz;
alter table appointments add column if not exists paid_by       text;
alter table appointments add column if not exists cancel_reason text;
alter table appointments add column if not exists cancelled_by  text;
alter table appointments add column if not exists cancelled_at  timestamptz;
alter table appointments add column if not exists moved_count   integer not null default 0;
alter table appointments add column if not exists needs_new_day boolean not null default false;
alter table appointments add column if not exists video_room    text;
alter table appointments add column if not exists manage_token  text;
alter table appointments add column if not exists client_ref    text;
alter table appointments add column if not exists online_trx_id text;
alter table appointments drop constraint if exists appointments_status_check;
alter table appointments add constraint appointments_status_check
  check (status in ('scheduled', 'checked-in', 'in-consultation', 'checked-out', 'cancelled', 'no-show', 'left-early'));
alter table appointments drop constraint if exists appointments_paid_method_check;
alter table appointments add constraint appointments_paid_method_check
  check (paid_method is null or paid_method in ('cash', 'bkash', 'nagad', 'free'));
alter table appointments drop constraint if exists appointments_cancelled_by_check;
alter table appointments add constraint appointments_cancelled_by_check
  check (cancelled_by is null or cancelled_by in ('patient', 'chamber'));
create unique index if not exists appointments_video_room_key   on appointments (video_room) where video_room is not null;
create unique index if not exists appointments_manage_token_key on appointments (manage_token) where manage_token is not null;
create unique index if not exists appointments_client_ref_key   on appointments (doctor_id, client_ref) where client_ref is not null;
create index if not exists appointments_doctor_month_idx on appointments (doctor_id, date, status);

-- Booked slots belong to a session too (times can't overlap, so the time is enough).

-- ── 4. Prescriptions: corrections (private remarks are in 013) ─────────────
alter table prescriptions add column if not exists edited_at       timestamptz;
create table if not exists prescription_history (
  id              uuid primary key default gen_random_uuid(),
  prescription_id uuid not null references prescriptions(id) on delete cascade,
  doctor_id       uuid not null references doctors(id) on delete cascade,
  snapshot        jsonb not null,
  created_at      timestamptz not null default now()
);
create index if not exists prescription_history_rx_idx on prescription_history (prescription_id, created_at desc);

-- Saved prescription sets ("Use a saved set").
create table if not exists rx_sets (
  id             uuid primary key default gen_random_uuid(),
  doctor_id      uuid not null references doctors(id) on delete cascade,
  name           text not null,
  medicines      jsonb not null default '[]'::jsonb,
  investigations text,
  advice         text,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index if not exists rx_sets_doctor_idx on rx_sets (doctor_id, name);

-- ── 5. Money: fee changes kept, costs, closing a session ───────────────────
create table if not exists fee_changes (
  id             uuid primary key default gen_random_uuid(),
  doctor_id      uuid not null references doctors(id) on delete cascade,
  appointment_id uuid not null references appointments(id) on delete cascade,
  from_service   text,
  from_fee       integer,
  to_service     text,
  to_fee         integer,
  reason         text not null,
  changed_by     text,
  created_at     timestamptz not null default now()
);
create index if not exists fee_changes_doctor_idx on fee_changes (doctor_id, created_at desc);

create table if not exists costs (
  id         uuid primary key default gen_random_uuid(),
  doctor_id  uuid not null references doctors(id) on delete cascade,
  date       date not null,
  category   text not null,
  note       text,
  amount     integer not null check (amount >= 0),
  created_at timestamptz not null default now()
);
create index if not exists costs_doctor_date_idx on costs (doctor_id, date);

create table if not exists session_closes (
  id         uuid primary key default gen_random_uuid(),
  doctor_id  uuid not null references doctors(id) on delete cascade,
  date       date not null,
  session    smallint not null default 1,
  closed_at  timestamptz not null default now(),
  closed_by  text,
  summary    jsonb not null default '{}'::jsonb,
  unique (doctor_id, date, session)
);

-- ── 6. The assistant (front desk) ──────────────────────────────────────────
create table if not exists clinic_staff (
  id            uuid primary key default gen_random_uuid(),
  doctor_id     uuid not null references doctors(id) on delete cascade,
  user_id       uuid references auth.users(id) on delete set null,
  name          text not null,
  phone         text not null,
  status        text not null default 'invited' check (status in ('invited', 'active', 'removed')),
  token_hash    text,
  token_expires timestamptz,
  created_at    timestamptz not null default now(),
  joined_at     timestamptz,
  removed_at    timestamptz,
  last_seen_at  timestamptz
);
create index if not exists clinic_staff_doctor_idx on clinic_staff (doctor_id, status);
create index if not exists clinic_staff_phone_idx on clinic_staff (phone) where status <> 'removed';
create unique index if not exists clinic_staff_user_key on clinic_staff (user_id) where user_id is not null and status <> 'removed';

-- ── 7. Plans and payments to BookMyDoc ─────────────────────────────────────
create table if not exists plan_payments (
  id          uuid primary key default gen_random_uuid(),
  doctor_id   uuid not null references doctors(id) on delete cascade,
  plan        text not null check (plan in ('starter', 'pro')),
  period      text not null check (period in ('month', 'year')),
  amount      integer not null,
  method      text not null check (method in ('bkash', 'nagad')),
  trx_id      text not null,
  status      text not null default 'pending' check (status in ('pending', 'confirmed', 'rejected')),
  note        text,
  starts_at   timestamptz,
  ends_at     timestamptz,
  decided_at  timestamptz,
  decided_by  text,
  created_at  timestamptz not null default now()
);
create unique index if not exists plan_payments_trx_key on plan_payments (upper(trx_id)) where status <> 'rejected';
create index if not exists plan_payments_doctor_idx on plan_payments (doctor_id, created_at desc);
create index if not exists plan_payments_status_idx on plan_payments (status, created_at);

-- Prices, limits, payment numbers and the support phone, set by BookMyDoc staff.
create table if not exists app_settings (
  key        text primary key,
  value      jsonb not null,
  updated_at timestamptz not null default now()
);
insert into app_settings (key, value) values
  ('plans', '{"free":{"limit":30},"starter":{"limit":200,"month":1000,"year":10000},"pro":{"limit":null,"month":2000,"year":20000}}'::jsonb),
  ('payment_numbers', '{"bkash":"01625995012","nagad":"01625995012"}'::jsonb),
  ('support', '{"phone":"01625995012","email":""}'::jsonb)
on conflict (key) do nothing;

-- ── 8. Help: setup calls, page reports, what BookMyDoc did ─────────────────
create table if not exists setup_calls (
  id          uuid primary key default gen_random_uuid(),
  doctor_id   uuid not null references doctors(id) on delete cascade,
  phone       text not null,
  slot_label  text not null,
  slot_start  timestamptz,
  status      text not null default 'requested' check (status in ('requested', 'done', 'cancelled')),
  notes       text,
  created_at  timestamptz not null default now(),
  done_at     timestamptz
);
create index if not exists setup_calls_status_idx on setup_calls (status, slot_start);

create table if not exists page_reports (
  id          uuid primary key default gen_random_uuid(),
  doctor_id   uuid not null references doctors(id) on delete cascade,
  reason      text not null,
  details     text,
  contact     text,
  status      text not null default 'open' check (status in ('open', 'closed')),
  created_at  timestamptz not null default now()
);

create table if not exists admin_actions (
  id          uuid primary key default gen_random_uuid(),
  doctor_id   uuid not null references doctors(id) on delete cascade,
  action      text not null,
  detail      text,
  by_email    text,
  created_at  timestamptz not null default now()
);
create index if not exists admin_actions_doctor_idx on admin_actions (doctor_id, created_at desc);

-- ── 9. Text messages (sent when an SMS gateway is set up; listed for calling otherwise) ──
create table if not exists sms_outbox (
  id             uuid primary key default gen_random_uuid(),
  doctor_id      uuid references doctors(id) on delete cascade,
  appointment_id uuid references appointments(id) on delete cascade,
  to_phone       text not null,
  kind           text not null,
  body           text not null,
  status         text not null default 'queued' check (status in ('queued', 'sent', 'failed', 'called')),
  error          text,
  created_at     timestamptz not null default now(),
  sent_at        timestamptz
);
create index if not exists sms_outbox_status_idx on sms_outbox (status, created_at);
create index if not exists sms_outbox_doctor_idx on sms_outbox (doctor_id, created_at desc);

-- ── 10. Access: every new table is read and written by the server only ─────
alter table prescription_history enable row level security;
alter table rx_sets              enable row level security;
alter table fee_changes          enable row level security;
alter table costs                enable row level security;
alter table session_closes       enable row level security;
alter table clinic_staff         enable row level security;
alter table plan_payments        enable row level security;
alter table app_settings         enable row level security;
alter table setup_calls          enable row level security;
alter table page_reports         enable row level security;
alter table admin_actions        enable row level security;
alter table sms_outbox           enable row level security;

commit;

-- ════════════════════════════════════════════════════════════════════════
-- 013_access_rules.sql
-- ════════════════════════════════════════════════════════════════════════

-- 013 · Tighter access rules on doctors, appointments and prescriptions.
-- Run after 012, in Supabase → SQL Editor. Safe to run more than once.
--
-- The app reads and writes these tables through its server (service role).
-- These rules close what the browser key (anon / signed-in users) could still
-- reach directly through the database API:
--   1. A doctor could change their own plan, plan end date, features, slug or
--      active flag, so a free account could make itself Pro.
--   2. Anyone could add a guest appointment straight into the table, skipping
--      the slot check, booking limits and serial numbers.
--   3. Private remarks on a prescription would have been readable by the patient.
--   4. Anyone could read every column of every active doctor, including their
--      sign-in email, plan and why they left.
--   5. Any signed-in account could replace or delete any doctor's photo.

begin;

-- ── 1. Doctors can't change what BookMyDoc controls ────────────────────────
-- Profile fields stay editable; these change only through the server.
create or replace function doctors_keep_controlled_fields() returns trigger
language plpgsql as $$
declare
  c text;
begin
  if current_user in ('anon', 'authenticated') then
    foreach c in array array['id', 'user_id', 'slug', 'email', 'plan', 'plan_until', 'features',
                             'active', 'left_at', 'leave_reason', 'created_at', 'published_at'] loop
      if (to_jsonb(new) -> c) is distinct from (to_jsonb(old) -> c) then
        raise exception 'Only BookMyDoc can change %', c using errcode = '42501';
      end if;
    end loop;
  end if;
  return new;
end $$;

drop trigger if exists doctors_keep_controlled_fields on doctors;
create trigger doctors_keep_controlled_fields before update on doctors
  for each row execute function doctors_keep_controlled_fields();

revoke insert, delete on doctors from anon, authenticated;

-- ── 2. Appointments are only created by the server ─────────────────────────
-- Guest and patient bookings go through /api/appointments/guest and
-- /api/appointments, which check the slot, the limits and give the serial.
drop policy if exists "guest_insert_appointments" on appointments;
drop policy if exists "patient_insert_appointment" on appointments;
revoke insert on appointments from anon, authenticated;

-- ── 3. Private remarks live in their own table, for the doctor only ────────
-- No access rules on purpose: only the server (service role) can read it.
create table if not exists prescription_private (
  prescription_id uuid primary key references prescriptions(id) on delete cascade,
  doctor_id       uuid not null references doctors(id) on delete cascade,
  remarks         text,
  updated_at      timestamptz not null default now()
);
alter table prescription_private enable row level security;

do $$
begin
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'prescriptions' and column_name = 'private_remarks') then
    insert into prescription_private (prescription_id, doctor_id, remarks)
      select id, doctor_id, private_remarks from prescriptions
      where private_remarks is not null and doctor_id is not null
      on conflict (prescription_id) do update set remarks = excluded.remarks;
    alter table prescriptions drop column private_remarks;
  end if;
end $$;

-- ── 4. Visitors see only what the doctor's public page shows ───────────────
-- Signed-in users keep reading their own doctor row (doctor_read_own); other
-- doctors' rows are readable only through these public columns.
-- Pages the doctor has taken offline (published = false, from 012) stay hidden.
drop policy if exists "public_read_doctors" on doctors;
do $$
begin
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'doctors' and column_name = 'published') then
    create policy "public_read_doctors" on doctors for select to anon, authenticated
      using (active = true and published = true);
  else
    create policy "public_read_doctors" on doctors for select to anon, authenticated
      using (active = true);
  end if;
end $$;

revoke select on doctors from anon, authenticated;

do $$
declare
  cols text;
  public_cols text[] := array[
    'id', 'slug', 'name', 'specialty', 'bio', 'photo_url', 'logo_url', 'theme_color',
    'hospital', 'address', 'city', 'phone', 'hours', 'services', 'stats', 'currency', 'active',
    'chamber_name', 'area', 'district', 'landmark', 'chamber_phone', 'degrees', 'bmdc_no',
    'published', 'bookings_paused', 'fees', 'online_visits', 'online_pay_number', 'online_pay_method',
    'language', 'experience_years', 'languages', 'expertise', 'education', 'contacts',
    'other_chambers', 'page_sections', 'notice', 'notice_until', 'map_url', 'public_email'];
begin
  select string_agg(quote_ident(column_name), ', ') into cols
    from information_schema.columns
    where table_schema = 'public' and table_name = 'doctors' and column_name = any (public_cols);
  -- user_id too: doctors look themselves up by it, and other tables' access
  -- rules check it (doctor_id in (select id from doctors where user_id = auth.uid())).
  execute format('grant select (%s, user_id) on doctors to anon, authenticated', cols);
end $$;

commit;

-- ── 5. Photos and logos are uploaded only through the server ───────────────
-- Any signed-in account (patients too) could replace or delete any doctor's
-- photo. Uploads now go through /api/doctor/photo and /api/super-admin/upload.
-- Reading stays public: the photos are shown on public pages.
-- Its own transaction, so the rules above are kept even if this part fails.
begin;
drop policy if exists "Auth upload doctor-assets" on storage.objects;
drop policy if exists "Auth update doctor-assets" on storage.objects;
drop policy if exists "Auth delete doctor-assets" on storage.objects;

commit;

-- ════════════════════════════════════════════════════════════════════════
-- 014_patient_account.sql
-- ════════════════════════════════════════════════════════════════════════

-- 014 · The patient account: health details the patient writes, the language
-- of their text messages, the day a booking was moved from, and cancelled
-- bookings they took off their list.
-- Run after 013, in Supabase → SQL Editor. Safe to run more than once.
-- Until it has run, the account works without these.

begin;

-- ── 1. What the patient tells us about their health ────────────────────────
-- Kept apart from what a clinic records (doctor_patients), so neither can
-- change the other. A doctor sees it only after the patient, signed in,
-- booked that doctor themselves (doctor_patients.shares_health below).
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

-- Set by the server when a signed-in patient books. Off for every link that
-- exists today and for people a clinic added, whatever shares_profile says.
alter table doctor_patients add column if not exists shares_health boolean not null default false;

-- Only the server (or the SQL editor) may turn it on.
create or replace function doctor_patients_keep_shares_health() returns trigger
language plpgsql set search_path = public as $$
begin
  if coalesce(nullif(current_setting('request.jwt.claims', true), '')::json ->> 'role', '') in ('anon', 'authenticated') then
    if tg_op = 'INSERT' then
      new.shares_health := false;
    else
      new.shares_health := old.shares_health;
      if new.patient_id is distinct from old.patient_id or new.doctor_id is distinct from old.doctor_id then
        new.shares_health := false;
      end if;
    end if;
  end if;
  return new;
end $$;
drop trigger if exists doctor_patients_keep_shares_health on doctor_patients;
create trigger doctor_patients_keep_shares_health before insert or update on doctor_patients
  for each row execute function doctor_patients_keep_shares_health();

-- ── 2. Text-message language, and agreeing to keep health information ──────
alter table patients add column if not exists sms_language      text;
alter table patients add column if not exists health_consent_at timestamptz;
-- When the sign-in number was last changed (at most once a day).
alter table patients add column if not exists phone_changed_at  timestamptz;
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

-- ════════════════════════════════════════════════════════════════════════
-- 015_audit_fixes.sql
-- ════════════════════════════════════════════════════════════════════════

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

-- ════════════════════════════════════════════════════════════════════════
-- 016_video_codes_offline.sql
-- ════════════════════════════════════════════════════════════════════════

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
