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

## Check your work

With the database running:

```bash
npm run check
```

This checks types, lint, formatting and tests, then builds the app. `npm run format` fixes formatting.

Tests use temporary local databases and ignore `MONGODB_URI`. The index script refuses any database whose name doesn't end in `_dev` or `_test`.

## Documents

Start with [docs/decisions.md](docs/decisions.md), which wins over the other documents in `docs/`.
