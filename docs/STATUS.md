# The Wedding Desk: project status

Last updated: 2 Jan 2027

The Wedding Desk is a free website where Indian couples and their families plan every wedding event in one place. Guests won't need an account: they will use a private link to see their invitation, reply, watch the live stream and share photos.

**Right now:** the home page, sign-up, login, logout, forgotten passwords, creating a wedding, planning its events, keeping its task list, recording expenses, saving vendors, adding a team, inviting families who reply through a private link, the wedding website with its live stream page, and photo albums with QR codes for guests work on a developer's computer. The site isn't online yet, and the other planning features are still to be built.

## Progress

This follows the build order in [SYSTEM_DESIGN.md](SYSTEM_DESIGN.md). The home page is not a separate step there, so it is listed first.

| Step | What it covers | Status |
| --- | --- | --- |
| – | Home page | Done |
| 1 | Project setup, database, login and permissions | In progress: login and password reset work; confirming an email after sign-up is left, and can wait for now |
| 2 | Wedding setup, team, events and schedule | Done |
| 3 | Tasks, expenses, vendors and dashboard | Done |
| 4 | Family invitations, private links and RSVP | Done. The page follows the website's theme. Links open only on the developer's computer until the site is online |
| 5 | Batch email and 2-day reminders | Not started |
| 6 | Wedding website, themes and live stream | Done, with all four themes and the couple photo |
| 7 | Photo upload, QR codes, approval and gallery | Done on a computer. Scanning a code with a real phone has to wait until the site is online |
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
- **Lost connection:** login, sign-up and logging out show a message, and what was typed stays.
- **Safety:** passwords and login tokens are stored only as hashes.
- **Not included yet:** sign-up doesn't check who owns an email address. The product owner decided on 30 Dec 2026 that this can wait.

### Forgotten password

- **Asking for a link** at `/reset`: the person types their email and gets a link that works once, for 1 hour. The page says the same thing whether or not the email has an account.
- **Choosing a new password** at `/reset/[token]`: this logs the person in, and logs them out on every other device.
- **Limits:** 3 links an hour for each email, and 20 an hour for each internet address.

### Creating a wedding

- **Three steps** at `/weddings/new`: who the person is (bride, groom or family member), the couple's names, then the wedding date and city. The date can be up to 5 years ahead, or "We haven't decided yet".
- **Finish screen:** the couple's names and the days left until the wedding. Without a date, there is no countdown.
- **One wedding per person:** each person can create one. Weddings that someone else added them to don't count. For them, "Create your own wedding" is in the side menu. A bride or groom whose family created the wedding doesn't see it.
- **Roles:** whoever creates the wedding becomes its admin. A bride or groom gets that role as well.
- **Next:** "Open our wedding" on the finish screen opens the dashboard.
- **Added later:** the couple photo and the love story, both on the Website page.

### Editing wedding details

- **Where:** "Edit details" on the dashboard opens `/weddings/[id]/edit`. Without a date, the countdown card links there too.
- **What can change:** the couple's names, the date (including "We haven't decided yet") and the city, with the same checks as onboarding. The start time, venue, full address and Google Maps link are optional. The time zone is India unless someone changes it.
- **Live preview:** an invitation card shows what is being typed, with a gold dot beside each change that isn't saved. It is beside the form on large screens and above it on phones and tablets.
- **Shared with the Wedding event:** the date, start time, venue and map link are the same in both places. The address is shown only on the edit page. A new start time that the event's end time doesn't fit clears that end time, and the page says so.
- **Reminder:** after the wedding date moves, a message names the other events and their dates, because they don't move by themselves.
- **Who:** everyone in the wedding's team. If two people edit at once, the later one sees what the other changed and keeps what they typed before saving again.
- **Lost connection:** here and in onboarding, a message appears and the answers stay.
- **Leaving during a save:** in every form, the save still finishes, and the person stays on the page they went to.
- **Double-clicks:** in every form of the site, a second click while something is being sent does nothing.
- **Unsaved changes:** leaving the page asks first, here and in events. In older browsers, the Back button can still leave without asking.

### Events

