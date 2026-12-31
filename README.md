# Macrobay ERP

A multi-tenant school management SaaS built with Next.js and Prisma. It covers the
core records a school needs — learners, guardians, classes, staff — a complete fees
workflow (fee structures, invoices, receipts, balances and learner statements), a
parent portal with approval-gated messaging, daily class attendance, a weekly class
and teacher timetable, and public-school government capitation tracking kept separate
from parent fees.

The design goal is a full School Management feature set with a stronger security and data privacy:
tenant identity comes from the host, every query is tenant-scoped, sessions live in
the database as hashed tokens, every mutation is permission-checked and audited, and
the app ships a nonce-based CSP and hardened response headers.

## Stack

| Layer | Choice |
| --- | --- |
| Framework | Next.js 15 (App Router, Server Actions) |
| UI | React 19, Tailwind CSS 4, lucide-react |
| Data | Prisma 6 + SQLite (dev) |
| Validation | Zod 4 |
| Language | TypeScript 5.9 |

## Quick start

```bash
npm install
cp .env.example .env        # then change the values

npx prisma generate
npx prisma db push
npm run db:seed
npm run dev
```

Open http://localhost:3000/?tenant=kianda. On localhost the `?tenant=<slug>`
parameter selects the school; in production the subdomain does it
(`kianda.your-domain.tld`).

### Seeded accounts

All seeded users share the password `ChangeMe!2026` (override with `SEED_PASSWORD`).

| Email | Role |
| --- | --- |
| `admin@kianda.ac.ke` | School admin (`TENANT_ADMIN`) |
| `bursar@kianda.ac.ke` | Bursar (`BURSAR`) |
| `teacher@kianda.ac.ke` | Teacher (`TEACHER`) |
| `grace.wanjiru@example.com` | Parent (`PARENT`, linked to two learners) |
| `admin@macrobay.app` | General platform administrator (`SUPER_ADMIN`) |
| `super@macrobay.app` | Platform admin (`SUPER_ADMIN`) |

The seed creates 16 learners, 12 guardians, 4 memberships, 13 fee items,
14 invoices, 3 demo receipts, two weeks of weekday attendance, 7 subjects,
7 periods, 25 weekly Grade 2 lessons, four capitation rates and one demo capitation
disbursement, five published blog posts, and a set of draft, pending, approved and
rejected messages so the portal and approval queue have data immediately.

## Routes

| Route | Purpose | Permission |
| --- | --- | --- |
| `/`, `/features`, `/pricing`, `/blog`, `/contact` | Public marketing site on the bare product domain | public |
| `/blog/[slug]` | Published blog post | public |
| `/features.html`, `/pricing.html`, `/blog.html`, `/contact.html`, `/index.html` | Rewrites to the same marketing pages | public |
| `/login` | Sign in | public |
| `/dashboard` | School snapshot | session |
| `/students`, `/students/new`, `/students/[id]`, `/students/[id]/edit` | Learner records | `students:read` / `students:write` |
| `/attendance` | Daily class register | `attendance:read` / `attendance:write` |
| `/attendance/summary` | Daily totals by class | `attendance:read` |
| `/timetable` | Weekly timetable by class or teacher, with subjects and periods | `timetable:read` / `timetable:write` |
| `/guardians`, `/guardians/new` | Guardian directory and linking | `guardians:read` / `guardians:write` |
| `/guardians/[id]` | Portal access for one guardian | `portal:manage` |
| `/messages`, `/messages/new`, `/messages/[id]` | Draft, submit, approve and review announcements | `messages:read` / `messages:write` / `messages:approve` |
| `/messages/templates` | Register approved WhatsApp templates and pause one | `messages:approve` |
| `/admin/blog`, `/admin/blog/new`, `/admin/blog/[id]` | Blog CMS: write, edit, publish, unpublish and delete platform posts | `blog:read` / `blog:write` |
| `/fees` | Fees overview and collection rate | `fees:read` |
| `/fees/items` | Fee structure | `fees:read` / `fees:write` |
| `/fees/invoices`, `/fees/invoices/new`, `/fees/invoices/[id]` | Invoices and detail | `fees:read` / `fees:write` |
| `/fees/payments`, `/fees/payments/new` | Receipts | `fees:read` / `payments:write` |
| `/fees/reconciliation` | M-Pesa review queue | `fees:read` / `payments:write` |
| `/fees/students/[id]` | Learner fee statement | `fees:read` |
| `/capitation` | Public-school capitation rates, disbursements and expected-vs-received | `capitation:read` / `capitation:write` |
| `/portal` | Parent home: linked learners, balances, latest messages | `portal:read` |
| `/portal/children/[id]` | Parent view of one learner's fees, attendance and timetable | `portal:read` |
| `/portal/messages`, `/portal/messages/[id]` | Approved messages and read receipts | `portal:read` |
| `/portal/settings` | Parent-controlled SMS and WhatsApp opt-outs | `portal:read` |
| `/portal/accept` | Accept a guardian invitation | public (token) |
| `/audit` | Audit trail | `audit:read` |
| `/security` | Security posture summary | session |
| `/api/health` | Liveness | public |
| `/api/students` | Tenant-scoped JSON list | `students:read` |
| `/api/mpesa/reconcile` | M-Pesa statement import and due-match retry | shared callback secret |
| `/api/mpesa/stk/status` | Daraja STK Push status query | shared callback secret |

