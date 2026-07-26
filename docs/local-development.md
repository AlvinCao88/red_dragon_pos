# Local Development and Startup Guide

This guide starts the current development templates: the Expo frontend and Express API health endpoint. The frontend does not yet call the API or database, so each service is verified independently.

## Prerequisites

- Docker Desktop, or Docker Engine with the Docker Compose plugin
- For phone testing: Expo Go installed on the phone and an internet connection
- For running services outside Docker: Node.js 20.19 or later and npm

## First-time setup

From the repository root, create the backend database configuration after the Supabase project has been created:

```bash
cp backend/.env.example backend/.env
```

Open `backend/.env` and replace `DATABASE_URL` with the connection string from Supabase's **Connect** panel. Do not commit this file.

## Start the complete Docker stack (web preview)

```bash
docker compose up --build
```

This starts:

| Service | Purpose | Verify it at |
| --- | --- | --- |
| `frontend` | Expo web development server | http://localhost:8081 |
| `api` | Express API template | http://localhost:3000/health |

The API health endpoint should return:

```json
{"status":"ok"}
```

Follow logs with `docker compose logs -f`, or target a service with `docker compose logs -f api`.

Stop the stack with `Ctrl+C`, then remove stopped containers with:

```bash
docker compose down
```

To remove the local dependency volumes as well, run:

```bash
docker compose down --volumes
```

## Test the Expo app on a phone through Docker

The normal `frontend` Compose service runs Expo web. For Expo Go, start the API first, then run a separate Expo Tunnel container so its QR code is displayed in your terminal.

In the first terminal:

```bash
docker compose up --build api
```

In a second terminal:

```bash
docker compose run --rm --service-ports frontend npm run start -- --tunnel
```

Scan the resulting QR code with Expo Go. Keep the second command running while testing. Do not also start the normal `frontend` Compose service, because it uses the same Expo development port.

If Expo asks to install its tunnel helper, approve that prompt. The tunnel needs internet access from the Docker container and the phone.

## Supabase database

Follow [the Supabase database guide](../supabase/README.md) to link the hosted project and deploy the schema. Database access remains backend-only; do not put `DATABASE_URL` in the Expo application.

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

## Current limitations

- The API has only `GET /health` and does not connect to PostgreSQL.
- The frontend currently renders a starter screen and does not request data from the API.
- The Supabase project must be linked and migrations deployed before database-backed API routes can be added.