- **Where:** "Events" in the side menu opens `/weddings/[id]/events`, for the whole wedding team. It lists every event by day, then time.
- **Adding:** quick buttons suggest Haldi, Mehndi, Sangeet, Wedding and Reception, or the team can add its own. Only the name and date are required. Choosing another kind keeps what was typed. The start and end time, venue, Google Maps link and team notes are optional. An event can last up to 16 hours, and an end after midnight says "next day".
- **Event page:** the details, and a timeline of the day whose steps can be added, changed, or removed after a question. Early-morning steps of an evening event come last and say "Next day". Events can be edited, or deleted after a question.
- **The Wedding event:** it starts from the wedding's own details, and the two always stay the same. There can be only one. Deleting it leaves the wedding's details as they are.
- **Two people at once:** nobody's save silently undoes someone else's, in events and in timeline steps.
- **Deleting:** if families are invited, the question says how many, and how many replies would be lost. If more replies have arrived meanwhile, nothing is deleted until the person has seen the new number.
- **Photos:** "Photos" on an event's page opens its album. An event that still has photos can't be deleted, so they aren't lost by accident.
- **Not included yet:** reminders.

### Team

- **Where:** "Team" in the side menu opens `/weddings/[id]/team`, for the bride, groom and admins. Managers don't see it.
- **Adding someone:** as bride or groom (one of each), admin or manager, with a name and email. They get an email with a link that works for 7 days.
- **Joining** at `/setup/[token]`: nobody is in the team until they accept there. Someone new chooses a password. If they signed up before without confirming their email, the page says that the new password replaces the old one. Someone with a confirmed account uses the password they have, or only presses the button if they are logged in.
- **Privacy:** until the person accepts, the team sees only the name they typed. Nothing says whether the email has an account.
- **The list:** shows who has joined, and whose invite was sent, couldn't be sent or has expired. An invite can be sent again. The bride's or groom's email can be corrected until they join.
- **Removing:** asks first, and ends the person's access at once. After their next login, a message tells them whose team they are no longer in, until they close it.
- **A wrong bride or groom:** if the wrong person joined as one, the person who created the wedding can remove them, then add the right one. Nobody else can do this, and nobody can remove the creator. A creator who wants to leave is warned that nobody can do it after that.
- **Leaving:** managers can leave from the side menu, and admins from the Team page, if someone else with full access has joined.
- **Not built yet:** changing someone's role. To make a manager an admin, remove them and invite them again. The product owner decided on 30 Dec 2026 that this can wait.
- **Tasks:** someone can be given tasks before they join. After a person is removed, their tasks keep their name.
- **Limits:** 20 invites an hour for each person, 50 a day for each wedding, and 5 a day to each address. Invites that couldn't be sent don't count.

### Email

- **Works now:** team invites and password reset links, sent through Resend from the product's own domain.
- **On a developer's computer:** every email can be read at `/dev/emails`, which doesn't exist on the live site. `npm run dev` can be opened only on the computer it runs on. Real emails go only to the addresses in `EMAIL_TEST_RECIPIENTS`, or to anyone if it is `*`. For any other address, the Team page says that the invite was not sent.
- **Not included yet:** family invitations aren't sent by email for now, and reminders are a later step.

### Tasks

- **Where:** "Tasks" in the side menu opens `/weddings/[id]/tasks`, for the whole wedding team.
- **Ready-made list:** a wedding without tasks is offered 12 common ones, such as "Book the venue". The team unticks what it doesn't want and adds the rest, or starts with an empty list.
- **A task:** only its name is required. Who is doing it, the due date and a linked event are optional. The person can be a team member or any typed name. A typed name keeps one spelling: correcting it on one task corrects it on the others, and a message says so. The status is to do, in progress or done.
- **The list:** grouped into overdue, due soon (the next 14 days), later, no due date and done. It can be filtered by person and by status, and a task can be ticked off in the list.
- **Adding and editing:** in a panel at the side, or the full screen on a phone. Deleting asks first. Leaving with unsaved changes asks first, and a lost connection keeps what was typed.
- **Two people at once:** nobody's save silently undoes someone else's.
- **Deleting an event** keeps the tasks linked to it, without the link.
- **Not included yet:** reminders about tasks.

### Expenses