## Marketing site

The public site lives in the `(marketing)` route group and is served when the host
does not resolve to a school. `kianda.localhost:3000/` still redirects staff to
`/login` (or `/dashboard` when signed in); `localhost:3000/` shows the marketing
home. The same Next.js app serves both, so there is no second deployment.

| Page | Content |
| --- | --- |
| `/` | Hero, module grid, fees/attendance/security deep dives, pricing teaser, demo CTA |
| `/features` | One section per shipped module, security posture, visible roadmap |
| `/pricing` | Four packs, a module-by-pack comparison, billing FAQ |
| `/blog` | Published journal: category filters, pagination, related posts |
| `/contact` | Contact details, demo form, onboarding steps, FAQ |

The demo form posts to a server action that:

- validates with `marketingLeadSchema` (Zod) and returns field errors;
- rate limits per IP using `RATE_LIMITS.leadPerIp` (5 requests / 10 minutes);
- ignores submissions that fill the hidden `company_website` honeypot;
- writes a **`MarketingLead`** row. The model intentionally has no `tenantId`
  because enquiries belong to the platform, not to a school.

Marketing pages are indexable (`robots: { index: true, follow: true }`), while the
root layout keeps the staff app and portal `noindex`. `/robots.txt` allows the
public pages and disallows the app routes; `/sitemap.xml` lists the public pages
and every published blog post.
`next.config.ts` rewrites the familiar `.html` URLs so links from older brochures
keep working.

Contact details, pricing and the phone number are placeholders in the components.
Set `NEXT_PUBLIC_APP_NAME` for the brand, and `NEXT_PUBLIC_SITE_URL` for the
absolute sitemap URLs in production.

## Blog

The public journal is part of the marketing site, while the editor is part of the
staff app. They deliberately live on different paths:

| Path | Audience | Notes |
| --- | --- | --- |
| `/blog` | public | Paginated index with category filters |
| `/blog/[slug]` | public | One published post, related posts, canonical + OpenGraph |
| `/admin/blog` | `blog:read` | Filter by status/category, search, publish toggle |
| `/admin/blog/new` | `blog:write` | Create a draft or publish immediately |
| `/admin/blog/[id]` | `blog:read` | Edit, publish/unpublish, delete |

`BlogPost` is **platform-level** — it has no `tenantId`, because the journal is
about the product and is shared by every school. The CMS sits inside the staff
shell so it inherits the session, RBAC, CSRF posture and layout of the app.

Publication rules:

- Only `PUBLISHED` posts with a `publishedAt` are returned by the public
  repository, appear on `/blog`, are reachable at `/blog/[slug]`, or enter the
  sitemap. A draft slug returns `404`.
- Publishing sets `publishedAt`; moving a post back to draft clears it.
- Slugs are unique (`@unique`) and normalised with `slugify`; duplicates get a
  numeric suffix rather than colliding.
- Every create, update, publish, unpublish and delete is audited as
  `blog.post_*` with the actor, school context and post metadata, and CMS writes
  share `RATE_LIMITS.writePerUser`.
- Bodies are stored as plain text and rendered by `components/blog/post-body.tsx`,
  a small Markdown-ish renderer for headings, lists, quotes, bold, italic and
  code. It emits React elements only — there is no `dangerouslySetInnerHTML`, so
  `<script>` in a post is shown as text, never executed.

Seeded posts cover fees, attendance, timetables, tenant isolation and admissions.
They are written by `super@macrobay.app`, who is the only seeded role holding
`blog:read`/`blog:write`.

### Images

Editors can add a cover image and place images inside the body:

- The uploader accepts JPEG, PNG, WebP and GIF up to **3 MB**. The server sniffs
  the magic bytes and refuses files that do not match their declared type. SVG is
  deliberately refused, because an SVG can carry script.
- Bytes are stored in the `BlogImage` model, so pictures survive a build and need
  no writable `public/` directory. They are served by
  `/api/blog/images/[id]` with the sniffed content type, `nosniff` and a one-year
  immutable cache.
