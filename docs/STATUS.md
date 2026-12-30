# The Wedding Desk: project status

Last updated: 30 Dec 2026

The Wedding Desk is a free website where Indian couples and their families plan every wedding event in one place. Guests won't need an account: they will use a private link to see their invitation, reply, watch the live stream and share photos.

**Right now:** the home page, sign-up, login, logout, creating a wedding, planning its events and keeping its task list work on a developer's computer. The site isn't online yet, and the other planning features are still to be built.

## Progress

This follows the build order in [SYSTEM_DESIGN.md](SYSTEM_DESIGN.md). The home page is not a separate step there, so it is listed first.

| Step | What it covers | Status |
| --- | --- | --- |
| – | Home page | Done |
| 1 | Project setup, database, login and permissions | In progress: account emails and password reset are left |
| 2 | Wedding setup, team, events and schedule | In progress: a wedding can be created; its details can be edited, including the time and place; events and their timelines work; the team is left |
| 3 | Tasks, expenses, vendors and dashboard | In progress: tasks work; the dashboard shows the countdown, upcoming events and tasks; expenses and vendors are left |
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
- **Not included yet:** the couple photo, love story and team.

### Editing wedding details

- **Where:** "Edit details" on the dashboard opens `/weddings/[id]/edit`. Without a date, the countdown card links there too.
- **What can change:** the couple's names, the date (including "We haven't decided yet") and the city, with the same checks as onboarding. The start time, venue, full address and Google Maps link are optional. The time zone is India unless someone changes it.
- **Live preview:** an invitation card shows what is being typed, with a gold dot beside each change that isn't saved. It is beside the form on large screens and above it on phones and tablets.
- **Shared with the Wedding event:** the date, start time, venue and map link are the same in both places. The address is shown only on the edit page. A new start time that the event's end time doesn't fit clears that end time, and the page says so.
- **Reminder:** after the wedding date moves, a message names the other events and their dates, because they don't move by themselves.
- **Who:** everyone in the wedding's team. If two people edit at once, the later one sees what the other changed and keeps what they typed before saving again.
- **Lost connection:** here and in onboarding, a message appears and the answers stay.
- **Double-clicks:** in every form of the site, a second click while something is being sent does nothing.
- **Unsaved changes:** leaving the page asks first, here and in events. In older browsers, the Back button can still leave without asking.

### Events

- **Where:** "Events" in the side menu opens `/weddings/[id]/events`, for the whole wedding team. It lists every event by day, then time.
- **Adding:** quick buttons suggest Haldi, Mehndi, Sangeet, Wedding and Reception, or the team can add its own. Only the name and date are required. Choosing another kind keeps what was typed. The start and end time, venue, Google Maps link and team notes are optional. An event can last up to 16 hours, and an end after midnight says "next day".
- **Event page:** the details, and a timeline of the day whose steps can be added, changed, or removed after a question. Early-morning steps of an evening event come last and say "Next day". Events can be edited, or deleted after a question.
- **The Wedding event:** it starts from the wedding's own details, and the two always stay the same. There can be only one. Deleting it leaves the wedding's details as they are.
- **Two people at once:** nobody's save silently undoes someone else's, in events and in timeline steps.
- **Not included yet:** choosing which families come, reminders, photos and QR codes. Guests can't see events yet.

### Tasks

- **Where:** "Tasks" in the side menu opens `/weddings/[id]/tasks`, for the whole wedding team.
- **Ready-made list:** a wedding without tasks is offered 12 common ones, such as "Book the venue". The team unticks what it doesn't want and adds the rest, or starts with an empty list.
- **A task:** only its name is required. Who is doing it, the due date and a linked event are optional. The person can be a team member or any typed name. A typed name keeps one spelling: correcting it on one task corrects it on the others, and a message says so. The status is to do, in progress or done.
- **The list:** grouped into overdue, due soon (the next 14 days), later, no due date and done. It can be filtered by person and by status, and a task can be ticked off in the list.
- **Adding and editing:** in a panel at the side, or the full screen on a phone. Deleting asks first. Leaving with unsaved changes asks first, and a lost connection keeps what was typed.
- **Two people at once:** nobody's save silently undoes someone else's.
- **Deleting an event** keeps the tasks linked to it, without the link.
- **Not included yet:** reminders about tasks. Until the team can be added, the list of team members shows only the person who created the wedding.

### Dashboard screen

- **Where:** `/weddings/[id]`, for the wedding's team only. It has its own layout for phones.
- **Works now:** the couple's names, city, date and countdown, the next three events that aren't over yet, the number of unfinished and overdue tasks, the next three tasks, the person's name and role, and logging out. People in several weddings' teams can also switch between them.
- **Not included yet:** families invited, total spent and replies say "Opening soon" and show no figures. Their menu items are greyed out with "Soon" until each page is built.
- **Managers** don't see the total spent card, or Expenses and Team in the menu. Nobody can be added as a manager yet.

### Project setup

- **App:** a Next.js project with the design colours and error pages in place.
- **Database:** the connection, a local database for development, and the indexes (fast lookups and no-duplicate rules) for all 14 planned collections. After the change for events, run `npm run db:indexes` once.
- **Permissions:** the check for who may do what in a wedding, such as keeping managers out of expenses. The dashboard uses it.
- **Input checks:** shared checks for text, money, dates and IDs, with clear error messages.
- **Automatic tests:** they cover the database, accounts, weddings, events, tasks, permissions, input checks and error handling.

## What is next

- **Step 2:** the team: adding the bride, groom, admins and managers.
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