- **Where:** "Expenses" in the side menu opens `/weddings/[id]/expenses`, for the bride, groom and admins. Managers don't see it, get "Page not found" at its address, and are refused if they try to change an expense.
- **An expense:** the amount paid, a category and the date paid are required. A note is optional. The date is today or earlier where the wedding is, up to 5 years back.
- **Categories:** 13 ready-made ones, shared with vendors, or the wedding's own. The capitals of an own category can be corrected while only one expense or vendor uses it. Adding an own category hasn't been tested in Safari yet.
- **The page:** the total spent, the amount for each category, and every payment by month, the latest first. Choosing a category shows only its payments.
- **Adding and editing:** in a panel at the side, or the full screen on a phone. Deleting asks first. Leaving with unsaved changes asks first, and a half-typed amount or date gets a message. Adding the same payment twice asks first.
- **Two people at once:** nobody's save silently undoes someone else's, here and in vendors.
- **Not in version 1:** budgets, balance due, bill photos, online payments, and linking a payment to a vendor.

### Vendors

- **Where:** "Vendors" in the side menu opens `/weddings/[id]/vendors`, for the whole wedding team.
- **A vendor:** a name, category and phone number are required. A note is optional. Numbers of the wrong length, and ones that are already saved, are refused with a message, also when two people save the same number at once.
- **The page:** a card for each vendor, by name, that can be filtered by category. Tapping the phone number or "Call" starts a call. Tapping the rest of the card opens it for editing or deleting.
- **Not in version 1:** searching for vendors, ratings and bookings.

### Invitations

- **Where:** "Invitations" in the side menu opens `/weddings/[id]/invitations`, for the whole wedding team.
- **Adding a family:** a family name, a phone number and the events they are invited to. Each family gets one private link. A number that is already saved is refused, also when two people save it at once.
- **Sharing:** the team copies the link, or opens WhatsApp with a message ready to send. The app sends nothing by itself. A family without any event has to be given one first.
- **The page:** for each event, how many people are coming and how many families haven't replied. Below that, every family with its events and reply. The list can be searched by name or phone, with or without +91, and filtered by event.
- **A family's details:** its link, its reply to each event, and buttons to edit it, make a new link or delete it. A new link stops the old one at once. Deleting and making a new link ask first.
- **Two people at once:** nobody's save silently undoes someone else's, or deletes a reply that has just arrived. Before an event is taken away from a family, the form shows the reply that would be lost.
- **Not included yet:** sending invitations by email, and reminders.

### A family's invitation page

- **Where:** `/i/[token]`, for anyone with the private link. No account is needed.
- **What it shows:** the couple, the wedding date and city, and only the events this family is invited to, with time, venue, map link and timeline. Below that come the couple's story, the countdown and a button to watch live. It has the theme that the team chose. A missing time or venue says "to be decided".
- **Replying:** for each event, coming or not coming, and how many people. A reply can be changed until that event starts. After that, the page says that replies are closed. If the event starts or is taken away while someone is answering, the page says that their answer wasn't saved.
- **Several people with one link:** if someone else in the family has just replied, the page shows that reply and keeps the unsent answer. Nobody's reply is replaced unseen.
- **Privacy:** it never shows team notes, phone numbers, other events or other families. It stays out of search engines, and other websites don't receive its address. A replaced or deleted link says that it no longer works.
- **Photos:** the couple photo at the top, and at the end the approved photos of the family's own events. See "Photos" below.
- **Not tested yet:** Safari and a real phone. The phone layout was checked at a phone's size in a desktop browser.

### Wedding website

- **For guests:** `/w/[address]`, for anyone with the link, once the team has published it. It shows the couple's names, wedding date, countdown, story and a button to watch live. It never shows an event's name, date, time or venue, nor the city.
- **Live stream:** `/w/[address]/live` plays the couple's YouTube video. It works before the website is published. Until there is a video, it says that the stream isn't ready yet.
- **Four themes:** Green and Gold, Red and Gold, Soft Floral, and Modern. The choice also changes the families' invitation pages.
- **For the team:** "Website" in the side menu opens `/weddings/[id]/website`. It has the theme, story, YouTube link and website address, with a phone beside them that shows every change straight away. "Live stream" in the menu opens the same page at that part.
- **Publishing:** it asks first, and can be undone with "Unpublish". The address can't change while the website is published.
- **Two people at once:** if someone else saved first, nothing is lost. The page shows what they changed and keeps what was typed.
- **Couple photo:** the team adds, changes or removes it on the Website page. It is saved straight away, and shows on the website and on every family's invitation. Without one, the couple's initials show.
- **Not tested yet:** a real live broadcast, Safari and a real phone. An ordinary YouTube video played in a desktop browser. The video's owner has to allow embedding on YouTube.

### Photos

