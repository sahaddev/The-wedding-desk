# The Wedding Desk

A website where Indian couples and their families plan every wedding event in one place.

## Read before building

Read the parts of these documents that cover the feature you are working on.

1. [docs/decisions.md](docs/decisions.md): the product owner's decisions. **It wins over the other four.**
2. [docs/PRD.md](docs/PRD.md): what the product does and what is out of scope
3. [docs/SYSTEM_DESIGN.md](docs/SYSTEM_DESIGN.md): architecture, code structure and build order
4. [docs/DATABASE_DESIGN.md](docs/DATABASE_DESIGN.md): collections, fields, indexes and data rules
5. [docs/API_DESIGN.md](docs/API_DESIGN.md): actions, routes, permissions and error codes

If they disagree and `decisions.md` doesn't settle it, show both statements and ask. Unticked open items are undecided. Don't edit the four original documents.

## Rules that must never break

1. Every wedding query filters by `weddingId`. Any other ID sent with it must belong to the same wedding.
2. Every team read and change calls `requirePermission` on the server first. Hiding a button is not protection.
3. Managers never receive expense data. Leave the total out of their dashboard; don't send zero.
4. A family sees only its own events, and only approved photos from them.
5. The general website link shows no event name, date, time or venue. The countdown to the wedding day is allowed.
6. QR photos stay hidden until approved. The R2 bucket stays private.
7. Private links are long and random, replaceable, and kept out of search results, logs and other websites.
8. Passwords are hashed with Argon2id. Session and email-link tokens are stored only as hashes.
9. The bride, groom and wedding can't be deleted. Someone with full access must always be able to log in.
10. No email is sent twice. Linked changes are saved in one transaction.

## How the code works

- A module in `src/modules` owns its collections. Other modules call its functions and never read its data directly.
- Business rules live in modules, not in server actions or routes.
- Wrap every action and route in `toResult`. Check input with `parseInput`. Throw `AppError` for expected failures.
- Money is whole paise, days are text like `2027-02-14`, and moments are UTC dates shown in Indian time.
- Design colours come only from `src/themes/colors.css`.

## Working rules

- Ask before adding a feature, service or package that the documents don't call for.
- Keep package versions exact and use npm only. TypeScript stays on 6.x and ESLint on 9.x until the Next.js lint tools support newer versions.
- Next.js 16 may differ from what you remember. Check its guides in `node_modules/next/dist/docs/` before using an API.
- Never put real secrets in a file. Never commit or push unless asked.

## Commands

- `npm run db:start`: start the local database, which tests need
- `npm run dev`: start the app
- `npm run check`: types, lint, formatting, tests and build. Run it before saying work is done.
