# END OF THE WORLD: 2030

Private classroom beta for a six-team strategy simulation about the UN
Sustainable Development Goals. This repository contains the application source
and Replit workspace configuration. It is not approved for public app
deployment. Do not use real student data.

## Requirements

- Node.js 24
- pnpm
- A PostgreSQL database for room persistence
- Clerk credentials for sign-in

## Local setup

1. Clone this repository and enter its directory.

```sh
git clone https://github.com/aanonimuzz/End-of-World-117IP.git
cd End-of-World-117IP
```

2. Install dependencies with `pnpm install --frozen-lockfile`.
3. Configure the environment variable names listed below in your local
   environment. Keep credentials in a local secret manager or ignored
   environment file; never commit values.
4. Push the development database schema using the migration instructions.
5. Start the API and web services in separate terminals.

```sh
pnpm --filter @workspace/api-server run dev
pnpm --filter @workspace/end-of-the-world-2030 run dev
```

The first authenticated account to create a room claims the single teacher
controller slot. Use a private, non-production database for local development.

## Environment variables

Required names:

- `DATABASE_URL`
- `CLERK_PUBLISHABLE_KEY`
- `CLERK_SECRET_KEY`
- `VITE_CLERK_PUBLISHABLE_KEY`

Runtime/configuration names that may be supplied by the host:

- `PORT`
- `BASE_PATH`
- `NODE_ENV`
- `LOG_LEVEL`
- `REPL_ID`
- `VITE_CLERK_PROXY_URL`

The API reads `CLERK_PUBLISHABLE_KEY` and `CLERK_SECRET_KEY`. The web client
reads `VITE_CLERK_PUBLISHABLE_KEY` and optionally `VITE_CLERK_PROXY_URL`.
`DATABASE_URL` must point to PostgreSQL. This README intentionally contains
variable names only, not values.

## Database schema

The schema is defined in `lib/db/src/schema/`. For a development database,
configure `DATABASE_URL` and run:

```sh
pnpm --filter @workspace/db run push
```

This uses Drizzle Kit to synchronize the schema. Do not run it against a
production database. Review schema changes and use a separately approved
production migration process before any production use. Do not use the
`push-force` script for routine setup.

## Testing and build checks

```sh
# Server-authoritative engine tests
pnpm --filter @workspace/api-server run test

# Typecheck all workspace packages
pnpm run typecheck

# Build all configured packages
PORT=20896 BASE_PATH=/ pnpm run build
```

The engine test suite covers configured resolution, access-control boundaries,
graph calculations, and submission uniqueness. Typechecking and builds do not
require a database connection; database-backed flows require a configured
PostgreSQL database.

## API contract and generated source

`lib/api-spec/openapi.yaml` is the API contract source of truth. After changing
it, regenerate the checked-in API client and validation source:

```sh
pnpm --filter @workspace/api-spec run codegen
```

Generated API source is retained because it is a build input. Compiled output,
dependency directories, local credentials, database dumps, and test output are
ignored and should not be committed.

## Product status and privacy

See [`artifacts/end-of-the-world-2030/README.md`](artifacts/end-of-the-world-2030/README.md)
for the implemented slice, provisional rules, and incomplete features. This is
a private beta. Teacher provisioning, some game rules, and privacy behavior
need review before any public launch. Do not publish the app or enter real
student data.
