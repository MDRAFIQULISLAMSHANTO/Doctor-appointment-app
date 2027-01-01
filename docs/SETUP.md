# Book My Doc — setup and architecture

## 1. After this release goes live (one-time steps)

### Quickest way: one file for all the database updates
Supabase → SQL Editor → New query → paste the whole of `supabase/RUN_THIS_ONCE.sql` → Run.

It contains 010 to 016 (steps a, c, g, j, k, l and m below) in order. Safe to run more than once. If you use it, skip the separate pastes in a, c, g, j, k, l and m.

### a. Run the database update
Supabase → SQL Editor → paste `supabase/migrations/010_patient_id_workspace.sql` → Run.

- Safe to run more than once.
- Until it has run, `/doctor` shows a "workspace is almost ready" card and doctors keep using the classic dashboard (`/admin/dashboard`). Nothing breaks.
- Within about 15 seconds of it running, the new workspace switches on by itself, and the old dashboard, new-appointment and check-in pages forward to it.

What it does:
- gives every patient a permanent ID (`P100001`, `P100002`, …), printed as a barcode on prescriptions;
- lets one phone number hold several family members, each with their own Patient ID (guests are matched by phone **and** name);
- turns guest bookings into real patient records, and links every past prescription to its patient;
- gives each clinic its own copy of a patient's details (name, age, sex, allergies, blood group), so clinics never see or change each other's notes;
- adds the "in consultation" and "no-show" visit statuses;
- adds the consultation fields (complaints, vitals, investigations, advice);
- only lets the server change which patient an appointment belongs to;
- removes the unused `otp_codes` table, which anyone could read.

### b. Supabase sign-in emails (Authentication → Emails / Sign In)
1. **Reset password template** must show the code. Add this line to the template body:
   `Your code: {{ .Token }}`
   The link in the same email keeps working too.
2. **Custom SMTP** (Authentication → Emails → SMTP settings). Supabase's built-in mailer only sends a few emails an hour. Use Resend or Brevo; both have a free tier.
3. **Secure email change: off.** Patients who signed up by phone have no real email yet. With it on, Supabase also asks the old (placeholder) address to confirm, which can never happen.
4. **URL configuration**: Site URL `https://bookmydoc.online`; Redirect URLs include `https://bookmydoc.online/auth/callback` and `https://www.bookmydoc.online/auth/callback`.
5. **Confirm new doctors' email** (do steps 2 and 4 first; without working email no doctor could sign up):
   - Authentication → Sign In / Providers → Email: keep **Confirm email** on, and **Email OTP length** at 6.
   - Authentication → Emails → **Confirm signup** template: replace the body with `<p>Your Book My Doc code: <strong>{{ .Token }}</strong></p>`. Take the link out; doctors type the code.
   - Vercel → Settings → Environment Variables (Production): add `DOCTOR_EMAIL_CODES` = `on`, then redeploy.
   - Sign up once with an email you can open, to check the code arrives.
   - To go back, remove the variable and redeploy: doctors then sign up without a code.

### c. Run the second database update (after 010)
Supabase → SQL Editor → paste `supabase/migrations/011_medicines_ai.sql` → Run. Safe to run more than once.

It adds the medicine list table, the per-doctor AI settings table, and the patient-portal claim codes. Until it has run, the medicine search uses the short built-in list.

### d. Bangladesh medicine list (refreshed monthly)
The medicine search reads from our own `medicines` table, so typing never calls an outside service. A monthly job reloads the table from a CSV file.

1. Choose the source CSV and check its licence allows use in a commercial app. Columns it understands (any order, any case): `brand name` (or `brand`, `name`), `generic`, `strength`, `dosage form` (or `form`), `manufacturer` (or `company`).
2. Put the file at a stable link (for example a public Supabase Storage file or a raw GitHub file).
3. In Vercel → Project → Settings → Environment Variables (Production), add:
   - `MEDICINES_CSV_URL`: the link to the CSV;
   - `CRON_SECRET`: any long random text. Vercel sends it with each scheduled run, and the job refuses calls without it.
4. Redeploy, then load the list the first time: Vercel → Project → Settings → Cron Jobs → `/api/cron/medicines` → **Run**.

After that it reloads on the 1st of every month (`vercel.json`). Products missing from a new file are hidden, not deleted, and a file with fewer than 50 rows is refused so a broken link can't empty the list. Medicines a doctor has prescribed before always show first.

### e. AI assistant (each doctor uses their own key)
Each doctor turns it on in **Settings → AI assistant**: a main provider and an optional fallback, used when the main one fails or runs out of quota.

