# `@kiroku/auth`

Shared **Better Auth** configuration factory used by `apps/server` and typed across the backend.

## What It Provides

- **`createAuth(env, database, desktopOrigins, beforeDeleteUser)` ([`src/index.ts`](./src/index.ts))**:
  - Connects Better Auth to PostgreSQL via `@better-auth/drizzle-adapter` (`relations-v2` mode) using `@kiroku/db/schema/auth`.
  - Enables email & password authentication and user deletion (`user.deleteUser.enabled = true`). The server supplies a callback that removes user-owned media before account records are deleted.
  - Configures trusted origins (`CORS_ORIGIN`, `kiroku://`, `exp://`, `http://localhost:8081`, and optional extra origins).
  - Enables `@better-auth/expo` plugin for React Native / Expo deep-link and secure-store auth flows.
  - Configures HTTP-only cookie attributes (`sameSite: "none"`, `secure: true`, `httpOnly: true`).
- **`Session` Type**: Re-exports inferred Better Auth session types (`typeof createAuth["$Infer"]["Session"]`).

## Usage

- Imported by [`apps/server/src/services.ts`](../../apps/server/src/services.ts) to instantiate the singleton `auth` service.
- Consumed in [`apps/server/src/context.ts`](../../apps/server/src/context.ts) to resolve request sessions via `auth.api.getSession`.
