# The wedding desk: API design

29 Dec 2026 · @Sahad

## How the API works

The website talks to its own server in three ways. There is no public API for other apps in version 1.

| Kind | Used for | Example |
| --- | --- | --- |
| Server action | Every form and button | `createEvent` |
| Page data function | Loading a page on the server | `getDashboard` |
| HTTP route | Photo uploads, the email job and the Resend webhook | `POST /api/uploads` |

Server actions and HTTP routes can both be called from outside the website. Each one therefore checks access and input itself, even when the button is hidden.

The rules live in the modules, not in the actions. If a mobile app comes later, HTTP routes can call the same module functions.

## Shared rules

### Who can call

| Label | Meaning |
| --- | --- |
| **Anyone** | No login needed |
| **User** | Logged in with a verified email |
| **Team** | Admin, bride, groom or manager of that wedding |
| **Full access** | Admin, bride or groom of that wedding |
| **Family link** | Holder of a valid invitation token |
| **QR code** | Holder of a valid event upload token |

Team and Full access calls always include a `weddingId`. Any other ID sent with it, such as an event or photo, must belong to the same wedding.

### Result shape

Every action returns one of these two shapes. HTTP routes return the same JSON with a matching status code.

```typescript
type Result<T> =
  | { ok: true; data: T }
  | {
      ok: false;
      error: {
        code: ErrorCode;
        message: string;                  // safe to show to the person
        fields?: Record<string, string>;  // problems with single form fields
      };
    };
```

### Error codes

| Code | HTTP status | When |
| --- | --- | --- |
| `INVALID_INPUT` | 400 | A field is missing or wrong |
| `INVALID_LOGIN` | 401 | Wrong email or password; never says which |
| `NOT_LOGGED_IN` | 401 | No valid session |
| `NOT_ALLOWED` | 403 | In the team, but the role isn’t enough |
| `NOT_FOUND` | 404 | Doesn’t exist, or belongs to a wedding the person isn’t part of |
| `LINK_EXPIRED` | 410 | A setup, verify or reset link is old or already used |
| `CONFLICT` | 409 | The change breaks a rule, such as adding a second bride |
| `STORAGE_FULL` | 409 | The wedding has reached its photo limit |
| `TOO_MANY_REQUESTS` | 429 | Too many attempts; try again later |
| `SERVER_ERROR` | 500 | Something failed on our side; details go to the logs only |

### Input formats

- **IDs** are text.
- **Money** is a whole number of paise, above 0.
- **Calendar days** look like `2027-02-14`.
- **Event times** are sent as Indian time, like `2027-02-14T10:30`, and the server converts them to UTC.
- **Text** is trimmed, and every text field has a maximum length.

## Accounts

Login sets a secure session cookie that lasts 30 days. No action ever returns a session token or password hash.

| Action | Who | Input | What it does |
| --- | --- | --- | --- |
| `signUp` | Anyone | name, email, password | Creates the account and emails a verify link |
| `verifyEmail` | Anyone | token | Confirms the email and logs the person in |
| `logIn` | Anyone | email, password | Starts a session |
| `logOut` | User | none | Ends this session |
| `requestPasswordReset` | Anyone | email | Emails a reset link that lasts 1 hour |
| `resetPassword` | Anyone | token, password | Saves the new password and ends all other sessions |
| `setUpLogin` | Anyone | token, password | First login for a person added by the team |

- `signUp` and `requestPasswordReset` give the same answer whether or not the email has an account.
- A link is used only when the person presses the button on its page. Email scanners that open links can’t use it up.
- Passwords have at least 10 characters.
- `signUp`, `logIn` and `requestPasswordReset` can return `TOO_MANY_REQUESTS`.

## Weddings and team

### Wedding, website and live stream

| Action | Who | Input | What it does |
| --- | --- | --- | --- |
| `createWedding` | User | brideName, groomName, weddingDate, city, creatorIs (`bride`, `groom` or `family`) | Creates the wedding and ready-made tasks; the creator becomes admin |
| `updateWedding` | Team | brideName, groomName, weddingDate, city, story | Saves the details |
| `updateWebsite` | Team | slug, theme, published | Changes the website address, theme or visibility |
| `setLiveStream` | Team | youtubeUrl, or empty to remove it | Saves the video from a YouTube link |

`updateWebsite` returns `CONFLICT` if another wedding uses the address. `setLiveStream` accepts only YouTube links.

### Team

