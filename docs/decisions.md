# The Wedding Desk: decisions

Decided by the product owner on 29 Dec 2026.

Where a decision here differs from the PRD, system design, database design or API design, **this file wins**. Those four documents stay unchanged.

## Website and links

- **Countdown:** the wedding day is public through the countdown. Event details are not.
- **Photos on the general link:** show only the couple photo.
- **Before publishing:** family links and the live link work before the website is published.
- **New weddings:** each gets a generated website address and a default theme.

Decided by the product owner on 31 Dec 2026:

- **Themes:** all four from the start: Green and Gold, Red and Gold, Soft Floral and Modern. The couple photo came with the photo gallery.
- **A family's private link:** it opens one page, with the invitation and replies first, then the story, the countdown and the live stream.

Proposed to the product owner on 31 Dec 2026, without an objection so far:

- **Address:** made from the couple's names, like `tanya-vikram`. If that is taken, the wedding's year is added, and then a few random letters. It can be changed until the website is published.
- **The chosen theme** also changes the families' invitation pages.

These were chosen by Claude while building, on 31 Dec 2026. The product owner can change them:

- **Where it is:** the website is at `/w/[address]` and the live page at `/w/[address]/live`.
- **Countdown:** it counts to midnight at the start of the wedding day, where the wedding is, because the real start time is private. On the day it says "Today is the day". After that, or without a date, it is hidden.
- **What the website doesn't show:** the city, besides the event details.
- **Changing the address after publishing:** possible only by unpublishing first, which the page allows. The old address then stops working, for the live page too.
- **Search engines:** told to stay away from the website and the live page.
- **Live page:** without a video it says that the stream isn't ready yet, or, after the wedding day, that there is no video. "Back to the website" shows only while the website is published. "Watch live" always shows on the website and the families' pages.
- **YouTube links:** only links to one video, Shorts included. A link to a channel is refused. The player comes from YouTube's address with fewer cookies.
- **Story:** up to 3,000 characters, where some designs show 300 or 500. The heading can have 60. Without a story, that part is hidden.
- **Publishing:** the question shows the full address, because it can't change while the website is published. If someone publishes while a teammate is typing a new address, the saved address comes back and their other changes stay. Publishing is refused while there are unsaved changes, or when someone else has just changed the website.
- **Designs:** the date and other small gold, rose or copper text is darker than in the designs, so it is easy to read. A family still sends one reply for each event, where the designs show one button for all of them. The passcode, page sections, travel details, other theme names and "LIVE" label that some screens show were left out.
- **YouTube:** send it only the site's domain, never a private link.

## Email and reminders

Decided by the product owner on 2 Jan 2027:

- **Invitation emails:** they go out only when someone in the team presses the button.
- **Reminder time:** 9 am in the wedding's own time zone, 2 days before each event. On Vercel's free plan they can go out a little later.
- **Late invitations:** a family added to an event after that moment gets no reminder for it.

These were chosen by Claude while building, on 2 Jan 2027. The product owner can change them:

- **No queue:** each family's record says how its emails stand, so the `emailJobs` collection and batches aren't used. The team's page sends one family after the other and shows the progress. If the page is closed, the rest stay "Not emailed yet". Nothing goes out later by itself.
- **Never twice:** an email is written into the family's record before it is sent, so two people or two clicks can't send the same one. If Resend's answer never came, a new try within 23 hours has the same key, and Resend then sends it only once. After that the family shows "Not sure it was sent", "Send emails" leaves it out, and sending to it alone warns that it could arrive twice.
- **Shares of the daily limit:** invitations can use up to 60% of it and reminders up to 90%. The rest is kept for account emails, which are never queued. On Resend's free plan that is 60 invitations a day.
- **Limit for each address:** 5 invitation emails a day, across all weddings.
- **Who gets an email from "Send emails":** families with an address that haven't been emailed or whose email couldn't be sent, and with an event that hasn't started yet.
- **A new address or a new link:** the family counts as "Not emailed yet" again.
- **The same address twice:** allowed, because one person can look after two families.
- **When reminders run:** Vercel Schedules starts a job every 15 minutes, which on the free plan can be up to 15 minutes late. A reminder that failed or was missed is tried again until midnight that day, at most 5 times. After that it isn't sent, because "in 2 days" would be wrong.
- **Who is reminded:** every family with an address that is invited to the event, whatever it replied.
- **A corrected address on the reminder day:** the new address gets a reminder of its own, whatever happened to the first one.
- **An event that changes during a run:** it is read again before each email. If it moved to another day, the rest of its reminders aren't sent.
- **The monthly limit:** reaching it stops a round or a run like the daily one, but the message doesn't say "tomorrow".
- **Leaving while emails are being sent:** "Stop and leave" stops after the email that is on its way.
- **Moved events:** nothing has to be cancelled, because reminders are made from what is saved when they go out. An event that moves after its reminder gets a new one for its new day.
- **Emails that bounce:** Resend reports them, and the family then shows "Couldn't send".
- **Designs:** the other product name, guest counts and short links that some Stitch screens show were left out.

## Accounts and team

- **Wrong bride or groom email:** can be corrected until that person sets up their login.
- **Managers and the team list:** managers get only the names and IDs of team members, for assigning tasks.
- **Verify link:** there is a verify page and a way to resend the link.
- **Wrong passwords (30 Dec 2026):** 5 failures per email in 15 minutes, then that email waits until the 15 minutes are over.
- **Limits per internet address (30 Dec 2026):** 20 sign-up attempts an hour. Wrong logins are limited per address too, as well as per email.
- **Unverified accounts:** one that is added to a wedding gets a setup link, and its old password stops working.

- **Confirming emails (30 Dec 2026):** not needed for now. Forgotten password is built first.

These were chosen by Claude while building the team and forgotten password, on 30 Dec 2026. The product owner can change them:

- **When an unverified account's old password stops working:** when the person uses the setup link, not when someone adds their email. Otherwise anyone could lock a stranger out by adding their address. Their other devices are logged out at the same moment. The page tells them before they do it, which the product owner asked for after testing on 30 Dec 2026.
- **After someone is removed:** a message tells them, until they close it or are back in the team. The product owner asked for this after testing on 30 Dec 2026. It is kept as `removedFrom` in their account. Someone who leaves by themselves doesn't see it.
- **Using a link confirms the email:** opening a setup or reset link and choosing a password proves who owns the address.
- **Waiting invites:** kept as a `memberships` record with an `invite` (name, email and time sent). It gives no access, and the account is created only when the person joins.
- **Accounts that are already confirmed:** they get an invite like everyone else, and join only when they accept. They use the password they have. This replaces what the API design says about giving them the role at once, because a mistyped email could give a stranger full access.
- **What the team sees before someone accepts:** the name that was typed and "Invite sent", whether or not the email has an account. The bride's or groom's email can be corrected until then.
- **Sending an invite again:** earlier links keep working until one is used, or until the person is removed or their email is corrected.
- **An invite that can't be sent:** the person stays in the list as "Invite not sent", and it can be sent again.
- **Leaving and removing:** the bride and groom can't leave. Managers can leave by themselves. An admin can leave or be removed only if someone else with full access has joined.
- **Removing a wrong bride or groom (decided by the product owner, 30 Dec 2026):** only the person who created the wedding can do it, after a confirmation, and then add the right person. Nobody can remove the creator. If the creator has left the team, nobody can remove the couple, even if the creator is added again. The creator is warned about this before leaving, which the product owner asked for.
- **Tasks:** they can be given to someone who hasn't joined. After a removal, the person's name stays on their tasks as a typed name.
- **Limits on invites:** 20 an hour for each person, 50 a day for each wedding, and 5 a day to each address across all weddings. Invites that were refused or couldn't be sent don't count.
- **An email without an answer from Resend:** it may still arrive, so its link keeps working and it counts towards the daily limit.
- **Limits on reset links:** 3 an hour for each email, and 20 an hour for each internet address.
- **After a reset:** the person is logged in, and logged out everywhere else.
- **Email outside the live site:** really sent only to `EMAIL_TEST_RECIPIENTS`. On a developer's computer, `*` there means anyone, which the product owner asked for on 2 Jan 2027. Previews and the automatic tests ignore it. During development, every email can be read at `/dev/emails`, which a built site doesn't have.
- **`npm run dev`:** listens only on the computer it runs on, because the test emails hold working links. A phone on the same Wi-Fi can't open it.
- **Designs:** the extra roles, share buttons and photos that some Stitch screens show were left out, because the PRD doesn't have them.

