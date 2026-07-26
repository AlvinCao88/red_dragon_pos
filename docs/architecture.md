# Architecture

## Current implementation

The repository contains an Expo SDK 54 / React Native application in `frontend/` and a minimal Express API template in `backend/`. `frontend/index.ts` registers `App.tsx`, which renders the default starter screen and Expo status bar. The API exposes only `GET /health`; it has no POS routes or database integration. Both packages use TypeScript in strict mode.

There is no configured database connection, authentication system, or order-management flow in the repository today. The core POS schema is maintained as Supabase migrations, and the backend has a lazy PostgreSQL client ready to use after `DATABASE_URL` is configured.

```mermaid
flowchart LR
    Tablet[React Native / Expo client\nImplemented] --> UI[Starter App component\nImplemented]
    Tablet -. Planned POS API calls .-> API[Express API template\nHealth endpoint implemented]
    API -. Planned data access .-> DB[Supabase PostgreSQL\nSchema migrations implemented]
```

## Responsibilities

### Frontend — implemented foundation

The tablet application owns the user interface, application interaction, and future API consumption. Its Expo package, app configuration, entry point, assets, and React Native source live in `frontend/`.

### Backend — implemented template

`backend/` contains a Node.js/Express service with a JSON parser and `GET /health`. POS routes, business rules, and data access are planned.

### Database — Supabase migrations

`supabase/` contains the versioned PostgreSQL schema migrations, optional starter-menu seed data, and Supabase configuration. The core supports categories, products, price variants, shared modifiers, orders, order lines, and order-line modifiers. The backend creates a `postgres.js` client only when a database-backed route needs it, using the backend-only `DATABASE_URL` environment variable.

## Communication and data flows

Current flow: Expo starts the application, `index.ts` registers the root component, and `App.tsx` renders locally. The API responds to its health check. No application network request or persisted data flow exists.

Planned flow: the frontend will call a versioned HTTP API over HTTPS; the API will validate and apply POS business rules before reading or writing PostgreSQL through Supabase. API and database contracts must be documented before implementation.

## Architectural decisions

- The repository uses a simple, multi-application layout: the existing Expo application is isolated in `frontend/`; root documentation is shared.
- The backend and database templates contain only the minimum runnable artifacts: a health check, a migration location, and local development configuration.
- Expo configuration remains with the frontend package so asset paths and development commands resolve from the Expo project root.
