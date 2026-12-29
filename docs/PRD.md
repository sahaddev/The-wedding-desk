# The Wedding Desk: version 1 PRD

28 Dec 2026 · @Sahad

## Summary

The Wedding Desk is a free, mobile-friendly website where Indian couples and their families organise every wedding event in one place. The family plans events, tasks, expenses and vendors. Guests use a private link to see their invitation, reply, watch the live stream and share photos, without creating an account.

Version 1 is a website only. It serves many weddings at once, and each wedding’s data is kept separate.

## Problem and goals

An Indian wedding is several events, such as Haldi, Mehndi, Sangeet, the wedding and the reception, often with a different guest list for each. Families need to keep plans, spending, invitations and photos together, and relatives who can’t travel still want to take part.

**Goals for version 1**

- A family can set up a wedding and share the planning work.
- Each invited family sees only the events it is invited to.
- Families with an email address are reminded 2 days before each event.
- Relatives who are away can watch live.
- Everyone can add photos by scanning a QR code.

**What to measure after launch** (targets to be set)

- Weddings created, and how many go on to send invitations
- Share of invited families that reply
- Share of reminder emails delivered
- Photos uploaded per wedding

## Roles and permissions

Admins, the bride and the groom have the same full access. Managers do everything except see expenses and change who the admins and managers are.

| Action | Admin | Bride and groom | Manager | Guest |
| --- | --- | --- | --- | --- |
| Log in with an account | Yes | Yes | Yes | No account needed |
| Edit wedding details, website and live stream | Yes | Yes | Yes | No |
| Manage events, schedule and tasks | Yes | Yes | Yes | No |
| Manage invitations and see replies | Yes | Yes | Yes | No |
| Save and edit vendors | Yes | Yes | Yes | No |
| See and add expenses | Yes | Yes | No | No |
| Add or remove admins and managers | Yes | Yes | No | No |
| Upload photos | Yes | Yes | Yes | Yes, by QR code |
| Approve guest photos | Yes | Yes | Yes | No |
| Reply to an invitation | No | No | No | Yes, by private link |

- An admin is a family member. A wedding can have several admins and several managers.
- Nobody can remove the bride or groom, or delete the wedding. The website offers neither option.

### Which link opens what

| Link | Who has it | What it opens |
| --- | --- | --- |
| Family private link | One invited family | Wedding website, that family’s events, RSVP, and photos from those events |
| General website link | Anyone | Wedding website without event details |
| Live stream link | Anyone | The live video |
| Event QR code | Anyone who scans it | Photo upload page for that event |

## Main user journeys

### Setting up a wedding

1. A family member, or the bride or groom, signs up and creates the wedding. That person becomes its admin.
2. The admin adds the bride, groom, wedding date, city, couple photo and story.
3. The admin adds other admins and managers. Each person gets an email to set up their login.
4. The team adds events and adjusts the ready-made task list.

### Inviting a family

1. A team member creates one invitation for the family and selects its events.
2. The invitation goes out by email, or the team member copies the private link and shares it.
3. The family opens the link, sees its events and replies for each one.
4. The dashboard totals update.
5. If the family has an email address, it gets a reminder 2 days before each event.

### Sharing photos

1. The team prints or displays the event’s QR code at the venue.
2. A guest scans it and uploads photos without logging in.
3. A team member approves the photos.
4. Families invited to that event view and download them.

## Feature requirements

Version 1 has 12 feature areas, on top of the roles above. Each one lists what it must do, then how to tell it is done.

### 1. Sign-up and wedding setup

- Sign up and log in with email and password, and reset a forgotten password.
- Whoever creates the wedding becomes its admin, including a bride or groom.
- Record the bride, groom, wedding date, city, couple photo and story.
- Email the bride, groom, admins and managers a link to set up their login.

**Done when:** a new user can create a wedding and add a manager, and that manager can log in but can’t open expenses.

### 2. Dashboard

- Wedding countdown and upcoming events
- Pending and overdue tasks
- Families invited and RSVP totals
- Total spent, shown only to admins, the bride and the groom

**Done when:** every figure matches its own section, and a manager never sees the total spent.

### 3. Events and schedule

- Add Haldi, Mehndi, Sangeet, Wedding, Reception or a custom event.
- Record the date, time, venue, map link and notes.
- Add timings within an event, such as muhurtham and lunch.

**Done when:** a change to an event shows on the page of every family invited to it.

### 4. Task planner

- Start each wedding with a ready-made list of common tasks, which can be edited or deleted.
- Give each task an assigned person, a due date and a status: to do, in progress or done.
- Assign a task to a team member, or type any name, such as an uncle.
- Filter by person or status.

