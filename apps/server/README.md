# `apps/server` — Kiroku API Server

The **Elysia + Bun** HTTP backend powering authentication, oRPC endpoints, OpenAPI documentation, and rich tweet metadata caching.

## What It Does

Configured in [`src/index.ts`](./src/index.ts):

- **Authentication (`/api/auth/*`)**: Mounts Better Auth from `@kiroku/auth` with Drizzle PostgreSQL storage.
- **Typed RPC (`/rpc*`)**: Handles all `appRouter` procedures (`memos`, `tags`, `preferences`, `privacy`, `linkPreviews`, `notes`, `tasks`) from `@kiroku/api`, passing per-request database, session, and `x-kiroku-private-token` unlock header in [`src/context.ts`](./src/context.ts).
- **OpenAPI Reference (`/api-reference*`)**: Serves interactive API documentation generated from Zod schemas via `@orpc/openapi`.
- **Tweet Proxy (`/api/tweet/:id`)**: Cached server endpoint wrapping `react-tweet/api` (`getTweet`) with in-memory TTL caching.
- **Health Check (`/`)**: Returns `OK` on `http://localhost:3000` for Docker and uptime probes.

## Environment Variables

Defined in [`.env.schema`](./.env.schema) via Varlock (example in [`.env.example`](./.env.example)):

| Variable | Description | Example |
| :--- | :--- | :--- |
| `NODE_ENV` | Runtime environment (`development`, `production`, `test`) | `development` |
| `BETTER_AUTH_SECRET` | Random secret (`>= 32` chars) used by Better Auth and private PIN tokens | `<64-char-hex>` |
| `BETTER_AUTH_URL` | Public URL of this API server | `http://localhost:3000` |
| `CORS_ORIGIN` | Allowed frontend origin | `http://localhost:3001` |
| `DATABASE_URL` | PostgreSQL connection string | `postgresql://postgres:password@localhost:5432/kiroku` |

## Commands

Run from root (`bun run dev:server`) or inside `apps/server`:

```bash
bun run dev            # Start watch server on http://localhost:3000
bun run build          # Typecheck @kiroku/api and bundle with tsdown into dist/
bun run start          # Run production bundle (dist/index.mjs)
bun run check-types    # Typecheck API + server
bun run auth:generate  # Regenerate Better Auth Drizzle schema in packages/db
```

## Docker

Built with [`Dockerfile`](./Dockerfile), which compiles `dist/index.mjs`, runs `drizzle-kit push --force` against PostgreSQL on startup, and serves port `3000`.