## Creating a wedding

- **Undecided date (30 Dec 2026):** the wedding date can be left as "We haven't decided yet". The countdown stays hidden until there is a date.
- **Date limit (30 Dec 2026):** a wedding date can be a few years ahead at most, so a mistyped year is refused. It is set to 5 years for now, in `src/lib/dates.ts`.
- **Editing details (30 Dec 2026):** the names, date and city can be edited after onboarding, by the whole team. So can an optional start time, venue, address and Google Maps link, and the time zone, which is India unless changed.
- **Weddings outside India (30 Dec 2026):** the countdown changes at midnight where the wedding is. The limits on the date (today or later, up to 5 years ahead) follow the day there too, for the wedding and its events. At first they followed the day in India, which refused "today" for part of each day. Onboarding doesn't ask for a time zone, so it uses India's.
- **Map links (30 Dec 2026):** only secure Google Maps links are accepted, because invited families will open them.
- **Who sees the exact time and place (30 Dec 2026):** the team, and families invited to that event. Never the public website.
- **Two people editing (30 Dec 2026):** a save never silently undoes someone else's. The later person sees what changed, keeps what they typed, and saves again.
- **One wedding per person (30 Dec 2026):** someone who created a wedding can't create another one. The server refuses it, and no page offers it. Being added to someone else's wedding doesn't count. Claude chose that last part, and the product owner can change it. A bride or groom whose family created their wedding isn't offered another one.
- **After login (30 Dec 2026):** a person without a wedding goes to onboarding, then the dashboard. A person with a wedding goes straight to its dashboard. Only someone in several weddings' teams sees a list to choose from.
- **What it asks (30 Dec 2026):** who the person is, the couple's names, the date and the city. The couple photo, love story, team and events are added later.

## Events

- **Added by the team (30 Dec 2026):** no event is created automatically, not even the wedding. Quick buttons suggest Haldi, Mehndi, Sangeet, Wedding and Reception, or the team's own event.
- **What is required (30 Dec 2026):** only the name and the date. Without a start time or venue, the event says "Time to be decided" or "Venue to be decided".
- **End time (30 Dec 2026):** optional, and only with a start time. An end before the start means the next day, such as 6:00 PM to 1:00 AM, and the pages say "next day" beside it.
- **Time zone (30 Dec 2026):** every event uses the wedding's time zone.
- **How days and times are stored (30 Dec 2026):** `startsAt` is replaced by `day`, `startTime` and `endTime`, kept as text like the wedding's own, because the time can be undecided. The indexes use `day`. Each step in `schedule` also has an `id`.
- **Date limit (30 Dec 2026):** the same as for the wedding: today or later where the wedding is, up to 5 years ahead.
- **Timeline (30 Dec 2026):** up to 50 steps for each event. Removing one asks first.

These four were chosen while building, on 30 Dec 2026. The product owner has been told and can change them:

- **The Wedding event and "Edit details":** they share the date, start time, venue and map link, which are saved once, in the wedding. A change in either place shows in both.
- **An undecided wedding date:** adding the Wedding event asks for the date and gives it to the wedding. If the date later becomes undecided, the event stays and says "Date to be decided".
- **One Wedding event:** each wedding can have only one. A second ceremony is added as the team's own event.
- **Deleting the Wedding event:** the wedding keeps its date, time and venue, so the countdown stays.

