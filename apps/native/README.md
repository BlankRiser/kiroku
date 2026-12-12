# `apps/native` — Kiroku Mobile App (Expo / React Native)

The **Expo / React Native** companion application skeleton connected to Kiroku's authentication and oRPC backend.

## What It Does

- Uses **Expo Router** (`app/`) with drawer and tab navigation (`app/(drawer)/`).
- Connects to `apps/server` using `@better-auth/expo` + `expo-secure-store` for native session persistence and `@orpc/tanstack-query` for typed RPC calls.
- Styled with **HeroUI Native**, **Tailwind CSS**, and **Uniwind**.
- Currently provides API health status inspection, Better Auth sign-in/sign-up, and authenticated session verification (`app/(drawer)/index.tsx`), serving as the foundation for upcoming mobile memo capture.

## Environment Variables

Defined in [`.env.schema`](./.env.schema) via Varlock (example in [`.env.example`](./.env.example)):

| Variable | Description | Example |
| :--- | :--- | :--- |
| `NODE_ENV` | Runtime environment | `development` |
| `EXPO_PUBLIC_SERVER_URL` | Reachable URL of `apps/server` from device/emulator | `http://localhost:3000` |

## Commands

Run from root (`bun run dev:native`) or inside `apps/native`:

```bash
bun run dev          # Start Expo dev server with cleared cache
bun run ios          # Run on iOS Simulator
bun run android      # Run on Android Emulator
bun run web          # Run Expo web target
bun run check-types  # Verify TypeScript types against @kiroku/api
```
