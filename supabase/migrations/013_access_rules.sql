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