- In the CMS, **Insert image** uploads a file and places
  `![alt](/api/blog/images/id)` at the cursor. The cover uploader stores its path
  and a separate alt description.
- The renderer accepts only same-origin absolute paths. Remote and
  `javascript:` image URLs are omitted, and the CSP stays at
  `img-src 'self' data: blob:`.
- Uploads require `blog:write`, are limited to 30 per minute per editor, and are
  audited as `blog.image_uploaded`.

The seeded posts use static SVG covers from `public/blog/covers/` so the journal
looks finished before anyone uploads anything.

## Fees module

### Data model

- **`FeeItem`** — a reusable charge (`Tuition`, `Lunch`, `Transport`). It carries an
  amount, a currency, and an optional academic year and class scope. A unique
  constraint on `(tenantId, name, academicYearId, schoolClassId)` prevents duplicate
  structure rows. Items are deactivated rather than deleted once used.
- **`Invoice`** — a bill for one learner. Stores `totalCents`, `paidCents` (the
  source of truth for balances), status, currency, due date and a human-readable
  `invoiceNo`.
- **`InvoiceLine`** — a snapshot of what was billed: description, quantity, unit
  amount, and an optional link to the originating `FeeItem`.
- **`Payment`** — a receipt against a learner and (normally) an invoice. Stores the
  method, external reference, when it was paid, and who received it.

### Business rules

- **Money is integer cents.** Amounts are parsed with `parseMoneyToCents` and
  formatted with `formatMoney`; no floating-point arithmetic touches balances.
- **Currency belongs to the tenant.** Fee items, invoices and payments all use the
  tenant currency (KES in the seed).
- **Invoice statuses:** `ISSUED → PARTIAL → PAID`, plus `VOID`. Voiding is blocked
  once a payment exists, and void invoices are excluded from summaries.
- **Numbering:** `INV-<year>-00001` and `RCT-<year>-00001`, generated per tenant.
  The unique constraint is the real guard; creation retries once on collision.
- **Billing is server-controlled.** The invoice form submits fee-item IDs, not
  prices. The server resolves the items inside the tenant, re-reads their amounts,
  and recomputes the total. A free-text "custom line" is allowed for extras.
- **Payments must reduce a balance.** When a learner has open invoices, the bursar
  must choose one; the server rejects an unallocated payment so credit can never sit
  invisible. A receipt is only held as credit when the learner has no open invoice.
- **Overpayment is rejected** against a specific invoice, with the remaining balance
  in the error message.
- **Every write is audited:** fee item create/activate/deactivate, invoice
  create/void, and payment record.

### M-Pesa reconciliation

Daraja sends receipts to `POST /api/mpesa/callback`. Both C2B confirmations and
successful STK callbacks are accepted.

- **Authentication:** the caller must send the shared secret in the
  `x-mpesa-secret` header. It is compared in constant time. Callbacks are rate
  limited per IP.
- **Tenant:** resolved from the request host (or `?tenant=` on localhost). The
  payload can never choose a school.
- **Idempotency:** `(tenantId, transId)` is unique. A repeated receipt returns 200
  but creates no second payment.
- **Automatic matching:** the account reference is tried as an invoice number, then
  as an admission number. A receipt is auto-applied only when one open invoice can
  absorb the whole amount; otherwise it waits in the review queue.
- **Review queue:** `/fees/reconciliation` shows unmatched receipts, pre-selects the
  learner/invoice when the reference is recognisable, and lets a bursar match or
  ignore with a reason. Matching uses the same balance and tenant checks as a manual
  receipt, and every decision is audited.
- **Statuses:** `UNMATCHED`, `MATCHED`, `IGNORED`. A matched receipt always links to
  exactly one payment.
- **What is not built:** STK push initiation, PayBill link generation and bank
  reconciliation. The callback side is ready for both C2B and STK.

## Attendance

Teachers mark one daily register per class at `/attendance`; `/attendance/summary`
totals the day across classes.

- **One row per learner per day.** `Attendance` stores the tenant, learner, class,
  `date` at UTC midnight of the school-local date, status, optional note and who
  recorded it. `(studentId, date)` is unique, so saving again corrects the day
  instead of duplicating it.
- **School-local dates.** "Today" is computed in the tenant timezone. The date input
  caps at today and the server refuses future dates even if the form is forged.
- **Statuses:** `PRESENT`, `ABSENT`, `LATE`, `EXCUSED`. The present rate counts
  present and late learners against those marked.
- **Roster guard.** On save the server re-reads the class inside the tenant and
  rejects learners who are not active members of it, or a class id from another
  school.
- **Corrections are audited.** Every save writes an `attendance.mark` entry with the
  class, date, actor and counts; the recorded-by user is kept on each row.