| Action | Who | Input | What it does |
| --- | --- | --- | --- |
| `addCoupleMember` | Full access | role (`bride` or `groom`), name, email | Adds the login for the bride or groom |
| `correctCoupleEmail` | Full access | role, email | Fixes a wrong email, only until that person sets up their login |
| `addTeamMember` | Full access | role (`admin` or `manager`), name, email | Adds an admin or manager |
| `removeTeamMember` | Full access | userId | Removes an admin or manager |
| `resendSetupEmail` | Full access | userId | Sends a new setup link |

- A new person gets a setup email. Someone who already has an account gets the role straight away and a short notice.
- `addCoupleMember` returns `CONFLICT` if the wedding already has that bride or groom.
- `removeTeamMember` returns `CONFLICT` for the bride or groom, or when nobody with full access would be left who can log in.
- There is no action to delete a wedding.

## Planning

| Action | Who | Input | Notes |
| --- | --- | --- | --- |
| `createEvent`, `updateEvent` | Team | type, name, startsAt, venue, mapUrl, notes, schedule | Moving the date also moves its reminder |
| `deleteEvent` | Team | eventId | `CONFLICT` while the event has photos |
| `replaceEventQr` | Team | eventId | Makes a new QR code; the old one stops working |
| `createTask`, `updateTask` | Team | title, assignee, dueDate, status | Assignee is a team member or a typed name |
| `setTaskStatus` | Team | taskId, status | For quick changes from the list |
| `deleteTask` | Team | taskId |  |
| `createExpense`, `updateExpense` | **Full access** | category, amountPaise, date, note |  |
| `deleteExpense` | **Full access** | expenseId |  |
| `addExpenseCategory` | **Full access** | name | Adds a custom category |
| `createVendor`, `updateVendor` | Team | name, category, phone, note |  |
| `deleteVendor` | Team | vendorId |  |

Update actions also take the record’s ID. A manager who calls any expense action gets `NOT_ALLOWED`.

### Example: createEvent

```json
{
  "weddingId": "<wedding id>",
  "type": "reception",
  "name": "Reception",
  "startsAt": "2027-02-14T18:30",
  "venue": "Lakeside Hall",
  "mapUrl": "https://maps.google.com/...",
  "notes": null,
  "schedule": [
    { "time": "18:30", "title": "Guests arrive" },
    { "time": "20:00", "title": "Dinner" }
  ]
}
```

A successful call returns `{ "ok": true, "data": { "eventId": "<event id>" } }`.

## Invitations and RSVP

| Action | Who | Input | What it does |
| --- | --- | --- | --- |
| `createInvitation`, `updateInvitation` | Team | familyName, phone, email, eventIds, design | One invitation per family |
| `deleteInvitation` | Team | invitationId | Also cancels its waiting emails |
| `replaceInvitationLink` | Team | invitationId | Makes a new private link; the old one stops working |
| `sendInvitations` | Team | invitationIds, or `allUnsent` | Queues the emails and returns straight away |
| `resendInvitation` | Team | invitationId | Queues the invitation again |
| `submitRsvp` | Family link | token, eventId, status, headcount | Saves or changes the reply for one event |

- Removing an event from an invitation also removes that event’s reply and waiting reminder.
- `sendInvitations` returns how many emails were queued and which families have no email. Pressing Send twice doesn’t queue a second email.
- `submitRsvp` returns `NOT_FOUND` for an event the family isn’t invited to.
- `headcount` is 1 to 50 for `coming` and 0 for `not_coming`.

### Example: sendInvitations

```json
{
  "ok": true,
  "data": {
    "queued": 480,
    "noEmail": [{ "invitationId": "<id>", "familyName": "Nair family" }]
  }
}
```

## Photos

An upload takes three steps: ask for upload links, send the files straight to R2, then confirm.

### POST /api/uploads

**Who:** Team, or QR code. Up to 10 photos in one request.

```json
{
  "uploadToken": "<token from the QR code>",
  "files": [
    {
      "contentType": "image/jpeg",
      "sizeBytes": 480000,
      "thumbnailSizeBytes": 24000,
      "width": 2048,
      "height": 1536
    }
  ]
}
```

A logged-in team member sends `weddingId` and `eventId` instead of `uploadToken`.

```json
{
  "ok": true,
  "data": {
    "uploads": [
      {
        "photoId": "<photo id>",
        "photoUrl": "<upload link for the photo>",
        "thumbnailUrl": "<upload link for the thumbnail>",
        "expiresInSeconds": 600
      }
    ]
  }
}
```

- Files must be JPEG or WebP and no larger than 2 MB after the browser reduces them.
- Space is reserved before links are given out. `STORAGE_FULL` means that nothing was reserved.
- The browser then sends each file to its link with `PUT`.

