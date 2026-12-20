# Book My Doc — setup and architecture

## 1. After this release goes live (one-time steps)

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

## 2. How the system fits together

```
Browser / installed app (PWA)
        │
        ▼
Vercel  ── Next.js app (bookmydoc.online)
        │    • pages: marketing, /[slug] doctor pages, /login, /doctor, /patient, /super-admin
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
- Patients are shared people: one phone number = one patient record, one Patient ID and one portal login, so a patient sees all their doctors in one place. `doctor_patients` records which doctors a patient belongs to.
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

- AI in the prescription writer (main + fallback provider key per doctor, suggestions, chat).
- Bangladesh medicine list imported into our own table and refreshed monthly.
- New marketing page and doctor landing page.
- Patient portal redesign.
- Storage upload rules, and moving super-admin uploads to the server.
- Phone-number claiming during patient sign-up; reserved slugs in doctor sign-up.