| Provider | Where the key comes from | Cost |
|---|---|---|
| Google Gemini | aistudio.google.com/apikey | free tier, then pay per use |
| Claude (Anthropic) | platform.claude.com (Settings → API keys) | pay per use |
| OpenAI-compatible (OpenAI, OpenRouter, Groq, DeepSeek…) | that provider's site | some offer free models |

- Keys are encrypted (AES-256-GCM) before they are saved and are never sent back to the browser; Settings shows only the last 4 characters.
- Add `AI_SECRET` (any long random text) to Vercel's environment variables. Without it, the encryption key is derived from the Supabase service-role key, so rotating that key would mean doctors re-enter their AI keys.
- Only clinical details are sent to the provider: age, sex, allergies, vitals, complaints, diagnosis, the prescription and up to 3 earlier diagnoses. Never the patient's name, phone or Patient ID.
- Nothing the AI suggests goes on a prescription until the doctor taps it.

### f. Patient portal (`/patient`)
Patients sign in at the same login page and see, from every BookMyDoc doctor: upcoming visits (with cancel), past visits, prescriptions (read, print or save as PDF), and their account (details, email, password).

**Family records.** One account can hold several people (a parent and children). A printed prescription from the clinic that created the patient shows the **Patient ID** and a 10-character **portal code** at the bottom. In **Family → Add a record**, the account owner enters both to add that person.
- The code only appears while nobody has claimed the record, and only on prints from the clinic that created it.
- A code works once. Adding or removing a person issues a new one, so an old printout no longer works.
- Wrong guesses are limited to 5 an hour per account.
- A record that already has its own login can't be added to another account.
- Needs migration 011 (step c). Before it runs, the Family page says the feature isn't ready yet.

### g. Run the third database update (after 011)
Supabase → SQL Editor → paste `supabase/migrations/012_figma_features.sql` → Run. Safe to run more than once.

It adds what the Figma redesign needs: the doctor's page details (degrees, BMDC number, years of practice, languages, conditions treated, training, extra chambers, contact numbers, own sections, notice, public email, map link), fees per service, video visits, published / paused page, morning and evening sessions with serials counted per session, booking links that let patients move or cancel (`/b/<code>`), text-message log, page reports, plans and payments.

Until it has run:
- the doctor page, booking and **My page** editor work with the older fields (name, specialty, about, chamber, address, phone, colour);
- My page shows a banner and greys out the new fields;
- a booking shows a simple confirmation instead of the booking page with move and cancel.

### h. Doctor page photos
Photos uploaded in **My page** go to the Supabase Storage bucket `doctor-assets` (created by migration `005_storage_bucket.sql`), under `doctors/<doctor id>/`. The server checks the file type (JPEG, PNG or WebP, by its first bytes) and size (3 MB at most) before saving. Check the bucket exists: Supabase → Storage.

### i. Text messages to patients (optional)
Booking, move and cancel messages are written to `sms_outbox` (migration 012). To actually send them, add these in Vercel → Environment Variables and redeploy:
- `SMS_API_KEY` and `SMS_SENDER_ID`: from your SMS gateway account (BulkSMSBD or one with the same HTTP API, which accepts a form POST);
- `SMS_API_URL` (optional): the gateway's send address, if it isn't `https://bulksmsbd.net/api/smsapi`;
- `SITE_URL` (optional): the address used in message links, if it isn't `https://bookmydoc.online`.

Without them nothing is sent, and the booking page tells patients to keep its link instead.

### j. Tighter access rules (after 012)
Supabase → SQL Editor → paste `supabase/migrations/013_access_rules.sql` → Run. Safe to run more than once.

The app does its reads and writes through the server. This closes what the public browser key could still reach directly:
- doctors can no longer change their own plan, plan end date, features, slug or active flag;
- appointments can only be created by the server (which checks the slot, the limits and gives the serial);
- prescription private remarks move to their own table that only the server can read;
- visitors can read only the doctor columns a public page shows (not the sign-in email, plan or notes);
- only the server can upload, replace or delete photos and logos.

Run it after 010: the classic dashboard pages read the doctor's full row from the browser, and they forward to `/doctor` once 010 has run.

### k. The patient account (after 013)

Paste `supabase/migrations/014_patient_account.sql`. It switches on the patient's own health details, their message language, changing their sign-in number (once a day), taking cancelled bookings off their list, and "moved from" on a moved booking. A doctor sees the health details only after that patient, signed in, books them.