### POST /api/uploads/complete

**Who:** the same person or QR code that asked for the links.

**Input:** `photoIds`, plus `uploadToken` or `weddingId`.

The server checks each file in R2. A good photo becomes `pending` for a QR upload or `approved` for a team upload. A missing or wrong file is removed and its space is given back. The reply lists the result for each photo.

### Couple photo

The team uses the same two routes with `"purpose": "couple"` and no `eventId`. The new photo replaces the old one on the wedding.

### Actions

| Action | Who | Input | What it does |
| --- | --- | --- | --- |
| `approvePhotos` | Team | photoIds | Shows the photos to invited families |
| `deletePhotos` | Team | photoIds | Rejects or deletes photos and frees the space |
| `getPhotoDownload` | Team or Family link | photoId, and token for a family | Returns a download link that lasts a few minutes |

`getPhotoDownload` returns `NOT_FOUND` to a family if the photo isn’t approved or belongs to an event they aren’t invited to.

## Page data

These functions run on the server while a page loads. Each returns only what its page shows.

### Team pages

| Function | Who | Returns |
| --- | --- | --- |
| `getMyWeddings` | User | Weddings the person belongs to, with their roles |
| `getDashboard` | Team | Countdown, upcoming events, pending and overdue tasks, families invited, RSVP totals; total spent for Full access only |
| `getEvents` | Team | Events with schedule, RSVP totals and QR code |
| `getTasks` | Team | Tasks, filtered by person or status |
| `getExpenses` | **Full access** | Expenses, total and total by category |
| `getInvitations` | Team | Invitations with private link, email status and replies; search by family name, filter by event, 50 per page |
| `getPhotos` | Team | An event’s photos, filtered by status, and storage used; 50 per page |
| `getVendors` | Team | Vendors, filtered by category |
| `getTeam` | Full access | Bride, groom, admins and managers, and who has set up their login |
| `getWebsiteSettings` | Team | Website address, theme, story, live stream and preview |

For a manager, `getDashboard` leaves out the total spent completely. It doesn’t return it as zero or hide it on the page.

### Guest pages

| Function | Who | Returns | Never returns |
| --- | --- | --- | --- |
| `getPublicWebsite` | Anyone, once published | Names, couple photo, story, countdown, theme, live stream link | Event names, times, venues or event photos |
| `getLivePage` | Anyone | Names and the YouTube video, or a “not started yet” message | Event details |
| `getFamilyPage` | Family link | The website, plus this family’s events, schedule, replies and approved photos | Other events, other families, phone numbers |
| `getUploadPage` | QR code | Couple’s names and the event name | Photos, guests or other events |

## System routes

Only Vercel and Resend call these routes. Any other caller is refused.

### POST /api/jobs/email

Vercel Schedules calls this every 15 minutes. The request must carry the `CRON_SECRET`.

1. From 9 am Indian time, add reminders for events 2 days away.
2. Return batches that got stuck to the queue.
3. Send waiting emails in batches of up to 100, until the queue is empty, the daily limit is reached or time is nearly up.
4. Remove photo uploads left unfinished for over 1 hour.

```json
{ "ok": true, "data": { "remindersAdded": 500, "sent": 500, "failed": 0, "waiting": 0 } }
```

Vercel says that runs can [overlap or arrive twice, and that a failed run isn’t retried](https://vercel.com/docs/schedules/concepts). Unique email keys and claimed batches make a repeat harmless, and the next run picks up what a failed one left.

### POST /api/webhooks/resend

Resend calls this when an email’s status changes. The app [checks the signature](https://resend.com/docs/webhooks/verify-webhooks-requests) against the unchanged request body before reading it.

| Resend event | Email becomes |
| --- | --- |
| `email.delivered` | `delivered` |
| `email.bounced`, `email.failed`, `email.suppressed` | `failed` |
| Anything else | No change |

The matching invitation shows the new status to the team. The route answers 200 for events it ignores, 400 for a bad signature, and handles repeated events safely.

## Open points

- [ ] **Countdown on the public website:** it reveals the wedding date, while the PRD says that the general link shows no event date. Proposed answer is to keep the countdown and treat the wedding day itself as public.
- [ ] **When replies close:** proposed answer is that families can change an RSVP until the event starts.
- [ ] **Attempt limits:** proposed limits are 5 failed logins per email in 15 minutes, and 3 reset emails per hour.
- [ ] **Photo uploads by QR code:** proposed limits are 100 photos per device and 1,000 per event each day.