**Done when:** a new wedding opens with the ready-made list, and unfinished tasks past their due date show as overdue.

### 5. Expense tracker

- Record the category, amount paid in ₹, date and an optional note.
- Provide ready-made categories, such as venue, food, clothes and jewellery, plus custom ones.
- Show totals overall and by category.

**Done when:** totals update after every change, and managers and guests can’t reach expenses, even with a direct link.

### 6. Family invitations

- Create one invitation per family, with no list of individual members.
- Record the family name, phone, optional email and the events the family is invited to.
- Offer 4 designs with the couple’s names, photo and event details.
- Send by email, or copy the private link to share by hand.
- Show whether the invitation email was sent.
- Search invitations, and filter by event.

**Done when:** a family invited only to the reception sees the reception and no other event.

### 7. RSVP

- Families reply from their private link, separately for each event.
- A reply is coming or not coming, plus the number of people.
- Families can change their reply.
- The team sees totals for each event.

**Done when:** a changed reply replaces the old one in the totals.

### 8. Reminders

- Send an automatic email 2 days before each event.
- Send it to every invited family with an email address, whatever its RSVP.
- Send nothing to families without an email address.

**Done when:** each invited family with an email gets one reminder per event, and a moved event uses its new date.

### 9. Wedding website

- Give every wedding a mini website with its own link.
- Offer 4 themes that match the invitation designs, with a preview before publishing.
- Show the couple’s names, photo, story, countdown, live stream and photos.
- Show events only when the site is opened from a family’s private link, and only that family’s events.

**Done when:** the general link shows no event name, date, time or venue.

### 10. Live stream

- The team pastes a YouTube Live link.
- Each wedding has one common page where the video plays.
- Anyone with the link can watch without logging in.

**Done when:** the video plays on a phone that isn’t logged in, and the page shows a clear message before a stream is added.

### 11. Photo gallery and QR code

- Create an album and a QR code for each event, which can be downloaded for printing.
- Let anyone who scans the code upload photos to that album without logging in.
- Hold photos uploaded by QR code until the team approves them.
- Let families view and download photos from the events they are invited to.
- Apply a storage limit to each wedding, and say clearly when it is reached.

**Done when:** a photo uploaded by QR code stays hidden until approved, then appears in the right album.

### 12. Vendors

- Save vendors the family has already found and chosen.
- Record the name, category, phone number and an optional note.
- Edit, delete and filter by category.

**Done when:** a saved vendor can be found by category and called by tapping the phone number on a mobile.

## Privacy, quality and technical needs

- **Separate weddings:** nobody can see another wedding’s data, and the server checks permissions on every request.
- **Private links:** each link is long and impossible to guess. The team can replace one that was shared by mistake.
- **Search engines:** private links and photo upload pages stay out of search results.
- **Phones first:** every page works on a phone screen, including invitations, RSVP and photo upload.
- **Uploads:** only image files are accepted, with a size limit per photo.
- **Time zone:** event times and reminders use Indian time.
- **Data deletion:** if a couple asks for its data to be deleted, the website owner does it directly in the database.

**Outside services needed:** website hosting and a database, photo storage, an email sending service with a verified domain, and the couple’s own YouTube channel for live video.

## Out of scope for version 1

- Mobile app
- Vendor search, vendor sign-up, booking and payments
- Planned budget, balance due and bill photos
- Add to calendar
- Automatic WhatsApp or SMS messages
- Paid plans
- Deleting a wedding or removing the bride or groom

**Ideas for later:** automatic WhatsApp messages, regional languages, guest wishes and a gift (shagun) register.

## Risks

| Risk | Effect | Response |
| --- | --- | --- |
| A family forwards its private link | Others see that family’s events and can reply for it | Let the team replace the link |
| Invitation emails land in spam | Families miss invitations and reminders | Verify the sending domain; share the link by hand as a backup |
| Photo storage grows while the website is free | Running costs rise with no income | Storage limit per wedding |
| Unwanted photos arrive through the QR code | They could appear in the family’s gallery | Team approval before photos appear |
| The YouTube channel isn’t ready for live video | The stream can’t start on the day | Ask couples to set up and test the channel well before the wedding |

## Open items

These details need a decision before or during the build. Each has a proposed answer.

- [ ] **Storage limit per wedding:** set it after comparing storage prices.
- [ ] **Reminder time:** 9 am Indian time, 2 days before the event.
- [ ] **Photos on the general website link:** show only the couple’s own photos, because event albums could reveal private events.
- [ ] **Late invitations:** a family invited less than 2 days before an event gets the invitation but no reminder.
- [ ] **Name check:** confirm that the domain and trademark for The Wedding Desk are available before launch.