The product owner tested events on 30 Dec 2026 and asked for these problems to be fixed. Claude chose the exact rules, and the product owner can change them:

- **Longest event:** 16 hours. A longer one, such as 6:00 PM to 5:00 PM, is refused.
- **End time after a new start:** "Edit details" has no end time. If the Wedding event's end no longer fits the new start, it is cleared, and the person is told before and after saving.
- **Steps after midnight:** after an afternoon or evening start, steps before 9 am come last and say "Next day", if they are within 16 hours of the start. This replaces the earlier 5 am rule. Steps from 9 am count as that day's preparations. When the event ends the next day, steps up to its end count as the next day too.
- **Moving the wedding date:** the other events stay where they are. A reminder names them, with their dates, so the team can check them.
- **A time without a date:** not possible for the Wedding event, the same as in "Edit details". When the date becomes undecided, the start and end time are cleared.
- **Finished events:** they leave "Upcoming" on the dashboard at their end time. Without an end time, that is 4 hours after the start, or at the last timeline step if that is later. Without a start time, it is the end of the day. The wedding's time zone counts.
- **Unsaved changes:** the event form, the timeline and "Edit details" ask before someone leaves the page.
- **Half-typed dates and times:** they are never saved as empty. The form asks the person to finish or clear them.

## Tasks

- **Ready-made tasks (30 Dec 2026):** a wedding without tasks is asked first. It sees 12 suggestions, can untick any of them, and gets only the ones it adds. `createWedding` doesn't add tasks, which replaces what the PRD, database design and API design say. The tasks come without a due date or a person, and each can be edited or deleted like any other.
- **Who does it (30 Dec 2026):** a team member, or any typed name, such as an uncle who isn't in the team. One field does both and also suggests names used before.
- **Event link (30 Dec 2026):** a task can be linked to one event. It is optional, and stored as `eventId`.
- **Who manages tasks:** the whole team, managers included.

These were chosen by Claude while building, on 30 Dec 2026. The product owner can change them:

- **Deleting an event:** its tasks stay in the list, without the link.
- **"Start with an empty list":** this isn't remembered. While the wedding has no tasks, the next visit offers the ready-made ones again.
- **Groups:** Overdue, Due soon (the next 14 days), Later, No due date and Done. "Later" isn't in the design. The day where the wedding is decides what is overdue.
- **Due date:** optional, today or later, up to 5 years ahead. A task that is already overdue may keep its date.
- **A typed name that matches a team member:** the task is linked to that member. If two members share the name, it stays a plain name.
- **One spelling for each person:** a typed name that is new to a task gets the spelling it already has on the wedding's oldest other task, so "uncle ravi" becomes "Uncle Ravi". Changing the spelling on a task that already has the name corrects it on the wedding's other tasks too, and a message says how many. A team member's name stays as their account has it. The product owner asked for this after testing on 30 Dec 2026.
- **Unticking a task:** it goes back to "To do", or to "In progress" if it was ticked by mistake during the same visit.
- **Opening a task while its tick is being saved:** the panel starts from the status the list shows. If the tick then fails, that status counts as an unsaved change. Saving a status that is already saved is never treated as a conflict.
- **Dashboard:** it shows the next three unfinished tasks, which can be ticked off there.

## Expenses and vendors

These were chosen by Claude while building, on 30 Dec 2026. The product owner can change them:

