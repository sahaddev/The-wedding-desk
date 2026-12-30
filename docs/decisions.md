# The Wedding Desk: decisions

Decided by the product owner on 29 Dec 2026.

Where a decision here differs from the PRD, system design, database design or API design, **this file wins**. Those four documents stay unchanged.

## Website and links

- **Countdown:** the wedding day is public through the countdown. Event details are not.
- **Photos on the general link:** show only the couple photo.
- **Before publishing:** family links and the live link work before the website is published.
- **New weddings:** each gets a generated website address and a default theme.
- **YouTube:** send it only the site's domain, never a private link.

## Email and reminders

- **Batches:** up to 100 emails each.
- **Account emails:** never queued. Part of the daily email limit is kept for them.
- **Reminder time:** reminders start at 9 am Indian time, 2 days before the event.
- **Late invitations:** record when each event was added to an invitation. A family added to an event after 9 am Indian time, 2 days before it, gets no reminder for it.
- **Moved events:** moving an event cancels its waiting reminders in the same transaction.

## Accounts and team

- **Wrong bride or groom email:** can be corrected until that person sets up their login.
- **Managers and the team list:** managers get only the names and IDs of team members, for assigning tasks.
- **Verify link:** there is a verify page and a way to resend the link.
- **Wrong passwords (30 Dec 2026):** 5 failures per email in 15 minutes, then that email waits until the 15 minutes are over.
- **Limits per internet address (30 Dec 2026):** 20 sign-up attempts an hour. Wrong logins are limited per address too, as well as per email.
- **Unverified accounts:** one that is added to a wedding gets a setup link, and its old password stops working.

## Photos and storage

- **Storage:** 2 GB per wedding, kept as a setting.
- **Couple photo:** its upload may have a temporary record without an event.
- **Confirmed photos:** move them to a new location, so an old upload link can't replace them.

## Data and content

- **Field names:** use the ones in the database design.
- **Ready-made tasks and categories:** Claude drafts them for the product owner's approval when those features are reached.
- **Designs:** the 4 designs come from the product owner.

## Before launch

- [ ] Write a deletion checklist that covers both MongoDB and R2.

## Technical setup

- **Database driver:** `mongodb` 7.10.1, not 8.0.0. Every package version is exact, with one npm lockfile.
- **Styling:** Tailwind CSS 4.3.5, with all design colours in `src/themes/colors.css`.
- **Local database:** a separate single-node replica set on port 27018.
- **Extra setting:** `EMAIL_TEST_RECIPIENTS` lists the addresses that preview deployments may email.