- **Parents:** the portal home shows today's status per linked learner, and each
  child page shows the last 14 marked days with notes. Access uses the same
  `Guardian → StudentGuardian → Student` link as fees, so a foreign learner id 404s.
- **Read/write split:** admins and teachers can mark; bursars have read-only access;
  parents only see their own learners.

## Timetable

`/timetable` builds and reviews each academic year's weekly timetable by class or by
teacher.

- **Versioned by academic year.** Every lesson belongs to an `AcademicYear` in the same
  tenant. The page switches year with the year selector, and the same class and period
  can hold different lessons in different years. A lesson can only be placed in a year
  that belongs to the school; foreign years are reported as not found.
- **Subjects and periods are tenant data.** `Subject` holds a name and optional code;
  `TimetablePeriod` stores a name plus `startMinute`/`endMinute` (minutes from
  midnight), so times sort and compare without timezone ambiguity. Periods within a
  tenant cannot overlap; break and lunch are just periods with no lessons.
- **One lesson per class per slot.** `TimetableSlot` links an academic year, a class,
  subject, period, optional serving teacher (`Membership.role = TEACHER`), weekday
  (Mon–Fri) and room. `(tenantId, academicYearId, schoolClassId, dayOfWeek,
  timetablePeriodId)` is unique, so a class cannot be double-booked within a year.
- **Teacher clashes are checked too.** Before saving, the repository compares the
  candidate period with every lesson that teacher already has that day and refuses
  overlapping times with the other class and subject named in the error.
- **Tenant-scoped reads.** Class, subject, period and teacher ids are all re-read
  inside the tenant before a write. A foreign id is reported as not found, and class
  or teacher timetables from another tenant return nothing.
- **Read/write split:** admins manage subjects, periods and lessons; bursars and
  teachers have read-only access; teachers land on their own timetable first. Parents
  have no staff timetable permission, but each child page in the portal renders the
  learner's class timetable.
- **Audited:** subject, period, lesson and removal writes record
  `timetable.subject.save`, `timetable.period.save`, `timetable.slot.save` or
  `timetable.slot.delete`.

## Capitation

Government capitation is tracked as a separate income ledger for public schools. It
never creates an invoice, payment or guardian balance.

- **Public schools only.** `Tenant.schoolCategory` defaults to `PRIVATE`; the seed marks
  Kianda as a public school. A private tenant sees the report disabled and the server
  refuses every rate or disbursement write even if the form is forged. Changing the
  category requires `settings:write` and is audited as `school.category.change`.
- **Rates are configured, never hardcoded.** `CapitationRate` stores an amount per
  learner for `(academicYear, level)`, where level is `PP`, `PRIMARY`, `JSS` or
  `SECONDARY`. `(tenantId, academicYearId, level)` is unique, so saving again updates
  the rate. The seed uses demo amounts, not any official 2026 figure.
- **Levels are normalised.** Existing free-text `SchoolClass.level` values
  (`pre-primary`, `primary`, `secondary`, `grade 7`, `form 1`, …) are mapped to the
  four capitation levels; unrecognised learners are reported in a warning instead of
  being silently dropped.
- **Expected vs received.** Expected = active learners in a level × the active rate
  for the selected year. Learners with no academic year are included and flagged.
  Received = the sum of that year's disbursements. Variance = expected − received, so
  a negative variance shows as "over".
- **Disbursements are receipts, not payments.** `CapitationDisbursement` stores the
  year, level, optional term, amount, received date, source, bank/MoE reference and
  who recorded it. A reference is unique per tenant; future dates and amounts below
  one cent are refused. Missing rates or unrecognised learners surface as warnings,
  not silent zeros.
- **Separation is enforced and tested.** Capitation code imports no fee repository and
  never reads or writes `Invoice.paidCents`; `verify-capitation.ts` snapshots invoice
  balances and payments before and after its writes to prove the fee ledger is
  untouched.
- **Audit:** rate saves (`capitation.rate.save`) and disbursements
  (`capitation.disbursement.record`) record the actor, level, year, amount and
  reference. Reads require `capitation:read`, writes require `capitation:write`.
- **Not built (Phase 2+):** per-learner entitlement snapshots, NEMIS/UPI identifiers,
  bank statement import, term-by-term allocation and spend/budget tracking.

## Parent portal

Parents get a separate shell at `/portal`. The staff layout redirects any `PARENT`
session to the portal, so a parent can never reach tenant-wide statistics, learner
lists or staff APIs. Every portal query is scoped through the signed-in user's own
links:

```
User → Guardian (userId) → StudentGuardian → Student
```