- **Ready-made categories:** Venue, Food, Decoration, Clothes, Jewellery, Photography, Mehndi and makeup, Music, Travel and stay, Invitations, Gifts, Priest and pooja, and Other. Expenses and vendors share them.
- **The wedding's own categories:** one is offered for as long as an expense or a vendor uses it, so a mistyped one disappears once it is corrected. `customExpenseCategories` and the `addExpenseCategory` action aren't needed.
- **What managers see:** not the categories that only expenses use, because a name can say what was paid for.
- **One spelling for each category:** "venue" is saved as "Venue", and the wedding's own categories start with a capital letter. The capitals of one can be corrected, such as "Dj" to "DJ", while a single expense or vendor uses it. After that, the others keep the spelling.
- **Date paid:** today or earlier where the wedding is, up to 5 years back.
- **The same payment twice:** one with the same amount, category, date and note as another is added only after "Add it again?". The product owner asked for this after testing on 30 Dec 2026.
- **Largest payment:** ₹100 crore, which stops a few extra zeros.
- **Unclear amounts:** "1,25" is refused instead of guessed at, because it may be a half-typed 1,25,000.
- **Phone number:** required, one for each vendor. A number that starts with 6 to 9, with one 0, or with +91 needs exactly 10 digits, not counting the 0 or +91. Landlines can be typed with or without the 0. A number from another country starts with + and its code. The product owner asked for the length check after testing on 30 Dec 2026.
- **A number that is already saved:** refused, with the name it is saved under, also when it is written in another way, such as with +91. The product owner asked for a message; refusing it was chosen by Claude.
- **Linking a payment to a vendor:** left out for now.
- **Dashboard:** the cards are the countdown, total spent, vendors and tasks, as in the design. "Families invited" came back with invitations.
- **Designs:** the budgets, balances and vendor statuses behind some Stitch panels were left out, because the PRD doesn't have them.

## Invitations and replies

Decided by the product owner on 30 Dec 2026:

- **Design:** one invitation design for now. The others come later.
- **Emails:** since 2 Jan 2027 the team can also email invitations. See "Email and reminders". Before that, it only copied links or used WhatsApp.
- **Changing a reply:** a family can change it until that event starts.
- **People in a family:** no limit.

These were chosen by Claude while building, on 30 Dec 2026. The product owner can change them:

- **What the form asks:** a family name, a phone number, an optional email and at least one event.
- **Largest reply:** 500 people. It only stops mistakes, such as a phone number typed as the number of people. The API design's limit of 50 no longer applies. Only one whole number is accepted, so "2-3" gets a message.
- **When an event starts:** at its start time where the wedding is. Without a time, replies stay open until that day ends. Without a date, they stay open.
- **The same number twice:** refused within a wedding, with the name it is saved under. Two families can have the same name.
- **A new link:** the old one stops working at once, and the replies stay. If someone else has just replaced the link, theirs is kept and shown.
- **A dead link:** the page doesn't say whether the link was replaced, deleted or never right.
- **Taking an event away from a family:** its reply is deleted, and the form says so before saving. If the family replies while the form is open, nothing is saved until the team has seen that reply.
- **Deleting an event:** it disappears from every invitation together with its replies. The question says how many families and replies that is. If more replies have arrived since the page was opened, nothing is deleted until the person has seen the new number.
- **Moving an event:** replies stay, and the family's page shows the new date. Nobody is told automatically. A reply sent from a page that still showed the old date or time is refused, and the family is asked to check and send it again.
- **What a family's page never shows:** team notes, phone numbers, events they aren't invited to, and other families.
- **The link's secrecy:** search engines are told to stay away, and other websites, such as Google Maps, never receive the page's address. Sharing on WhatsApp does put the link in the message, because that is its purpose.
- **WhatsApp:** it opens a chat with the saved number only for Indian mobile numbers and numbers with a country code. For others, WhatsApp asks whom to send it to, because a guess could send the link to a stranger.
- **An answer that can't be saved:** if the event starts or is taken away while a family is answering, the page says that it wasn't saved and asks them to call the family.
- **Two people in one family answering:** they share one link, so an answer never silently replaces one that its sender hasn't seen. The page shows the newer reply and keeps the unsent answer, which can then be sent again to replace it.
- **The same number at the same moment:** when two people save it together, for families or for vendors, only one save goes through. The check and the save take turns for each wedding, by a write to the wedding's record. A unique index was not used, because numbers that are already shared would stop it from being created.
- **Leaving with an unsent answer:** the family's page asks first, such as when someone taps "Watch live".
- **Coming back to an open page:** the invitations page and a family's page bring themselves up to date, but not while something is typed and unsaved, or without a connection.
- **Leaving during a save:** the save still finishes, but the person stays on the page they went to.
- **A family without any event:** its link can't be shared until the team chooses an event.
- **WhatsApp after replies close:** the message shares the invitation without asking for a reply.
- **Limit on replies:** each family can send 60 an hour.
- **"Replied" in the figures:** a family counts once it has answered every event that is still open. The heading names the families that have answered only some events separately.
- **Searching:** the whole list is loaded, searched in the browser, and shown 50 families at a time.
- **Designs:** the lists of family members, guest counts, short links and other product name that some Stitch screens show were left out.

