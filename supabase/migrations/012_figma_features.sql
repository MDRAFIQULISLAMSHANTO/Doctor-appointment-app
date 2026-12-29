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

-- ── 4. Prescriptions: private remarks and corrections ──────────────────────
alter table prescriptions add column if not exists private_remarks text;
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
  ('payment_numbers', '{"bkash":"","nagad":""}'::jsonb),
  ('support', '{"phone":"","email":""}'::jsonb)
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
