# Testing

| Command (from the repository root) | Checks | Time |
| --- | --- | --- |
| `npm run typecheck` | Types in the backend and app | seconds |
| `npm test` | 27 backend tests | about 1 second |
| `npm run build` then `npm run test:browser` | 13 scenarios in a real browser | about 30 seconds |

All use throwaway databases. There is no linter or CI.

## Backend tests

`backend/test/combos.test.ts`: brochure prices recognised, first price saved and reused, sizes, new ingredients, sold-out and removed dishes, rice/noodles choice and vegetables, plain rice or noodles, category groups, and upgrading an old database.

`backend/test/pos.test.ts`: brochure seed, totals, history unaffected by menu edits, no duplicate orders on retry, order numbers by Trinidad day, payment rules, takings by payment day, kitchen behaviour, cancelled food, backups, PIN and HTTP errors.

## Browser tests

`e2e/pos.e2e.mjs` starts its own server on port 3999 and tests **the last build**, so build first. Run one scenario by part of its name:

```bash
npm run test:browser -- choice
```

First-time setup, which needs an administrator password on Linux and WSL:

```bash
cd e2e && npm install && npx playwright install --with-deps chromium
```

They cover problems found in earlier testing: taps lost while sending, unsent items lost, payments changed on another device, a lost payment reply, double taps, sold-out dishes, slow kitchen Wi-Fi, page reloads, phone layout, the rice/noodles popup, adding dishes, and Clear order.

## Not covered by automated tests

- Real tablets, the on-screen keyboard, and Expo Go. Tried by hand on a Samsung Tab S7+ on 27 December 2026, and approved by the owner.
- iPads, and the Docker setup.
- How it looks. Take a screenshot after layout changes; a squashed order panel once passed every scripted check.
- Long shifts, or many devices at once.
