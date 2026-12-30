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

## Creating a wedding

- **Undecided date (30 Dec 2026):** the wedding date can be left as "We haven't decided yet". The countdown stays hidden until there is a date.
- **Date limit (30 Dec 2026):** a wedding date can be a few years ahead at most, so a mistyped year is refused. It is set to 5 years for now, in `src/lib/dates.ts`.
- **Editing details (30 Dec 2026):** the names, date and city can be edited after onboarding, by the whole team. So can an optional start time, venue, address and Google Maps link, and the time zone, which is India unless changed.
- **Weddings outside India (30 Dec 2026):** the countdown changes at midnight where the wedding is. The limits on the date (today or later, up to 5 years ahead) follow the day in India.
- **Map links (30 Dec 2026):** only secure Google Maps links are accepted, because invited families will open them.
- **Open: who sees the exact time and place.** The suggestion is the team and invited families only, never the public website. Until this is decided, only the team sees them.
- **Two people editing (30 Dec 2026):** a save never silently undoes someone else's. The later person sees what changed, keeps what they typed, and saves again.
- **One wedding per person (30 Dec 2026):** someone who is already in a wedding's team can't create one. The server refuses it, and no page offers it.
- **After login (30 Dec 2026):** a person without a wedding goes to onboarding, then the dashboard. A person with a wedding goes straight to its dashboard. Only someone in several weddings' teams sees a list to choose from.
- **What it asks (30 Dec 2026):** who the person is, the couple's names, the date and the city. The couple photo, love story, team and events are added later.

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
