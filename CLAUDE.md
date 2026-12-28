# Food World POS

Point-of-sale for the owner's mother's Chinese restaurant in San Juan, Trinidad. Express + SQLite on one computer in the restaurant; an Expo / React Native app used in tablet browsers or Expo Go. The users are non-technical, so ease of use comes first.

**Start with [docs/progress-tracker.md](docs/progress-tracker.md)**: current state, open questions and next steps.

| Need | Read |
| --- | --- |
| How it fits together, and why | [docs/architecture.md](docs/architecture.md) |
| Tables, menu model, migrations, backups | [docs/database.md](docs/database.md) |
| Tests and what they cover | [docs/testing.md](docs/testing.md) |
| Running it, tablets, WSL, Expo | [docs/local-development.md](docs/local-development.md) |
| Conventions | [docs/code-standards.md](docs/code-standards.md) |

## Rules that are easy to break

- `backend/data/pos.sqlite` holds real orders. Never test against it; use another `DATABASE_PATH`, or a copy made with `VACUUM INTO`.
- Never edit an existing entry in `migrations` (`backend/src/db/database.ts`) or the seed data; append a migration.
- In Trinidad **chow mein is a vegetable mix, not noodles**. See "The menu model" in database.md.
- Server and app must be the same version. After a server change, restart it; after an app change, run `npm run build`.
- All text goes through `frontend/src/i18n.tsx` in English and Chinese. Server errors are codes translated there.
- Money is whole cents, and the server sets every price.
- Write the failing test first. Finish with `npm run typecheck`, `npm test`, and for screen changes `npm run build` then `npm run test:browser`. Look at a screenshot too: tests have passed on a broken layout before.