### l. Audit fixes (after 014)

Paste `supabase/migrations/015_audit_fixes.sql`. Two bookings at the same moment can't get the same serial, visits and prescriptions are written only through the server, and removing someone's login never deletes their medical records. New doctors start unpublished and publish from My page.

### m. Video, SMS codes and working offline (after 015)

Paste the 016 file in `supabase/migrations`. It adds the video rooms, the SMS codes, and the lists that keep offline work from being saved twice. Until it has run, all three stay off and the rest works as before.

### n. Video visits
Works as soon as 016 has run. Calls go straight between the two phones. Some mobile networks block that; to get through them, make a TURN key in Cloudflare (Realtime → TURN) and add `TURN_KEY_ID` and `TURN_KEY_TOKEN` in Vercel. Without them the page tells people to phone when video can't connect.

### o. SMS codes and reminders
Needs step i (an SMS account) and 016 first. Then in Vercel:
- `SMS_CODES=on`: a code proves the number at patient sign-up, when the number changes, and for a forgotten password;
- `BOOKING_CODES=on` (optional): a code for booking without an account too. Each booking then costs one more SMS;
- `CRON_SECRET`: any long random text. Reminders for tomorrow's visits go out daily at 6 PM Bangladesh time; the medicine list uses the same secret.

Turn the codes on only after a test message has arrived. If sending fails, people can't finish those steps.

### p. Working without internet
Nothing to set up. The desk and the doctor's Today open without internet on any device where they were opened online before. Arrivals, walk-ins, fees, calls and prescriptions are saved there and sent by themselves later. Moving, cancelling, changing a fee and closing a session need the internet. Work older than 3 days isn't accepted. Signing out removes everything kept on the device.

## 2. How the system fits together

```
Browser / installed app (PWA)
        │
        ▼
Vercel  ── Next.js app (bookmydoc.online)
        │    • pages: marketing, /[slug] doctor pages, /[slug]/book, /b/<code> booking links,
        │      /login, /doctor (with /doctor/page, the page editor), /patient, /super-admin
        │    • API routes: /api/doctor/*, /api/auth/*, /api/slots, /api/schedule
        ▼
Supabase (one project)
     • Postgres database — all clinics' data
     • Auth — one login for doctors, patients and the super admin
     • Storage — logos and photos
```

- **Where the data lives:** one Supabase Postgres database. Vercel only runs the code; it stores no data.
- **One login:** `/login` accepts email or phone. After sign-in the person goes to the right place (doctor → `/doctor`, patient → `/patient`, super admin → `/super-admin`).
- **Doctor workspace** (`/doctor`): today's queue on the left, the patient's consultation on the right (prescription + history), search by patient ID / barcode / phone / name from the top bar.

## 3. Multi-tenancy (many doctors on one system)

- Each doctor is one row in `doctors` with a unique `slug`; their public page is `bookmydoc.online/<slug>`.
- Every appointment, prescription and schedule row carries `doctor_id`.
- Patients are shared people: each person has one patient record and one Patient ID across all clinics. One phone number can hold several family members, each with their own Patient ID. `doctor_patients` records which doctors a patient belongs to.
- Each clinic keeps its own copy of the patient's details on that `doctor_patients` row. When a front desk enters a phone number that another clinic already knows, the new clinic sees only what it typed. It never sees the other clinic's name, age, allergies or visits, and its edits never change theirs.
- The doctor workspace reads data only through server routes that check the signed-in doctor and filter by their `doctor_id`. A doctor can only open patients linked to them.

**Adding a new doctor (tenant):**
1. The doctor signs up at `/admin/register`, or you create them from `/super-admin`.
2. In `/super-admin`, set their plan and features.
3. They set opening hours in Settings; their booking page is live at `/<slug>`.

No new database, deploy or code change is needed per doctor.

## 4. Hosting and cost

| Item | Plan | Cost |
|---|---|---|
| Supabase | Pro (daily backups, no pausing, more email/storage) | $25 / month |
| Vercel | Pro (commercial use is not allowed on Hobby) | about $20 / month |
| Domain | bookmydoc.online | yearly renewal |
| Email (SMTP) | Resend or Brevo | free tier to start |

About **$45 / month** plus the domain. Pay Supabase and Vercel monthly (you can move up or down a plan at any time) and renew the domain yearly. Start on the free tiers while there are only a few doctors; move to Pro before real clinics depend on it, mainly for Supabase's daily backups.

## 5. Not done yet (next steps)

- A limit on how many bookings one visitor can make without an account while SMS codes are off.
