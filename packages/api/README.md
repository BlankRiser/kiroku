# `@kiroku/api`

The end-to-end type-safe **oRPC API router package** shared between `apps/server` (handler execution) and client apps (`apps/web`, `apps/native`, `@kiroku/query-collections`).

## What It Provides

- **Base Procedures ([`src/index.ts`](./src/index.ts))**:
  - `publicProcedure` — Unauthenticated procedures
  - `protectedProcedure` — Requires an active Better Auth session
  - `workspaceProcedure` — Resolves the active user workspace ID cleanly
- **Routers ([`src/routers/`](./src/routers))**:
  - `memosRouter` (`memos.ts`) — Paginated memo listing, creation, edits, deletion, pinning, CSV batch import & export
  - `tagsRouter` (`tags.ts`) — Tag CRUD and memo tag assignment/removal
  - `preferencesRouter` (`preferences.ts`) — User theme, color mode, default privacy, default tag, preview placement (`inline` / `bottom`), and map style (`osm` / `versatiles` / `liberty`)
  - `privacyRouter` (`privacy.ts`) — 6-digit PIN setup, verification, HMAC unlock tokens, and PIN reset/change
  - `linkPreviewsRouter` (`link-previews.ts`) — Server-side metadata fetching & 7-day DB caching for Schema.org JSON-LD (`Product`, `Event`, `Restaurant`), OpenGraph tags, Google Maps coordinates, Pinterest pins, and URL-slug fallbacks
  - `notesRouter` / `tasksRouter` (`future.ts`) — Typed API stubs reserved for upcoming Notes & To-do features
- **Client Type Exports**: Exports `appRouter`, `AppRouter`, and `AppRouterClient` for `@orpc/client` and `@orpc/tanstack-query`.

## Usage

- **Server (`apps/server`)**: Wraps `appRouter` with `RPCHandler` (`/rpc`) and `OpenAPIHandler` (`/api-reference`).
- **Clients (`apps/web`, `apps/native`, `@kiroku/query-collections`)**: Imports `AppRouterClient` types so every query and mutation is checked end-to-end at compile time.
