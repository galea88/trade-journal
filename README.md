# Trading Journal App

A trading journal web application where retail traders can log their trades, track positions, and review performance across different views.

## Stack

- **Frontend** (`artifacts/trading-journal`) — Next.js 15, React 19, TypeScript, Tailwind CSS 4, Zod, Clerk (auth), Jest
- **API server** (`artifacts/api-server`) — Express 5, TypeScript, Drizzle ORM, Clerk (auth)
- **Database** (`lib/db`) — PostgreSQL via Drizzle ORM/Kit
- **API contract** (`lib/api-spec`) — OpenAPI spec

## Run & Operate

### Prerequisites

- Node.js and npm
- A PostgreSQL database (`DATABASE_URL`)
- A [Clerk](https://clerk.com) application (auth)

### Install

```bash
npm install
```

### Environment variables

`artifacts/api-server/.env`:

| Variable                | Description                    |
| ----------------------- | ------------------------------ |
| `PORT`                  | Port the API server listens on |
| `NODE_ENV`              | `development` / `production`   |
| `DATABASE_URL`          | PostgreSQL connection string   |
| `CLERK_PUBLISHABLE_KEY` | Clerk publishable key          |
| `CLERK_SECRET_KEY`      | Clerk secret key               |

`artifacts/trading-journal/.env.local`:

| Variable                            | Description                                     |
| ----------------------------------- | ----------------------------------------------- |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Clerk publishable key                           |
| `CLERK_SECRET_KEY`                  | Clerk secret key                                |
| `NEXT_PUBLIC_CLERK_PROXY_URL`       | Clerk proxy URL (routed through the API server) |
| `NEXT_PUBLIC_SENTRY_DSN`            | Sentry DSN (optional)                           |

### Database

Push the Drizzle schema to your database:

```bash
npm run push --workspace=lib/db
```

### Develop

Run the API server and frontend in separate terminals:

```bash
npm run dev-server   # API server on the configured PORT
npm run dev-front    # Next.js app on http://localhost:3000
```
