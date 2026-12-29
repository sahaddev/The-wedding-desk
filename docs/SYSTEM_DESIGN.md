# The Wedding Desk: system design

28 Dec 2026 · @Sahad

## Architecture at a glance

The Wedding Desk is one Next.js application, with no separate backend server. It uses MongoDB Atlas for data, Cloudflare R2 for photos, Resend for email and YouTube for live video.

![Diagram: One Next.js app runs everything except photo files and live video (system architecture · one app, four outside services)](images/chart-4716ad0df21ae7a5.png)

+ Next.js app on Vercel
  + Pages · Team workspace, wedding website, invitations, RSVP
  + Server logic · Login and roles, wedding modules, · link checks
  + Email sender · Runs every 15 min, takes 100 waiting emails at a time
+ Wedding team · Log in with an account
+ Guests · Private link or QR code
+ YouTube Live · Plays the live stream
+ Cloudflare R2 · Photo files, direct to and from the phone
+ MongoDB Atlas · Wedding data, email queue
+ Resend · Emails to families
+ Wedding team → Next.js app on Vercel
+ Guests → Next.js app on Vercel
+ Guests → YouTube Live
+ Guests → Cloudflare R2
+ Next.js app on Vercel → Cloudflare R2
+ Pages → Server logic
+ Server logic → MongoDB Atlas
+ Email sender → MongoDB Atlas
+ Email sender → Resend

The app checks who may upload or view a photo, then the phone exchanges the file directly with R2. The design starts with a few test weddings and leaves room to grow to 500 weddings with up to 500 families each.

## Technology choices

| Part | Choice | Why |
| --- | --- | --- |
| App | Next.js with TypeScript, on Node.js | Pages and backend live in one project |
| Hosting | Vercel | Simple deploys and a low starting cost |
| Database | MongoDB Atlas, managed by the product owner | The app needs only a connection string |
| Database access | Official MongoDB driver, with Zod checking every input | Light, with clear data shapes |
| Login | Built into the app, with users in our own database | No outside login service |
| Photos | Cloudflare R2, in a private bucket | No charge for download traffic |
| Email | Resend, behind a small wrapper | Sends in batches; the provider can be swapped |
| Scheduled work | Vercel Schedules | Runs every 15 minutes, even on the free plan |
| Live video | YouTube Live, embedded | No video traffic on our servers |

## Code structure

The app is one codebase split into modules. A module owns its own collections, and other modules use its functions instead of reading its data directly.

```text
src/
  app/                 pages and API routes
    (auth)/            sign-up, login, setup, reset
    (team)/weddings/   the team's workspace
    w/[slug]/          wedding website and live page
    i/[token]/         a family's private page
    u/[token]/         photo upload page from a QR code
    api/               uploads, email job, email webhook
  modules/
    auth/  weddings/  team/  events/  tasks/  expenses/
    invitations/  email/  photos/  vendors/
  lib/                 database, R2, permissions, rate limits
  themes/              4 matching website and invitation designs
```

Forms use Next.js server actions. API routes are used only for photo uploads, the email job and the email webhook.

## Data model

Every wedding record carries a `weddingId`, and every query filters by it. This keeps weddings separate.

| Collection | Main fields | Key indexes |
| --- | --- | --- |
| `users` | name, email, passwordHash, emailVerifiedAt | email (unique) |
| `sessions` | tokenHash, userId, expiresAt | tokenHash (unique); auto-delete on expiresAt |
| `authTokens` | tokenHash, userId, type (verify, setup, reset), expiresAt | tokenHash (unique); auto-delete on expiresAt |
| `weddings` | slug, bride, groom, date, city, story, couplePhotoKey, theme, published, youtubeVideoId, storageUsed, storageLimit | slug (unique) |
| `memberships` | weddingId, userId, roles (admin, bride, groom, manager) | weddingId + userId (unique); userId |
| `events` | weddingId, type, name, startsAt, venue, mapUrl, notes, schedule, uploadToken | weddingId + startsAt; startsAt; uploadToken (unique) |
| `tasks` | weddingId, title, assignee (member or typed name), dueDate, status | weddingId + status + dueDate |
| `expenses` | weddingId, category, amountPaise, date, note | weddingId + date |
| `invitations` | weddingId, familyName, phone, email, eventIds, design, token, replies | token (unique); weddingId + eventIds; weddingId + familyName |
| `photos` | weddingId, eventId, key, thumbnailKey, size, status, uploadedBy | weddingId + eventId + status |
| `vendors` | weddingId, name, category, phone, note | weddingId + category |
| `emailJobs` | weddingId, kind, invitationId, eventId, to, dedupeKey, status, attempts, batchId | dedupeKey (unique); status + priority + nextAttemptAt |
| `emailUsage` | day, sentCount | day (unique) |
| `rateLimits` | key, count, expiresAt | key (unique); auto-delete on expiresAt |

