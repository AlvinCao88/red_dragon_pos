# Architecture

```mermaid
flowchart LR
    Counter[Counter tablet] -->|Wi-Fi| Server
    Kitchen[Kitchen screen] -->|Wi-Fi| Server
    Phone[Phone] -->|Wi-Fi| Server
    subgraph PC[Computer in the restaurant]
      Server[Express server<br/>API + web app] --> DB[(SQLite file)]
      DB --> Backups[Daily backups]
    end
```

One computer runs everything. Tablets need only a browser and the restaurant's Wi-Fi, not the internet.

## Decisions

| Decision | Reason |
| --- | --- |
| Local server and SQLite instead of Supabase | Orders must survive an internet outage, there is no hosting bill, and the whole database is one file. |
| Expo / React Native kept | One codebase for browsers now and installed apps later. |
| Polling every 3–4 seconds, not push | Works the same in browsers and native, and recovers by itself after Wi-Fi drops. |
| Payment separate from cooking | Takeout is paid before cooking, dine-in after. |
| One "Send & pay" button | The owner's choice. The order goes to the kitchen first, then payment opens. Closing payment leaves the order unpaid in Orders. |
| Shared staff PIN | Anyone on the Wi-Fi can reach the server. Traffic is plain HTTP, so keep customers on a separate guest network. |

## Backend (`backend/src`)

| File | Job |
| --- | --- |
| `server.ts` | Starts up, runs backups. Takes the port **before** opening the database, so a second copy cannot upgrade it underneath a running one. |
| `app.ts` | Routes, PIN check, error responses, serves `frontend/dist` |
| `menu.ts` | Reads and edits the menu |
| `combos.ts`, `combo-key.ts` | Finds or creates mix-and-match dishes |
| `base-choice.ts` | Rice/noodles names |
| `orders.ts` | Orders, payment, kitchen, daily summary |
| `validate.ts`, `errors.ts` | Input checks, and errors as codes |
| `db/` | Schema, migrations, seed, backups. See [database.md](database.md). |

### API

Everything under `/api` needs the header `x-pos-pin` (URI-encoded). Ten wrong PINs in a minute block that address for a minute. Errors are `{ "error": "code" }`. `GET /health` is open.

| Route | Does |
| --- | --- |
| `GET /session` | Checks the PIN |
| `GET /menu` | Whole menu: categories, dishes, components, modifiers |
| `POST /products`, `PUT /products/:id`, `DELETE /products/:id` | Add, edit, hide a dish |
| `PUT /products/:id/availability` | Sold out or available |
| `POST /components`, `PUT /components/:id` | New ingredient; vegetable add-on price |
| `PUT /modifiers/:id` | Add-on price |
| `POST /combos` | Finds or creates a built dish |
| `GET /orders`, `GET /orders/:id` | Today's, unpaid, and paid-today orders; one order |
| `POST /orders`, `POST /orders/:id/items` | Send an order; add to one. Need `clientRef`. |
| `POST /orders/:id/pay` | Needs `expectedTotalCents`, so a changed order is refused |
| `POST /orders/:id/void`, `POST /orders/:id/items/:itemId/void` | Cancel an order or item |
| `GET /kitchen`, `POST /orders/:id/done` | Waiting tickets; mark items done or not done |
| `GET /summary` | Today's cash and card takings |

## App (`frontend`)

| File | Job |
| --- | --- |
| `App.tsx` | Sign-in, tabs, language, and unsent orders (saved on the device, so a reload keeps them) |
| `src/screens/` | Order, Orders, Kitchen, Menu |
| `src/components/ui.tsx` | Colours, group colours, buttons, dialogs. **Change the look here.** |
| `src/components/ChoicePicker.tsx` | Rice/noodles and vegetables popup |
| `src/components/DishBuilder.tsx` | Build a dish |
| `src/components/DishEditor.tsx` | Add or edit a dish or add-on price |
| `src/components/CategoryPicker.tsx` | Six groups, then categories |
| `src/components/PaymentSheet.tsx` | Cash and card. Follows the live order, so it recovers after a lost reply. |
| `src/draft.ts` | The order being entered |
| `src/hooks.ts`, `src/api.ts` | Polling, one-at-a-time actions, requests |
| `src/i18n.tsx` | All English and Chinese text |

The app finds the server from the page address. In Expo it uses the Expo computer's address on port 3000, or `EXPO_PUBLIC_API_URL`.

Design: restaurant red header, one colour per food group, black for "selected", green for "go", red for destructive. No picture symbols, at the owner's request. Destructive actions ask Yes/No in a dialog that waits.

## Behaviour to preserve

- A cancelled dish stays on the kitchen screen until a cook dismisses it.
- Marking a ticket done names the items, so food added a moment ago stays waiting.
- Paid orders are locked.
- "Add items" sets a half-entered order aside and brings it back afterwards.
- `supabase/` is the original cloud design and is not used.
