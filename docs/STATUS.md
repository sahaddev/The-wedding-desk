# The Wedding Desk: project status

Last updated: 30 Dec 2026

The Wedding Desk is a free website where Indian couples and their families plan every wedding event in one place. Guests won't need an account: they will use a private link to see their invitation, reply, watch the live stream and share photos.

**Right now:** the project setup and the home page are done. Nobody can sign up or log in yet, and none of the planning features work yet. **Login and sign-up come next.**

## Progress

This follows the build order in [SYSTEM_DESIGN.md](SYSTEM_DESIGN.md). The home page is not a separate step there, so it is listed first.

| Step | What it covers | Status |
| --- | --- | --- |
| – | Home page | Done |
| 1 | Project setup, database, login and permissions | In progress: login is left |
| 2 | Wedding setup, team, events and schedule | Not started |
| 3 | Tasks, expenses, vendors and dashboard | Not started |
| 4 | Family invitations, private links and RSVP | Not started |
| 5 | Batch email and 2-day reminders | Not started |
| 6 | Wedding website, themes and live stream | Not started |
| 7 | Photo upload, QR codes, approval and gallery | Not started |
| 8 | Testing with one real wedding | Not started |

## What is done

### Home page

- The public page that introduces the product, at `/`.
- It describes features that are planned, not ones that already work.
- "Log in" and "Create your wedding" open simple pages saying they aren't open yet.

### Project setup

- **App:** a Next.js project with the design colours and error pages in place.
- **Database:** the connection, a local database for development, and the indexes (fast lookups and no-duplicate rules) for all 14 planned collections.
- **Permissions:** the check for who may do what in a wedding, such as keeping managers out of expenses. No feature uses it yet, because there are none.
- **Input checks:** shared checks for text, money, dates and IDs, with clear error messages.
- **Automatic tests:** they cover the database, permissions, input checks and error handling.

## What is next

Finish step 1: sign-up, login, email verification, password reset and the link that lets an invited team member set up their login.

## Still to decide or do before launch

- Confirm that the hosting plan (Vercel) allows a public product.
- Set up the product's domain for sending email.
- Check that the name and domain are available.
- Write a checklist for deleting a couple's data when they ask.

## Where to read more

- [README.md](../README.md): how to run the project
- [PRD.md](PRD.md): what the product will do
- [decisions.md](decisions.md): the product owner's decisions, which win over the other documents

## Keeping this file current

When a piece of work is finished, change its status in the table, add it under "What is done", update "What is next" and change the date at the top. Mark something as done only when it works in the app.
