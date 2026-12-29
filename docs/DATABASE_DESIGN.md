# The Wedding Desk: database design

29 Dec 2026 · @Sahad

## Database at a glance

The MongoDB database has 14 collections, and almost all of them hang off one wedding. Each family is a single invitation record that holds its events and replies.

![Diagram: Almost everything belongs to one wedding (collections and relationships · 12 of 14 collections)](images/chart-4a5ba5e164c3886c.png)

+ sessions, authTokens · Logins, email links
+ users · One login each
+ memberships · Roles per wedding
+ weddings (highlighted) · Couple, theme
+ tasks · Who and when
+ expenses · Amounts paid
+ vendors · Saved contacts
+ events · Date and venue
+ invitations · One per family
+ photos · Album per event
+ emailJobs · Sending queue
+ An arrow points from one record to its many.
+ Two arrowheads mean many on both sides.
+ users → sessions, authTokens
+ users → memberships
+ weddings → memberships
+ events ↔ invitations: eventIds
+ events → photos
+ invitations → emailJobs
+ weddings → tasks; expenses; vendors; events; invitations

Two small collections aren’t drawn, because they don’t belong to a wedding: `emailUsage` counts emails sent each day, and `rateLimits` slows repeated attempts. Photo files stay in Cloudflare R2, so MongoDB holds only their details.

## Rules used in every collection

- **Separate weddings:** each record that belongs to a wedding has a `weddingId`, and every team query filters by it.
- **IDs:** `_id` and all fields ending in `Id` are MongoDB ObjectIds, except `youtubeVideoId`, `providerId` and `batchId`, which are text.
- **Moments in time**, such as an event start, are dates stored in UTC and shown in Indian time.
- **Calendar days**, such as a due date, are text like `2027-02-14`, so they never shift between time zones.
- **Money** is a whole number of paise. ₹1,500 is stored as `150000`.
- **Checking:** the app checks every record with Zod before saving it.
- **Timestamps:** main records have `createdAt` and `updatedAt`. The tables below leave them out.

A field marked “optional” is stored as `null` when empty.

## Accounts

Only the wedding team has accounts. Guests are never stored as users.

### users

| Field | Type | Notes |
| --- | --- | --- |
| `name` | text |  |
| `email` | text | Lower case, unique |
| `passwordHash` | text, optional | Empty until the person sets up their login |
| `emailVerifiedAt` | date, optional |  |

### sessions

| Field | Type | Notes |
| --- | --- | --- |
| `tokenHash` | text | Hash of the cookie token, never the token itself |
| `userId` | ObjectId |  |
| `expiresAt` | date | 30 days; MongoDB deletes the record after this |

### authTokens

| Field | Type | Notes |
| --- | --- | --- |
| `tokenHash` | text | Deleted once used |
| `userId` | ObjectId |  |
| `type` | `verify`, `setup` or `reset` |  |
| `expiresAt` | date | 1 hour for reset, 7 days for setup and verify |

## Weddings and team

### weddings

| Field | Type | Notes |
| --- | --- | --- |
| `slug` | text | Used in the website address, unique |
| `brideName`, `groomName` | text | Names shown on the website and invitations |
| `weddingDate` | calendar day | Used for the countdown |
| `city` | text |  |
| `story` | text, optional |  |
| `couplePhotoKey` | text, optional | File location in R2 |
| `theme` | one of 4 themes |  |
| `published` | true or false | Whether the website is public |
| `youtubeVideoId` | text, optional | Taken from the pasted link |
| `customExpenseCategories` | list of text | Added to the ready-made categories |
| `storageUsedBytes` | number | Includes uploads in progress |
| `storageLimitBytes` | number | 2 GB at the start |

### memberships

One record links one person to one wedding.

| Field | Type | Notes |
| --- | --- | --- |
| `weddingId` | ObjectId |  |
| `userId` | ObjectId |  |
| `roles` | list of `admin`, `bride`, `groom`, `manager` | A bride who creates the wedding has `bride` and `admin` |

The database allows one bride and one groom per wedding, and any number of admins and managers. The app refuses to remove a bride or groom membership.

## Planning

Every record in this section also has a `weddingId`.

### events

| Field | Type | Notes |
| --- | --- | --- |
| `type` | `haldi`, `mehndi`, `sangeet`, `wedding`, `reception` or `custom` |  |
| `name` | text |  |
| `startsAt` | date | Date and time together |
| `venue` | text |  |
| `mapUrl`, `notes` | text, optional |  |
| `schedule` | list of `{ time, title }` | Such as `10:30`, Muhurtham |
| `uploadToken` | text | Used in the event’s QR code, unique |