- **For the team:** "Photos" in the side menu opens `/weddings/[id]/photos`, for the whole wedding team. It shows one album for each event, how many photos wait for approval, and how much of the wedding's 2 GB is used.
- **An album:** the team uploads photos, selects some to delete, and opens one full screen to look at, download, approve or delete. After approving or deleting, the next photo comes up. Deleting asks first.
- **QR code:** each event has its own. The team can download it on an A5 card for printing, copy its link, or replace it. Replacing asks first, and the old code stops working at once.
- **For guests:** the code opens `/u/[token]`, without an account. They choose photos, see the progress of each, and get a thank-you. A photo that failed can be tried again. Leaving before pressing "Upload", or while photos are being sent, asks first. Photos that haven't arrived then stop, for guests and for the team. The page shows only the couple's names and the event's name.
- **Approval:** guests' photos wait until someone in the team approves them, one by one or all at once. Until then, only the team sees them.
- **For families:** their invitation page ends with the approved photos of the events they are invited to. They can open them full screen and download them.
- **Photo files:** each photo is made smaller on the phone or computer before it is sent, to about 0.5 MB. The place where it was taken isn't kept. Files are in a private Cloudflare R2 bucket, and each link to one ends within an hour.
- **Limits:** one phone can add 100 photos a day, and one event takes 1,000 guest photos a day. Only photos that arrive count, not failed tries. When the 2 GB is full, the team and guests each see a message.
- **Left out on purpose:** videos, guests' names, likes, comments, downloading a whole album, and albums on the public website.
- **Not tested yet:** Safari, a real phone, and scanning a printed card. A code saved from the site was read correctly by a Mac's own scanner, and real photos were sent to the bucket from a desktop browser.

### Dashboard screen

- **Where:** `/weddings/[id]`, for the wedding's team only. It has its own layout for phones.
- **Works now:** the couple's names, city, date and countdown, the next three events that aren't over yet, the total spent, the families invited and how many have replied, the number of vendors, the number of unfinished and overdue tasks, the next three tasks, the replies for each event, the person's name and role, and logging out. People in several weddings' teams can also switch between them.
- **Managers** don't see the total spent card, or Expenses and Team in the menu.

### Project setup

- **App:** a Next.js project with the design colours and error pages in place.
- **Database:** the connection, a local database for development, and the indexes (fast lookups and no-duplicate rules) for all 14 planned collections. After the change for events, run `npm run db:indexes` once.
- **Permissions:** the check for who may do what in a wedding, such as keeping managers out of expenses. The dashboard uses it.
- **Input checks:** shared checks for text, money, dates and IDs, with clear error messages.
- **Automatic tests:** they cover the database, accounts, password reset, the team, emails, weddings, events, tasks, expenses, vendors, invitations and replies, the website, photos and QR codes, permissions, input checks and error handling.

## What is next

- **Step 5:** batch email and reminders. The product owner decided on 30 Dec 2026 that invitation emails and reminders can wait.
- **Step 1:** confirming an email after sign-up. The product owner decided it can wait.

## Still to decide or do before launch

- Put the site online with `APP_URL` set to its real address, because family links are made from it. Then open a family's link on a real phone and in Safari.
- Make a separate R2 bucket for the live site, and add the site's real address to its CORS policy. Without that, uploads are refused.
- In that bucket, add a rule that deletes files under `uploads/` after one day. It removes what is left of uploads that were never finished.
- Print the QR cards only once the site has its real address, because the code contains it.
- Turn on email verification. Until then, sign-up accepts an email without checking who owns it.
- Along with that, make sign-up give the same answer whether or not an email has an account. Today it says when one already does.
- Set up the online database (MongoDB Atlas) and create its indexes, as [README.md](../README.md) explains. Development uses a local one.
- Confirm that the hosting plan (Vercel) allows a public product.
- Fill in `RESEND_API_KEY` and `EMAIL_FROM` on the live site. The product's domain is set up in Resend.
- Check that the name and domain are available.
- Write a checklist for deleting a couple's data when they ask.

## Where to read more

- [README.md](../README.md): how to run the project
- [PRD.md](PRD.md): what the product will do
- [decisions.md](decisions.md): the product owner's decisions, which win over the other documents

## Keeping this file current

When a piece of work is finished, change its status in the table, add it under "What is done", update "What is next" and change the date at the top. Mark something as done only when it works in the app.