- **One login, many weddings:** `memberships` links a person to each wedding with separate roles. A bride who creates the wedding holds both the bride and admin roles.
- **One invitation per family:** replies are stored inside the invitation, one per event, with coming or not coming and the number of people.
- **Money:** amounts are whole paise, to avoid rounding errors.
- **Dates:** event times are stored in UTC and shown in Indian time.
- **Cleanup:** finished email jobs are deleted after 90 days to save database space.

## Login and permissions

The app handles login itself, and accounts stay in our MongoDB database.

### Login

- **Passwords** are hashed with Argon2id, using a well-tested hashing package. The password itself is never stored.
- **Sessions** last 30 days. The browser holds a random token in a secure, HTTP-only cookie, and the database holds only its hash.
- **Email links** work once. Password reset links last 1 hour, and login setup links last 7 days.
- **Repeated attempts** at login, sign-up and reset are slowed down.
- **Existing users** added to another wedding keep their login and simply gain a new role.

### Permissions

One shared function checks the person’s role in that wedding before every read or change. Hiding a button is never the only protection.

| Permission | Admin, bride, groom | Manager |
| --- | --- | --- |
| Events, tasks, invitations, photos, vendors, website, live stream | Yes | Yes |
| Expenses and the dashboard’s total spent | Yes | No |
| Add or remove admins and managers | Yes | No |
| Remove the bride or groom, or delete the wedding | Not available | Not available |

### Links without a login

- Family links and QR codes use long random tokens. The team can replace one, and the old one stops working at once.
- These tokens are stored readable, because the team needs to copy a link or print a QR code again.
- A family token gives access to that family’s events, replies and photos only.
- A QR token allows uploads to one event’s album and shows nothing else.

## Email in batches