### tasks

| Field | Type | Notes |
| --- | --- | --- |
| `title` | text |  |
| `assignee` | `{ userId, name }`, optional | `userId` is empty for a typed name, such as an uncle |
| `dueDate` | calendar day, optional |  |
| `status` | `todo`, `in_progress` or `done` |  |

Overdue isn’t stored. The app works it out from the due date and status.

### expenses

| Field | Type | Notes |
| --- | --- | --- |
| `category` | text |  |
| `amountPaise` | whole number | Amount paid |
| `date` | calendar day |  |
| `note` | text, optional |  |
| `createdBy` | ObjectId |  |

Only admins, the bride and the groom can read this collection through the app.

### vendors

| Field | Type | Notes |
| --- | --- | --- |
| `name` | text |  |
| `category` | text |  |
| `phone` | text |  |
| `note` | text, optional |  |

## Guests

### invitations

One record is one family’s invitation. There is no separate collection for families, members or replies.

| Field | Type | Notes |
| --- | --- | --- |
| `weddingId` | ObjectId |  |
| `familyName` | text |  |
| `phone` | text |  |
| `email` | text, optional | No email means no reminders |
| `eventIds` | list of ObjectIds | Events this family is invited to |
| `design` | one of 4 designs |  |
| `token` | text | Used in the private link, unique |
| `replies` | list, at most one per event | See below |
| `invitationEmail` | `{ status, sendNumber, updatedAt }` | `not_sent`, `queued`, `sent`, `delivered` or `failed` |

Each reply holds `eventId`, `status` (`coming` or `not_coming`), `headcount` and `repliedAt`.

```json
{
  "familyName": "Nair family",
  "phone": "+910000000000",
  "email": "family@example.com",
  "eventIds": ["<haldi>", "<reception>"],
  "design": "design-1",
  "token": "<random token>",
  "replies": [
    { "eventId": "<reception>", "status": "coming", "headcount": 4, "repliedAt": "2027-01-20T06:30:00Z" }
  ],
  "invitationEmail": { "status": "delivered", "sendNumber": 1, "updatedAt": "2027-01-18T04:00:00Z" }
}
```

### photos

| Field | Type | Notes |
| --- | --- | --- |
| `weddingId`, `eventId` | ObjectId | The event is the album |
| `key`, `thumbnailKey` | text | File locations in R2 |
| `sizeBytes`, `width`, `height` | number | Size includes the thumbnail |
| `status` | `uploading`, `pending` or `approved` | QR uploads wait as `pending`; team uploads go to `approved` |
| `source` | `team` or `qr` |  |
| `uploadedBy` | ObjectId, optional | Empty for QR uploads |
| `approvedBy` | ObjectId, optional |  |

Rejecting a photo deletes its files and record, and frees the space.

## System records

### emailJobs

One record is one email waiting to be sent or already sent. The sender takes 100 at a time, so 500 families make 5 batches.

| Field | Type | Notes |
| --- | --- | --- |
| `weddingId`, `invitationId` | ObjectId |  |
| `eventId` | ObjectId, optional | Reminders only |
| `kind` | `invitation` or `reminder` |  |
| `priority` | 1 or 2 | Reminders are 1 and go first |
| `to` | text |  |
| `content` | `{ subject, html }`, optional | Saved when a batch is taken, so a retry is identical; cleared after sending |
| `dedupeKey` | text | Unique; prevents duplicates |
| `status` | `queued`, `sending`, `sent`, `delivered` or `failed` |  |
| `attempts` | number | Fails after 5 |
| `nextAttemptAt` | date |  |
| `lockedUntil` | date, optional | A batch stuck past this time is retried |
| `batchId`, `providerId`, `lastError` | text, optional | `providerId` matches Resend’s delivery reports |
| `finishedAt` | date, optional | The record is deleted 90 days later |

The unique keys are:

- Invitation: `invitation:<invitationId>:<sendNumber>`
- Reminder: `reminder:<invitationId>:<eventId>:<event day>`

Login setup and password reset emails are sent straight away and never stored here, because they contain secret links. They still count towards the daily limit.

### emailUsage

| Field | Type | Notes |
| --- | --- | --- |
| `day` | calendar day in UTC | Unique; Resend’s daily limit resets at midnight UTC |
| `sentCount` | number | Checked before each batch |

### rateLimits

| Field | Type | Notes |
| --- | --- | --- |
| `key` | text | Such as login attempts for one email address |
| `count` | number |  |
| `expiresAt` | date | MongoDB deletes the record after this |

