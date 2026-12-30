# The Wedding Desk: project status

Last updated: 30 Dec 2026

The Wedding Desk is a free website where Indian couples and their families plan every wedding event in one place. Guests won't need an account: they will use a private link to see their invitation, reply, watch the live stream and share photos.

**Right now:** the home page, sign-up, login, logout and creating a wedding work on a developer's computer. The dashboard screen is there too, but the site isn't online yet and none of the planning features work yet.

## Progress

This follows the build order in [SYSTEM_DESIGN.md](SYSTEM_DESIGN.md). The home page is not a separate step there, so it is listed first.

| Step | What it covers | Status |
| --- | --- | --- |
| – | Home page | Done |
| 1 | Project setup, database, login and permissions | In progress: account emails and password reset are left |
| 2 | Wedding setup, team, events and schedule | In progress: a wedding can be created; its details can be edited, including the time and place; the team and events are left |
| 3 | Tasks, expenses, vendors and dashboard | In progress: the dashboard screen is built, without figures; tasks, expenses and vendors are left |
| 4 | Family invitations, private links and RSVP | Not started |
| 5 | Batch email and 2-day reminders | Not started |
| 6 | Wedding website, themes and live stream | Not started |
| 7 | Photo upload, QR codes, approval and gallery | Not started |
| 8 | Testing with one real wedding | Not started |

## What is done

### Home page

- The public page that introduces the product, at `/`.
- It describes features that are planned, not ones that already work.
- "Log in" and "Create your wedding" open the login and sign-up pages.

### Sign-up, login and logout

- **Sign up** at `/signup` with a name, email and password of at least 10 characters. The person is logged in straight away.
- **Log in** at `/login`. A login lasts 30 days. Wrong details show one message that doesn't say which part was wrong. After 5 failures in 15 minutes, that email has to wait until the 15 minutes are over.
- **Limits per internet address:** 20 sign-up attempts an hour, and 100 failed logins in 15 minutes.
- **After login**, someone without a wedding goes to the steps for creating one. Someone with a wedding goes straight to its dashboard. Only a person in several weddings' teams sees a list to choose from.
- **Safety:** passwords and login tokens are stored only as hashes.
- **Not included yet:** emails aren't verified, and "Forgot password?" opens a page saying it isn't open yet.

### Creating a wedding

- **Three steps** at `/weddings/new`: who the person is (bride, groom or family member), the couple's names, then the wedding date and city. The date can be up to 5 years ahead, or "We haven't decided yet".
- **Finish screen:** the couple's names and the days left until the wedding. Without a date, there is no countdown.
- **One wedding per person:** someone who is already in a wedding's team can't create one.
- **Roles:** whoever creates the wedding becomes its admin. A bride or groom gets that role as well.
- **Next:** "Open our wedding" on the finish screen opens the dashboard.
- **Not included yet:** the couple photo, love story, team, events and ready-made task list.

### Editing wedding details

- **Where:** "Edit details" on the dashboard opens `/weddings/[id]/edit`. Without a date, the countdown card links there too.
- **What can change:** the couple's names, the date (including "We haven't decided yet") and the city, with the same checks as onboarding. The start time, venue, full address and Google Maps link are optional. The time zone is India unless someone changes it.
- **Live preview:** an invitation card shows what is being typed, with a gold dot beside each change that isn't saved. It is beside the form on large screens and above it on phones and tablets.
- **Not shown elsewhere yet:** only the edit page shows the time, venue, address and map link.
- **Who:** everyone in the wedding's team. If two people edit at once, the later one sees what the other changed and keeps what they typed before saving again.
- **Lost connection:** here and in onboarding, a message appears and the answers stay.

### Dashboard screen

- **Where:** `/weddings/[id]`, for the wedding's team only. It has its own layout for phones.
- **Works now:** the couple's names, city, date and countdown, the person's name and role, and logging out. People in several weddings' teams can also switch between them.
- **Not included yet:** families invited, tasks, total spent, upcoming events and replies say "Opening soon" and show no figures. Their menu items are greyed out with "Soon" until each page is built.
- **Managers** don't see the total spent card, or Expenses and Team in the menu. Nobody can be added as a manager yet.

### Project setup

- **App:** a Next.js project with the design colours and error pages in place.
- **Database:** the connection, a local database for development, and the indexes (fast lookups and no-duplicate rules) for all 14 planned collections.
- **Permissions:** the check for who may do what in a wedding, such as keeping managers out of expenses. The dashboard uses it.
- **Input checks:** shared checks for text, money, dates and IDs, with clear error messages.
- **Automatic tests:** they cover the database, accounts, weddings, permissions, input checks and error handling.

## What is next

- **Step 2:** events, then the team. The wedding event should become the only place that holds the time and venue, with the edit page changing that event, so the two can never disagree.
- **Step 1:** email verification, password reset and the link that lets an invited team member set up their login. All three need email to be set up.

## Still to decide or do before launch

- Decide who may see the exact time and place. The suggestion is the team and invited families only. Until then, only the team sees them.
- Turn on email verification. Until then, sign-up accepts an email without checking who owns it.
- Once email is built, make sign-up give the same answer whether or not an email has an account. Today it says when one already does.
- Set up the online database (MongoDB Atlas) and create its indexes, as [README.md](../README.md) explains. Development uses a local one.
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
