# `apps/server` — Kiroku API Server

The **Elysia + Bun** HTTP backend powering authentication, oRPC endpoints, OpenAPI documentation, and rich tweet metadata caching.

## What It Does

Configured in [`src/index.ts`](./src/index.ts):

- **Authentication (`/api/auth/*`)**: Mounts Better Auth from `@kiroku/auth` with Drizzle PostgreSQL storage.
- **Typed RPC (`/rpc*`)**: Handles all `appRouter` procedures (`memos`, `tags`, `preferences`, `privacy`, `linkPreviews`, `notes`, `tasks`) from `@kiroku/api`, passing per-request database, session, and `x-kiroku-private-token` unlock header in [`src/context.ts`](./src/context.ts).
- **OpenAPI Reference (`/api-reference*`)**: Serves interactive API documentation generated from Zod schemas via `@orpc/openapi`.
- **Tweet Proxy (`/api/tweet/:id`)**: Cached server endpoint wrapping `react-tweet/api` (`getTweet`) with in-memory TTL caching.
- **Media Uploads (`/api/uploads`, `/api/uploads/:userId/:filename`, `/api/storage-info`)**: Stores uploaded images, voice memos, and files in MinIO / S3 via `@aws-sdk/client-s3` (with `forcePathStyle: true` for HTTP/non-HTTPS self-hosted endpoints and automatic bucket creation) or local `.kiroku-uploads` when S3 is unconfigured.
- **Health Check (`/` & `--healthcheck`)**: Returns `OK` on `http://localhost:3000` and supports `--healthcheck` for container probes.

## Environment Variables

Defined in [`.env.schema`](./.env.schema) (with types in [`src/env.ts`](./src/env.ts), validated at runtime with Zod in [`src/env.server.ts`](./src/env.server.ts), and example in [`.env.example`](./.env.example)):

| Variable | Description | Example |
| :--- | :--- | :--- |
| `NODE_ENV` | Runtime environment (`development`, `production`, `test`) | `development` |
| `BETTER_AUTH_SECRET` | Random secret (`>= 32` chars) used by Better Auth and private PIN tokens | `<64-char-hex>` |
| `BETTER_AUTH_URL` | Public URL of this API server | `http://localhost:3000` |
| `CORS_ORIGIN` | Allowed frontend origin | `http://localhost:3001` |
| `DATABASE_URL` | PostgreSQL connection string | `postgresql://postgres:password@localhost:5432/kiroku` |
| `S3_ENDPOINT` | Optional S3 / MinIO endpoint URL (HTTP or HTTPS) | `http://localhost:9000` |
| `S3_REGION` | S3 region | `us-east-1` |
| `S3_BUCKET` | Bucket name for uploaded media (auto-created if missing) | `kiroku-media` |
| `S3_ACCESS_KEY_ID` | S3 / MinIO access key | `minioadmin` |
| `S3_SECRET_ACCESS_KEY` | S3 / MinIO secret key | `minioadmin` |
| `S3_CONSOLE_URL` | Optional browser URL for visiting the bucket (shown in Settings → About) | `http://localhost:9001/browser/kiroku-media` |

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

Built with [`Dockerfile`](./Dockerfile), which compiles `src/index.ts` into a standalone Bun binary (`/app/server`) on `gcr.io/distroless/cc-debian12`, runs pending Drizzle SQL migrations from `MIGRATIONS_DIR` (`/app/migrations`) against PostgreSQL on startup, and serves port `3000`.