## Indexes

These 30 indexes were created and tested on MongoDB 8.0. The script can be run again safely.

```javascript
// Accounts
db.users.createIndex({ email: 1 }, { unique: true });
db.sessions.createIndex({ tokenHash: 1 }, { unique: true });
db.sessions.createIndex({ userId: 1 });
db.sessions.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
db.authTokens.createIndex({ tokenHash: 1 }, { unique: true });
db.authTokens.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });

// Weddings and team
db.weddings.createIndex({ slug: 1 }, { unique: true });
db.memberships.createIndex({ weddingId: 1, userId: 1 }, { unique: true });
db.memberships.createIndex({ userId: 1 });
db.memberships.createIndex({ weddingId: 1 }, { name: "one_bride", unique: true, partialFilterExpression: { roles: "bride" } });
db.memberships.createIndex({ weddingId: 1 }, { name: "one_groom", unique: true, partialFilterExpression: { roles: "groom" } });

// Planning
db.events.createIndex({ weddingId: 1, startsAt: 1 });
db.events.createIndex({ startsAt: 1 });
db.events.createIndex({ uploadToken: 1 }, { unique: true });
db.tasks.createIndex({ weddingId: 1, status: 1, dueDate: 1 });
db.expenses.createIndex({ weddingId: 1, date: -1 });
db.vendors.createIndex({ weddingId: 1, category: 1 });

// Guests
db.invitations.createIndex({ token: 1 }, { unique: true });
db.invitations.createIndex({ weddingId: 1, eventIds: 1 });
db.invitations.createIndex({ weddingId: 1, familyName: 1 });
db.photos.createIndex({ weddingId: 1, eventId: 1, status: 1, createdAt: -1 });
db.photos.createIndex({ status: 1, createdAt: 1 });

// System
db.emailJobs.createIndex({ dedupeKey: 1 }, { unique: true });
db.emailJobs.createIndex({ status: 1, priority: 1, nextAttemptAt: 1 });
db.emailJobs.createIndex({ batchId: 1 });
db.emailJobs.createIndex({ providerId: 1 });
db.emailJobs.createIndex({ finishedAt: 1 }, { expireAfterSeconds: 7776000 });
db.emailUsage.createIndex({ day: 1 }, { unique: true });
db.rateLimits.createIndex({ key: 1 }, { unique: true });
db.rateLimits.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
```

Three indexes serve scheduled work: `events.startsAt` finds events 2 days away, `emailJobs` status and priority finds the next batch, and `photos` status finds unfinished uploads.

## Keeping data correct

### Changes made together

These run in one transaction, so either everything is saved or nothing is.

| Action | What changes together |
| --- | --- |
| Create a wedding | Wedding, creator’s membership, ready-made tasks |
| Remove a family from an event | Event ID, that event’s reply, any waiting reminder |
| Delete an event | The event, its ID and replies in every invitation, waiting reminders |
| Delete an invitation | The invitation and its waiting emails |
| Remove a manager or admin | The membership; their tasks keep the name but lose the user link |

### Changes at the same moment

- **RSVP:** a new reply replaces the old one in a single update, and only if the family is invited to that event.
- **Storage:** space is reserved in a single update that fails if it would pass the limit. Unfinished uploads give it back after 1 hour.
- **Email batches:** a batch is marked with its own ID before sending, so two runs can’t send the same job.
- **Daily email limit:** space is reserved before sending, and a batch shrinks to what is left for the day.

### What can’t be deleted

- A wedding, or the bride’s or groom’s membership.
- An event that still has photos. The team must delete the photos first, so none are lost by accident.

ℹ️ Transactions need a replica set. Atlas clusters already are one, but a local MongoDB must be started as a single-node replica set.

## Size estimate

A very large wedding uses about 4 MB of database space, so a free 512 MB Atlas cluster has room for about 100 of them. This was measured with sample data for 500 families, 5 events and 4,000 photos.

| Collection | Records per wedding | Data and indexes |
| --- | --- | --- |
| `emailJobs` | 3,000 | 1.9 MB, removed 90 days after sending |
| `photos` | 4,000 | 1.6 MB |
| `invitations` | 500 | 0.5 MB |

The other collections are small by comparison. At 500 weddings of this size, the database would reach about 2 GB and need a paid cluster.

## Open points

- [x] **Events with photos:** proposed rule is that an event can’t be deleted until its album is empty.
- [x] **Largest family reply:** proposed limit is 50 people for each event, to catch typing mistakes.
- [x] **Theme and design names:** the 4 values are fixed once the designs are chosen.
