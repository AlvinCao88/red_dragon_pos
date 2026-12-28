# Food World POS (Red Dragon)

A touch-first point-of-sale system for Food World Chinese Restaurant: take orders at the counter, show them in the kitchen, take payment, and edit the menu. English and Chinese.

One computer in the restaurant runs the server and database. Tablets and phones open it over the restaurant's Wi-Fi, so it keeps working when the internet is down.

## Start it

Needs Node.js 22.13 or later.

```bash
npm run setup
```

```bash
cp backend/.env.example backend/.env
```

(If `backend/.env` already exists, skip the copy.) Set `POS_PIN` in it to a PIN of your choice, then:

```bash
npm run build
```

```bash
npm start
```

Open http://localhost:3000. The terminal also prints the address for other devices. See [local development](docs/local-development.md) for tablets, WSL and Expo Go.

## What works

- **New order**: takeout or dine-in, dishes in six colour-coded groups, sizes, add-ons, kitchen notes, search.
- **Rice/Noodles dishes**: choose rice or noodles, then any vegetables or none.
- **Build a dish**: any ingredients. A new combination asks for its price once per size, then stays on the menu.
- **Send & pay**: sends to the kitchen, then takes cash (with change) or card.
- **Orders**: today's orders and takings; add or cancel items.
- **Kitchen**: live tickets coloured by waiting time, per-dish ticks, cancelled food shown until dismissed.
- **Menu**: names, prices, sold out, add and remove dishes.

Card payments are only recorded; the card machine is separate. Printing is not built yet.

## Documentation

- [Progress tracker](docs/progress-tracker.md): start here to continue development
- [Architecture](docs/architecture.md)
- [Database](docs/database.md)
- [Testing](docs/testing.md)
- [Local development](docs/local-development.md)
- [Code standards](docs/code-standards.md)
- [AI development guidelines](docs/ai-development-guidelines.md)

This is a private project and is not licensed for redistribution or commercial use.
