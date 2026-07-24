# Red Dragon

Red Dragon is an early-stage restaurant point-of-sale (POS) project. Its goal is a fast, tablet-first experience for taking and managing complex restaurant orders, including combinations, customizations, and modifications.

## Goals

- Make restaurant order-taking clear and efficient.
- Support a large, configurable menu and reliable order management.
- Grow into a maintainable system with a mobile client, API, and cloud-hosted data store.

## Current status

The repository contains a minimal Expo/React Native application, an Express health-check template, and Supabase-ready PostgreSQL schema migrations. Database-backed API routes, authentication, and payment features are planned.

## Technology

Current: Expo SDK 54, React Native, React, TypeScript, Express, `postgres.js`, and Supabase CLI migrations.

Planned: Supabase/PostgreSQL for persistent data. Docker Compose runs the frontend and API only; Supabase manages the database.

## Architecture

Today, the Expo application renders a starter React Native screen locally. The intended client–API–database architecture is documented in [architecture.md](docs/architecture.md).

## Repository layout

```text
Red_Dragon/
├── frontend/     # Expo / React Native application and its npm package
├── backend/      # Express API template (health endpoint only)
├── supabase/     # Supabase schema migrations and optional seed data
├── docs/         # Architecture, engineering, AI, and progress documentation
├── compose.yaml  # Local development stack
├── README.md     # Project entry point
└── ...           # Repository configuration
```

## Getting started

See the [local development and startup guide](docs/local-development.md) for Docker, web preview, Expo Go phone testing through an Expo Tunnel, individual-service commands, verification URLs, and safe shutdown instructions.

## Documentation

- [Architecture](docs/architecture.md)
- [Code standards](docs/code-standards.md)
- [AI development guidelines](docs/ai-development-guidelines.md)
- [Progress tracker](docs/progress-tracker.md)
- [Local development and startup guide](docs/local-development.md)
- [Supabase database guide](supabase/README.md)

## License

This is a private project and is not licensed for redistribution or commercial use.
