# Local Development and Startup Guide

This guide starts the current development templates: the Expo frontend, Express API health endpoint, and empty local PostgreSQL database. The frontend does not yet call the API or database, so each service is verified independently.

## Prerequisites

- Docker Desktop, or Docker Engine with the Docker Compose plugin
- For phone testing: Expo Go installed on the phone and an internet connection
- For running services outside Docker: Node.js 20.19 or later and npm

## First-time setup

From the repository root, create the ignored local database configuration:

```bash
cp database/.env.example database/.env
```

Open `database/.env` and replace `POSTGRES_PASSWORD` with a local development password. Do not commit this file.

## Start the complete Docker stack (web preview)

```bash
docker compose up --build
```

This starts:

| Service | Purpose | Verify it at |
| --- | --- | --- |
| `frontend` | Expo web development server | http://localhost:8081 |
| `api` | Express API template | http://localhost:3000/health |
| `database` | Empty local PostgreSQL 17 instance | `localhost:5432` |

The API health endpoint should return:

```json
{"status":"ok"}
```

Follow logs with `docker compose logs -f`, or target a service with `docker compose logs -f api`.

Stop the stack with `Ctrl+C`, then remove stopped containers with:

```bash
docker compose down
```

To remove the persisted local PostgreSQL data as well, run the following only when that data is no longer needed:

```bash
docker compose down --volumes
```

## Test the Expo app on a phone through Docker

The normal `frontend` Compose service runs Expo web. For Expo Go, start the API and database first, then run a separate Expo Tunnel container so its QR code is displayed in your terminal.

In the first terminal:

```bash
docker compose up --build database api
```

In a second terminal:

```bash
docker compose run --rm --service-ports frontend npm run start -- --tunnel
```

Scan the resulting QR code with Expo Go. Keep the second command running while testing. Do not also start the normal `frontend` Compose service, because it uses the same Expo development port.

If Expo asks to install its tunnel helper, approve that prompt. The tunnel needs internet access from the Docker container and the phone.

## Run services without Docker

Use separate terminals:

```bash
# Frontend: phone testing
cd frontend
npm install
npm run start -- --tunnel
```

```bash
# Backend: API template
cd backend
npm install
npm run dev
```

For a database, use the Docker `database` service:

```bash
docker compose up database
```

## Current limitations

- PostgreSQL has no schema, migrations, or seed data yet.
- The API has only `GET /health` and does not connect to PostgreSQL.
- The frontend currently renders a starter screen and does not request data from the API.