A wedding with 500 families needs 10 batches of 50 emails, the most [Resend accepts in one request](https://resend.com/docs/api-reference/emails/send-batch-emails).

### How sending works

1. The team presses Send. The app saves one email job per family and responds straight away.
2. The email sender claims up to 100 waiting jobs and marks them with a batch ID.
3. It sends the batch, records the result and claims the next one.
4. It stops when the queue is empty, the daily limit is reached or its time is nearly up. The next run, within about 15 minutes, continues.
5. Resend reports deliveries and bounces back to the app, so the team can see which emails failed.

Sending starts as soon as the team presses Send. The schedule picks up anything left over.

### How 2-day reminders work

1. From 9 am Indian time, the scheduled job finds events taking place 2 days later.
2. It adds one reminder job for each invited family with an email, whatever its RSVP.
3. The sender works through them in batches.

If a run is missed, a later run that day catches up. Families invited after 9 am that day don’t get a reminder.

### Avoiding mistakes

- **No duplicates:** each job has a unique key made from the family, event and event date. Running the job twice adds nothing.
- **Moved events:** a new date creates a new key, so the reminder follows the new date.
- **Safe retries:** a retried batch has the same content and batch ID, so Resend doesn’t send it twice within 24 hours. A batch fails after 5 attempts.
- **Bad addresses:** one invalid address rejects a whole batch. Addresses are checked when saved, and a rejected batch is split to isolate the bad one.
- **Priority:** account emails go first, then reminders, then invitations.

### Resend plan needed

| Plan | Limit | 500 invitations | 500 reminders for one event |
| --- | --- | --- | --- |
| Free | 100 a day, 3,000 a month | 5 days | **Not possible on time** |
| Pro, $20 a month | 50,000 a month, no daily limit | Same day | Same day |

The free plan suits test weddings with fewer than 100 emails on any one day. The daily limit is a setting, so changing plan needs no code change. Limits and prices are from [Resend’s quota page](https://resend.com/docs/knowledge-base/account-quotas-and-limits) and [pricing page](https://resend.com/pricing).

## Photos

Photos go straight from the phone to Cloudflare R2, because [Vercel limits requests to 4.5 MB](https://vercel.com/docs/functions/limitations) by default.

### Upload

1. The browser reduces each photo to about 0.5 MB and makes a small thumbnail. This also removes location data.
2. The browser asks the app for permission to upload. The app checks the login or QR token, and the wedding’s remaining storage.
3. The app returns a short-lived upload link for each file.
4. The browser uploads directly to R2 and tells the app when it finishes.
5. The app confirms that the file is an image of the expected size, then saves its details.

Photos from a QR code wait for approval. Photos uploaded by a logged-in team member appear immediately. Unfinished uploads are cleared after 1 hour.

### View and download

- The R2 bucket is private. The app checks access, then gives out links that expire after a short time.
- Families see approved photos only, and only from their own events.
- Photos download one at a time.

### Limits

- Each wedding has 2 GB, or about 4,000 photos. The app shows a clear message when it is full.
- Upload limits apply per device and per QR code, because guests at a venue often share one internet connection.

## Pages and routes

| Address | Who can open it | Purpose |
| --- | --- | --- |
| `/signup`, `/login`, `/reset`, `/setup/[token]` | Anyone | Account pages |
| `/weddings` | Logged-in user | Choose or create a wedding |
| `/weddings/[id]` | Team | Dashboard |
| `/weddings/[id]/events`, `/tasks`, `/invitations`, `/photos`, `/vendors`, `/website`, `/live` | Team | Manage each area |
| `/weddings/[id]/expenses`, `/team` | Admin, bride, groom | Expenses; admins and managers |
| `/w/[slug]` | Anyone | Wedding website without event details |
| `/w/[slug]/live` | Anyone | Common live stream page |
| `/i/[token]` | Family with the link | Wedding website with their events, RSVP and photos |
| `/u/[token]` | Anyone with the QR code | Upload photos to one event |
| `/api/uploads`, `/api/uploads/complete` | Team or QR token | Get upload links; confirm uploads |
| `/api/jobs/email` | Vercel schedule only | Create reminders and send waiting emails |
| `/api/webhooks/resend` | Resend only | Record deliveries and bounces |

## Security and deployment

### Security

- Every input is checked on the server, including form fields, uploads and web addresses.
- Family, live stream and upload pages expose no team data, such as phone numbers or expenses.
- Family and upload pages tell search engines not to list them, and their tokens aren’t passed to other websites.
- The email job accepts only requests carrying a secret, and the webhook checks Resend’s signature.
- Logs leave out passwords, tokens and full email addresses.

### Environments

| Environment | Database | Email |
| --- | --- | --- |
| Local | Development database | Printed to the console, not sent |
| Preview | Development database | Sent only to approved test addresses |
| Production | Production database | Sent to real families |

### Settings to provide

Secrets go in `.env.local` on the developer’s computer and in Vercel’s environment settings. They never go in the code, documents or chat.

| Setting | Purpose |
| --- | --- |
| `MONGODB_URI` | Atlas connection string |
| `APP_URL` | The product’s domain |
| `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET` | Photo storage |
| `RESEND_API_KEY`, `RESEND_WEBHOOK_SECRET`, `EMAIL_FROM` | Email |
| `EMAIL_DAILY_LIMIT` | 100 on the free plan; higher on Pro |
| `CRON_SECRET` | Protects the scheduled job |

The product owner manages Atlas, including its region, network access and backups. Vercel must be able to reach the database, and the app should run in the Vercel region closest to it.

## Cost and growth

Test weddings can run on free plans. Email is the first cost to expect as weddings get bigger.

| Service | Starting cost | When it grows |
| --- | --- | --- |
| Vercel | Free plan | Paid plan if usage or its terms require it |
| MongoDB Atlas | Managed by the product owner | Free clusters stop at [512 MB](https://www.mongodb.com/docs/atlas/reference/free-shared-limitations/) |
| Cloudflare R2 | Free up to [10 GB](https://developers.cloudflare.com/r2/pricing/), about 5 full weddings | About $15 a month for 500 full weddings (1,000 GB) |
| Resend | Free up to 100 emails a day | $20 a month for 50,000 emails |

A wedding with 500 families and 5 events can send about 3,000 emails: 500 invitations and 2,500 reminders. The Pro plan covers about 16 weddings of that size each month.

## Build order

1. Project setup, database, login and permissions
2. Wedding setup, team, events and schedule
3. Tasks, expenses, vendors and dashboard
4. Family invitations, private links and RSVP
5. Batch email and 2-day reminders
6. Wedding website, themes and live stream
7. Photo upload, QR codes, approval and gallery
8. Testing with one real wedding

## Open points

- [ ] **Vercel plan:** confirm that the free plan’s terms allow a public product before launch.
- [ ] **Email domain:** add Resend’s DNS records to the product’s domain, so emails are trusted.
- [ ] **Wrong bride or groom email:** proposed answer is to allow a correction until that person sets up their login.
- [ ] **When to pay for email:** move to Resend Pro before the first wedding with 100 or more families with email.