- **Account linking:** `Guardian.userId` is nullable and unique. A guardian without
  a user cannot sign in; a user without a guardian link sees a "portal access is not
  linked" screen.
- **Invitations:** staff with `portal:manage` open `/guardians/[id]`, enter the
  guardian's email and generate a single-use link. Only the SHA-256 hash of the
  token is stored. The link expires after seven days, is tenant-bound, and creating
  a new invite revokes earlier pending ones.
- **Acceptance:** `/portal/accept?token=…` shows the guardian's name and email, asks
  for a password (12+ characters, mixed case, number, symbol), creates the `User`,
  adds a `PARENT` membership for that tenant, links the guardian, and signs them in.
  Acceptance is transactional: a guardian can be claimed once, and a used, revoked
  or expired token is rejected. Existing email addresses are never silently merged.
- **What parents see:** their own learners (class, campus, fee balance, next due
  date, today's attendance), each learner's invoices, receipts and recent
  attendance, and approved messages addressed to all parents, their class or their
  learner. A guessed learner or message id returns 404 because the guardian link is
  part of the query.
- **Read receipts:** opening a message records a `MessageRead` row with a unique
  `(messageId, userId)` pair. Staff see the count; no tracking beyond "opened".
- **Revocation:** removing portal access revokes pending invites, deletes the
  parent-only user and sessions, and unlinks the guardian. It refuses if the same
  user also has a staff membership, so staff accounts cannot be deleted by mistake.

## Messaging

Staff write announcements at `/messages`. The workflow is deliberately two-person:

| Status | Meaning | Allowed transitions |
| --- | --- | --- |
| `DRAFT` | Private to the author | edit → `PENDING` |
| `PENDING` | Waiting for review | approve → `APPROVED`, reject → `REJECTED` |
| `APPROVED` | Visible in the parent portal | final |
| `REJECTED` | Returned with a reason | author edits → `PENDING` |

- **Audiences:** `ALL` (every parent), `CLASS` (parents of learners in one class) or
  `STUDENT` (guardians of one learner). The server resolves the class or learner
  inside the tenant; foreign ids are rejected.
- **Maker-checker:** the approver must be a different user from the author. The
  status transition is guarded with a conditional update, so two reviewers cannot
  both act on the same pending message. `TENANT_ADMIN` and `SUPER_ADMIN` hold
  `messages:approve`; bursars and teachers can draft and submit.
- **Plain text only:** bodies are rendered as text, never as HTML. There is no
  rich-text editor, attachment or reply channel yet.
- **Channels:** the parent portal copy is always published on approval. Staff may
  also tick **SMS** and/or **WhatsApp**; each guardian then gets one outbound copy
  per selected channel.
- **WhatsApp templates:** business-initiated WhatsApp must use a template approved
  in Meta or Twilio. Staff with `messages:approve` register the approved name,
  language, category, body preview and body-variable labels at `/messages/templates`.
  The composer lists active templates and asks for each body variable; the chosen
  name, language, ContentSid (Twilio) and parameter values are snapshotted onto the
  message. Meta receives a `type: "template"` payload, Twilio receives `ContentSid`
  plus `ContentVariables`, and Twilio templates without a ContentSid fail with a
  clear per-recipient error. Free-form text is still available when no template is
  chosen, but it only reaches guardians inside the 24-hour service window.
- **Opt-out:** each guardian has independent `smsOptOut` and `whatsappOptOut`
  flags. Parents can change them at `/portal/settings`; staff with `portal:manage`
  can change them on the guardian detail page. Dispatch checks the current flags
  before every send and records opted-out copies as `SKIPPED` with the reason. The
  portal copy is never suppressed, and clearing an opt-out lets a later retry send
  the skipped copies.
- **Recipients:** `ALL` reaches guardians of every active learner, `CLASS` and
  `STUDENT` use the same active-learner filter. Guardians are de-duplicated by
  their record, invalid phones are recorded as `SKIPPED`, and a dispatch stops at
  500 guardians so a mistyped audience cannot become an unbounded send.
- **Delivery is best effort:** approval commits first, then dispatch runs. A
  provider outage or missing credential never rolls back the approval or hides
  the portal copy. Failures stay on the message page for a retry; the retry
  action re-reads the guardian's current phone and opt-outs, then resends only
  `FAILED` or `SKIPPED` copies with fewer than five attempts.
- **Delivery states:** `PENDING` → `SENT` → `DELIVERED`, or `FAILED` with the
  provider error. Per-guardian rows store the normalized E.164 phone, provider,
  provider message id and timestamps. Staff with `messages:approve` see the
  summary and each recipient's state; phone numbers are masked in the UI.
- **Providers:** development uses a console sender that logs only the masked phone
  and message size, never the body. Production requires an explicit provider:
  Africa's Talking or Twilio for SMS, Meta WhatsApp Cloud API or Twilio for
  WhatsApp. There is no silent console fallback in production.
- **Status receipts:** providers post to
  `/api/messaging/status/<provider>` on the school's own subdomain. Africa's
  Talking uses a shared secret (it does not sign requests), Twilio is verified
  with `X-Twilio-Signature`, and Meta with `X-Hub-Signature-256`. The tenant comes
  from the resolved host, and the update is also scoped by provider and provider
  message id, so one school can never move another school's delivery row.
- **Auditing:** create, edit, submit, approve, reject, dispatch, dispatch failure,
  delivery retry, template registration/toggle and guardian preference changes all
  write an audit entry with the actor and entity.

## Security model

### Tenant isolation

- Middleware resolves the tenant from the request host
  (`<slug>.<APP_DOMAIN>`) or a `?tenant=<slug>` override (handy on localhost). It
  **overwrites** any client-supplied `x-tenant-slug` header, so a caller cannot
  choose a tenant by header.
- `getCurrentTenant()` reads the resolved slug and loads an active tenant; unknown
  or suspended tenants return 404.
- Every repository query includes `tenantId`. Cross-tenant reads return `null`/404
  rather than leaking existence.
- Relations are tenant-safe: invoices and payments point at learners in the same
  tenant, and `scripts/security-check.ts` asserts this against the database.

### Sessions

- Opaque 32-byte tokens, stored **SHA-256 hashed**; a leaked database does not yield
  usable cookies.
- Cookies are `HttpOnly`, `SameSite=Lax`, host-only, `Secure` in production, and use
  the `__Host-sid` prefix in production (`sid` in dev).
- Sessions are tenant-bound and re-check membership on every read; expired sessions
  are deleted lazily. Session idleness is tracked in `lastSeenAt`.

### RBAC

Permissions are explicit and checked in pages *and* server actions:

| Role | Students | Guardians | Attendance | Timetable | Fees | Payments | Capitation | Portal | Messages | Audit |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `SUPER_ADMIN` | read/write | read/write | read/write | read/write | read/write | write | read/write | manage | write + approve | read |
| `TENANT_ADMIN` | read/write | read/write | read/write | read/write | read/write | write | read/write | manage | write + approve | read |
| `BURSAR` | read/write | read/write | read | read | read/write | write | read/write | manage | write | — |
| `TEACHER` | read | read | read/write | read | — | — | — | — | write | — |
| `PARENT` | — | — | own learners | own class (portal) | own learners | — | — | read | read | — |

A teacher requesting `/fees` gets an access-denied page, and the server actions
refuse the write independently of the UI. A parent requesting any `/` staff page is
redirected to `/portal`, and the student API answers 403 because the parent role
does not include `students:read`.

### Other controls

- **Audit log** records actor, tenant, action, entity, IP, user agent and a summary;
  read access requires `audit:read`. Callback-driven changes have no actor and are
  recorded with the M-Pesa receipt in the metadata.
- **Rate limiting:** 8 login attempts per identity and 30 per IP per 15 minutes;
  writes are limited to 60 per user per minute; invite acceptance is limited to 10
  attempts per IP per 15 minutes. The dev implementation is in-memory and should
  move to Redis for multi-instance production.
- **CSP:** per-request nonce, `strict-dynamic`, no `unsafe-inline` scripts,
  `frame-ancestors 'none'`, `object-src 'none'`.
- **Headers:** HSTS in production, `nosniff`, `X-Frame-Options: DENY`,
  `Referrer-Policy`, `Permissions-Policy`, COOP/CORP, `X-Powered-By` disabled.
- **Passwords:** scrypt with per-user salt, constant-time comparison; no plaintext
  or reversible storage.
- **No client-side price trust, no `dangerouslySetInnerHTML`, no `eval`.**

## Verification

The project ships a set of checks; run them with the dev server up:

```bash
npm run security:check   # static source rules + cross-tenant database invariants
npm run smoke            # unauthenticated behaviour, headers, CSP, login page
npx tsx scripts/verify-flow.ts   # authenticated pages, RBAC, fees, isolation
npm run verify:fees      # fee arithmetic, allocation rules, tenant scoping
npm run verify:mpesa     # callback auth, idempotency, auto-match, review queue
npm run verify:portal    # parent scoping, invites, maker-checker, WhatsApp templates, opt-outs
npm run verify:attendance # register upserts, future-date/roster guards, RBAC, portal scoping
npm run verify:capitation # rate math, disbursement guards, RBAC, fee-ledger isolation
npm run verify:timetable # lesson placement, class/teacher clashes, tenant isolation, portal view
npm run verify:marketing # public pages, .html rewrites, SEO files, headers, school-host redirect
npm run verify:blog      # draft privacy, publish flow, escaped bodies, CMS auth, sitemap
```

`verify-flow.ts` creates a temporary second tenant, confirms that guessed foreign
student and invoice IDs return 404, then deletes it. `verify-fees.ts` records and
then reverses a 1.00 receipt so the seeded balances are left unchanged.
`verify-mpesa.ts` posts signed callbacks, confirms duplicate protection, and removes
the receipts, payments, audits and balance changes it created. `verify-portal.ts`
exercises the seeded parent's scoping, proves draft/pending/rejected messages stay
hidden, accepts and revokes a real invitation, checks that a message author
cannot approve their own work, and runs the SMS/WhatsApp path: E.164
normalization, one copy per guardian and channel, idempotent dispatch, failure
retry, delivery receipts, cross-tenant receipt refusal, and the Africa's
Talking, Twilio and Meta webhook checks (including bad signatures). It also
registers a seeded WhatsApp template on a message, verifies the Meta template
payload and per-message snapshot, refuses mismatched parameters and foreign
tenant templates, proves opt-outs skip only the outbound copies while the portal
copy stays live, and confirms a retry sends skipped copies after the opt-out is
cleared. It removes the messages, deliveries and sessions it created. `verify-attendance.ts` saves and corrects a register,
proves future dates and learners outside the class are refused, checks the bursar is
read-only, confirms the parent sees only linked learners, and removes the rows,
sessions and temporary tenant it created. `verify-capitation.ts` checks expected vs
received arithmetic, rate upserts, duplicate-reference and future-date guards,
cross-tenant year refusal, private-school refusal, the RBAC split, and that invoices
and payments are unchanged afterwards. `verify-timetable.ts` creates temporary
classes, subjects and periods, proves class and teacher clashes are refused, checks
academic-year versioning and cross-tenant ids, confirms the bursar/teacher/parent read
split and the portal class timetable, then removes everything it created.
`verify-marketing.ts` checks the four public pages render and are indexable, the
legacy `.html` rewrites, the school-host redirect, the CSP and hardening headers,
that the staff app stays `noindex`, and that `robots.txt`/`sitemap.xml` expose only
the public pages. `verify-blog.ts` creates a temporary draft (with a stored test image), proves it
is hidden from the index, the slug and the sitemap, publishes it, checks the
rendered heading/bold/escaped script text, cover and inline images, canonical
and OpenGraph metadata (including the image), confirms the image route serves
the exact bytes with a restricted content type, and that the CMS redirects
anonymous visitors to `/login`, then unpublishes and deletes the post and image.

## Project layout

```
prisma/
  schema.prisma      Tenant, users, memberships, sessions, campus, year, class,
                     students, guardians, audit log, fee items, invoices, payments,
                     M-Pesa receipts, guardian invites, messages, read receipts,
                     SMS/WhatsApp delivery rows, WhatsApp templates, attendance
                     registers, capitation rates and disbursements, subjects,
                     timetable periods and weekly lessons, platform blog posts and
                     stored blog images
  seed.ts            Idempotent demo data
src/
  app/(app)/         Staff shell and pages (dashboard, students, guardians,
                     attendance, timetable, fees, capitation, messages, admin/blog,
                     audit, security)
  app/(marketing)/   Public site (home, features, pricing, blog, contact + demo action)
  app/(portal)/      Parent shell and pages (home, fee statements, messages, preferences)
  app/portal/accept/ Public invitation acceptance
  app/login/         Sign-in
  app/api/           Health, tenant-scoped student API, messaging status webhooks
  app/robots.ts      Crawl rules: public pages only
  app/sitemap.ts     Public sitemap
  components/        Forms, navigation, tabs, access-denied, invites, moderation
  components/marketing/ Header, footer, panels, demo form
  components/blog/  Safe Markdown-ish post renderer with checked images
  lib/
    auth.ts          requireSession / requirePermission
    session.ts       Hashed DB sessions and cookies
    tenant.ts        Host-based tenant resolution
    rbac.ts          Roles, permissions, assertCan
    portal-invite.ts Guardian invite creation, acceptance and revocation
    repositories/    Tenant-scoped data access (students, guardians, fees,
                     messages, portal, attendance, timetable, capitation, overview)
                     plus platform-level blog posts
    money.ts         Integer-cent parsing and formatting
    validators.ts    Zod schemas for every write
    audit.ts         Audit writer
    rate-limit.ts    Login, write and invite throttles
  middleware.ts      Tenant resolution + security headers/CSP
scripts/             security-check, smoke, verify-flow, verify-fees, verify-mpesa,
                     verify-portal, verify-attendance, verify-capitation, verify-timetable,
                     verify-marketing, verify-blog
```

## Environment

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | Prisma connection string (`file:./dev.db` by default) |
| `APP_DOMAIN` | Base domain used for subdomain tenant resolution |
| `DEFAULT_TENANT_SLUG` | Fallback tenant for localhost/unknown hosts |
| `SEED_PASSWORD` | Password applied to seeded accounts |
| `SESSION_TTL_DAYS` | Session lifetime in days (default 7) |
| `NEXT_PUBLIC_APP_NAME` | Brand name in the UI |
| `NEXT_PUBLIC_SITE_URL` | Absolute origin used in the sitemap and robots file |
| `MPESA_CALLBACK_SECRET` | Shared secret Daraja sends in `x-mpesa-secret` |
| `MPESA_ENVIRONMENT` | Daraja environment: `sandbox` or `production` |
| `MPESA_CONSUMER_KEY`, `MPESA_CONSUMER_SECRET` | Daraja OAuth credentials |
| `MPESA_PASSKEY` | Daraja Lipa Na M-Pesa passkey |
| `MPESA_SHORTCODE` | M-Pesa PayBill or BuyGoods short code |
| `MPESA_STK_CALLBACK_URL` | Public HTTPS callback URL for STK Push results |
| `SMS_PROVIDER` | `console` (development), `africastalking` or `twilio` |
| `AFRICASTALKING_USERNAME`, `AFRICASTALKING_API_KEY`, `AFRICASTALKING_SENDER_ID` | Africa's Talking SMS credentials and optional sender id |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN` | Twilio credentials shared by SMS and WhatsApp |
| `TWILIO_SMS_FROM`, `TWILIO_WHATSAPP_FROM` | Twilio sender for each channel |
| `WHATSAPP_PROVIDER` | `console` (development), `meta` or `twilio` |
| `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_ACCESS_TOKEN` | Meta WhatsApp Cloud API credentials |
| `META_WHATSAPP_APP_SECRET`, `META_WHATSAPP_VERIFY_TOKEN` | Meta webhook signature key and verification token |
| `MESSAGING_STATUS_SECRET`, `AFRICASTALKING_WEBHOOK_SECRET` | Shared secrets for delivery-status webhooks (Africa's Talking needs one because it does not sign requests) |

## Known limits / next steps

- SQLite is for development; move to PostgreSQL and add migrations before production.
- Rate limiting is per-process; use a shared store when running more than one instance.
- M-Pesa C2B/STK callbacks, split allocation, retries and reversal handling are implemented.
  Production statement imports use `/api/mpesa/reconcile`; a scheduled call or external
  workflow must provide JSON/CSV and the shared callback secret.
- Payment reversal/refund is not implemented; voiding a paid invoice is intentionally
  blocked until a reversal flow exists. A mis-matched receipt currently needs a
  reversal, so this is the next finance gap.
- Invitations are shared manually; email/SMS delivery is not wired to a provider yet.
  The generated link is shown once and must be copied by staff.
- Messaging is plain text and one-way: no attachments, replies or scheduled sends.
  SMS/WhatsApp dispatch runs inline after approval rather than in a durable
  background queue, so a very large audience can slow the approval request.
  Delivery receipts depend on the provider calling the school-scoped webhook.
  Meta only allows free-form text inside the 24-hour customer-service window;
  register an approved template at `/messages/templates` for business-initiated
  WhatsApp. Templates are not submitted for approval from this app, and template
  quality/approval status is not polled from the provider. Dispatch
  de-duplication is in-process, so a multi-instance deployment should move sends
  to a queue with a database claim.
- Attendance is a daily present/absent register only: no lesson-by-lesson attendance,
  late-arrival times or automatic parent notifications.
- The timetable is a current weekly grid keyed by class, subject, period, weekday and
  academic year. There is no cross-year copying, rotation/odd-even weeks, room-capacity
  check, double-period pairing or exam timetable yet.
- Capitation is Phase 1: live expected-vs-received only. Per-learner entitlement
  snapshots, NEMIS/UPI identifiers, bank import, term allocation and spend tracking are
  not built, and the seeded rates are demo values rather than official figures.
- Portal read receipts are per message and per user; there is no per-child targeting
  report for a message opened by only one guardian.
- Blog images are the only uploads. They are stored as bytes in the database (3 MB
  cap) and served from the app; for a large library, move them to object storage and
  keep the same URL contract. Learner photos and documents are still not supported.
- The demo form stores enquiries in `MarketingLead` but does not email or notify a
  CRM yet; someone has to read the table. Contact details, phone number and pricing
  on the marketing pages are placeholders, not live commercial offers.