## Photos and storage

- **Storage:** 2 GB per wedding, kept as a setting.
- **Couple photo:** its upload may have a temporary record without an event.
- **Confirmed photos:** move them to a new location, so an old upload link can't replace them.

Decided by the product owner on 31 Dec 2026:

- **Cloudflare R2:** connected from the start, instead of keeping photos on the computer.
- **Guests' names:** not asked for.
- **Size:** about 0.5 MB for each photo.
- **Photos only:** no videos.

These were chosen by Claude while building, on 31 Dec 2026. The product owner can change them:

- **File type:** every photo is turned into a JPEG in the browser, at most 2048 pixels on its longer side, with a small copy for the albums. This also removes the place where it was taken. A photo that the browser can't open gets a message.
- **Checking:** the server reads each file and refuses anything that isn't a JPEG of the promised size.
- **Limits:** 100 photos a day for each guest's device, and 1,000 guest photos a day for each event. Only photos that arrived or are on their way count. Tries that fail have a limit ten times as high, so nobody can send files without end. They aren't counted by internet address, because guests at a venue often share one.
- **Links to photos:** they work for up to an hour. A page that stays open asks for new ones.
- **Couple photo:** it is saved as soon as it is chosen, apart from the "Save" button. Any member of the team can change it. It uses the wedding's 2 GB too.
- **Guests' photos from a team member:** a photo sent through the QR code waits for approval, also when the sender is logged in.
- **"Approve all":** it leaves out photos that arrived after the page was opened, so nobody approves something unseen.
- **Deleting an event:** refused while its album has photos. The message says how many there are. Uploads that aren't finished don't stop it, and end with the event.
- **Replacing a QR code:** if someone else has just replaced it, theirs is kept and shown.
- **An upload that is never finished:** it gives its space back as soon as the browser notices. If the connection is gone, that happens on the next try, or after 20 minutes when someone opens the Photos page, adds a photo, or scans the code of a full album. Leaving the page also ends it.
- **The QR card:** an A5 picture at 300 dots per inch.
- **Designs:** guests' names, "photos or videos", featured photos and scan figures that some Stitch screens show were left out.

## Data and content

- **Field names:** use the ones in the database design.
- **Ready-made tasks and categories:** Claude drafts them for the product owner's approval when those features are reached. The tasks and categories are done; see their sections above.
- **Designs:** the 4 designs come from the product owner.

## Before launch

- [ ] Write a deletion checklist that covers both MongoDB and R2.

## Technical setup

- **Database driver:** `mongodb` 7.10.1, not 8.0.0. Every package version is exact, with one npm lockfile.
- **Styling:** Tailwind CSS 4.3.5, with all design colours in `src/themes/colors.css`.
- **Local database:** a separate single-node replica set on port 27018.
- **Extra setting:** `EMAIL_TEST_RECIPIENTS` lists the addresses that development and preview deployments may email. `CRON_SECRET` and `RESEND_WEBHOOK_SECRET` protect the addresses that Vercel and Resend call.
