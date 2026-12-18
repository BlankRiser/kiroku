# `@kiroku/db`

PostgreSQL database schema, Drizzle ORM client factory, and query/mutation repositories.

## What It Provides

- **Database Client ([`src/index.ts`](./src/index.ts))**: Exports `createDb(env)` (`drizzle-orm/node-postgres` with relations), `runMigrations(db, migrationsFolder)`, and `Database` type.
- **Schema Tables ([`src/schema/`](./src/schema))**:
  - [`auth.ts`](./src/schema/auth.ts) — Better Auth tables (`user`, `session`, `account`, `verification`)
  - [`memos.ts`](./src/schema/memos.ts) — `memo`, `tag`, `memoTag`, and `linkPreview` (storing `location` JSONB map data and `richMeta` JSONB commerce/event metadata)
  - [`preferences.ts`](./src/schema/preferences.ts) — `userPreferences` (`theme`, `mode`, `defaultMemoPrivate`, `defaultTagId`, `memoPreviewLayout`, `mapStyle`, `privatePinHash`)
- **Data Repositories**:
  - [`src/memos.ts`](./src/memos.ts) — Memo pagination, search/tag/private queries, batch CSV import/export, tag CRUD, and link preview cache reads/upserts
  - [`src/preferences.ts`](./src/preferences.ts) — Theme and memo defaults persistence
  - [`src/privacy.ts`](./src/privacy.ts) — PIN `scrypt` hashing/verification and signed private-vault unlock tokens
- **Migrations & Config**: Configured via [`drizzle.config.ts`](./drizzle.config.ts) and [`.env.schema`](./.env.schema). The Docker server image runs SQL migrations from `src/migrations/` on startup, so run `bun run db:generate` after schema changes.

## Commands

Run from root (`bun run db:push`) or inside `packages/db`:

```bash
bun run db:push      # Push Drizzle schema directly to PostgreSQL
bun run db:generate  # Generate SQL migration files into src/migrations/
bun run db:migrate   # Apply generated migrations
bun run db:studio    # Open Drizzle Studio database browser
```

## Usage

Consumed by `@kiroku/api` routers and `@kiroku/auth` Drizzle adapter.
