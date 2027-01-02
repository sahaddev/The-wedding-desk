# The Wedding Desk

A website where Indian couples and their families plan every wedding event in one place.

## What you need

- Node.js 26
- MongoDB 8.0, with the `mongod` command available. It doesn't need to be running.

## First-time setup

```bash
npm ci
cp .env.example .env.local
```

The example values work for local development. Keep real secrets in `.env.local` only; Git ignores it.

## Start the project

1. Start the database, and leave it running:

   ```bash
   npm run db:start
   ```

2. In a second terminal, create the indexes. You need this only the first time, or when they change:

   ```bash
   npm run db:indexes
   ```

3. Start the app, then open <http://localhost:3000>:

   ```bash
   npm run dev
   ```

The database runs on port 27018 and keeps its files in `.data/`, so it doesn't affect any other MongoDB on your computer.

The app can be opened only on this computer. A phone on the same Wi-Fi can't reach it, because the test emails below hold working links.

## Read the emails it sends

While `npm run dev` is running, every email the app would send is shown at <http://localhost:3000/dev/emails>, with working links. The list is emptied when the app restarts, and the page doesn't exist on the live site.

To really receive them as well, put `RESEND_API_KEY` and your own address in `EMAIL_TEST_RECIPIENTS` in `.env.local`, then restart the app. To email anyone you invite, put `*` there instead of addresses; this works only with `npm run dev`. Without a domain set up in Resend, only the Resend account's own address works.

## Check your work

With the database running:

```bash
npm run check
```

This checks types, lint, formatting and tests, then builds the app. `npm run format` fixes formatting.

Tests use temporary local databases and ignore `MONGODB_URI`. `npm run db:indexes` refuses any database whose name doesn't end in `_dev` or `_test`.

## Before going online

Create the indexes in the production database **before the first deploy**, and again whenever they change. Without them, two accounts could share one email, and old logins would never be deleted.

1. Put the production connection string in a file named `.env.atlas`, as `MONGODB_URI=...`. Git ignores it. The app doesn't read it.
2. Run this with the exact name of the production database:

   ```bash
   npm run db:indexes:production -- your_database_name
   ```

3. Check that it says the indexes are ready, then delete `.env.atlas`.

Also set `APP_URL` to the site's `https://` address. In production the app refuses any other kind.

Reminders and reports about undelivered emails need `CRON_SECRET` and `RESEND_WEBHOOK_SECRET`. `.env.example` says what they are. Without them, both addresses refuse everybody.

## Documents

Start with [docs/decisions.md](docs/decisions.md), which wins over the other documents in `docs/`.
