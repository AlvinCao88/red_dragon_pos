# Progress tracker

Last updated: 27 December 2026. **Read this first when picking the project up again.**

## Where it stands

The POS works end to end: order, kitchen, payment, menu editing, in English and Chinese. It was tried on a Samsung Tab S7+ through Expo Go, and the owner approved how it looks. It is **not yet in use at the restaurant**.

Work is on the branch `local-first-pos`. Run `git status` to see whether it has been committed.

## Next steps, in order

1. **Restaurant setup**: a computer there that starts the POS automatically, with backups copied to another device. Plan: Node.js directly on Windows, not WSL.
2. **Correct wrong payments**: a paid order is locked, so Cash pressed instead of Card cannot be fixed.
3. **Printing** kitchen tickets and receipts. No printer has been bought. It should connect by network (Ethernet or Wi-Fi) and support Chinese; the server would print, not the tablet.
4. Later: refunds, discounts, past-day reports, separate logins, an installed Android app.

## Questions for the restaurant

- [ ] Are the Chinese dish names right? They are drafts.
- [ ] Is the rice in Rice/Noodles dishes fried rice? Assumed yes; tickets say 炒饭.
- [ ] What do "G.T" and "PCH" mean? PCH is assumed to be pepper chicken.
- [ ] Some Vegetables and Specials have two prices with no size. Assumed S and L.
- [ ] Do menu prices include VAT? Assumed yes.
- [ ] Are drinks, cigarettes and ice cream prices real? They came from old sample data, not the brochure.
- [ ] What do Broccoli, Mushroom and Vegetable cost as add-ons? The app asks the first time.

## Settled with the owner

- Local server, not cloud. Keep React Native.
- Chow mein is a vegetable. Rice/Noodles dishes offer rice or noodles, not both.
- Chow Mein costs nothing extra; Chunky Vegetable is +$15; no vegetables is the same price as chow mein.
- One Send & pay button. Categories in groups, each with its own Add dish button. No picture symbols.

## Known limits

- After an "already sent" warning, pressing send again creates a second order. Check Orders first.
- Traffic is plain HTTP, so browsers cannot keep the kitchen screen awake. Use the tablet's own setting.
- Card payments are recorded only; the card machine is separate.
- `npm run tablet` runs the production app, which reports few errors. Use `npm run dev:app` to debug.
- Expo SDK 54 is behind the newest (59), so tablets need the matching Expo Go.
- `docker compose` has not been tested since the redesign.
