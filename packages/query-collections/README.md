# `@kiroku/query-collections`

Client-side reactive data store powered by **TanStack DB (`@tanstack/db`, `@tanstack/query-db-collection`)**, **TanStack Query**, and **oRPC**.

## What It Provides

- **`createKirokuCollections({ client, queryClient })` ([`src/index.ts`](./src/index.ts))**: Instantiates and coordinates reactive collections:
  - [`collections/memos/memos-collection.ts`](./src/collections/memos/memos-collection.ts) — Windowed/paginated memo stream collection synchronized with `client.memos` and automatic tag refetch on sync
  - [`collections/tags/tags-collection.ts`](./src/collections/tags/tags-collection.ts) — User tags collection that cascades tag deletions cleanly into in-memory memos
  - [`collections/notes/notes-collection.ts`](./src/collections/notes/notes-collection.ts) — Notes collection wired for upcoming Notes support
  - [`collections/tasks/tasks-collection.ts`](./src/collections/tasks/tasks-collection.ts) — Tasks collection wired for upcoming To-do support
- **Optimistic Mutations ([`src/mutations/`](./src/mutations))**:
  - `memo-mutations.ts` — Optimistic memo create/update/delete/pin and tag create/update/delete/assign actions with server reconciliation
  - `retry.ts` — Mutation retry helper utilities

## Usage

Initialized in [`apps/web/src/lib/collections.ts`](../../apps/web/src/lib/collections.ts) and queried reactively across web UI hooks with `@tanstack/react-db`.
