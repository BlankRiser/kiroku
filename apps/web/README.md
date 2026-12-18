# `apps/web` — Kiroku Web Application

The primary browser client for **Kiroku**, built with **React 19**, **Vite 8**, **TanStack Router**, **TanStack DB**, **TanStack Query**, and **Tailwind CSS v4**.

## What It Does

- **Memo Workspace (`/`)**: Markdown memo composer, date-grouped timeline, virtualized memo list, pinning, tag assignment/filtering (synced to URL search params), and inline or bottom-grouped rich media placement.
- **Rich Previews**:
  - Product & Event rich link cards (prices, ratings, availability, event dates & venues, and readable URL-slug fallback cards).
  - Interactive MapLibre GL map cards supporting OpenStreetMap (default), VersaTiles, and OpenFreeMap Liberty styles.
  - YouTube embeds, X/Twitter embeds (`react-tweet`), Pinterest pins, and direct image/video previews.
- **Private Memo Vault**: PIN setup/unlock dialog flow and locked state hiding for private memos.
- **Multi-Page Settings (`/settings/*`)**:
  - `/settings/personalization` — 11 color themes + Light/Dark/System modes
  - `/settings/memo` — Default privacy, default tag, rich preview placement, and map style
  - `/settings/account` — Profile, password, PIN management, and sign-out/delete account
  - `/settings/import-export` — Chunked CSV export and backup import
  - `/settings/shortcuts` — Interactive workspace keyboard shortcuts reference
  - `/settings/rules` & `/settings/about` — Upcoming automation roadmap and storage info
- **Upcoming Section Routes**: `/notes`, `/todo`, and `/calendar` roadmap views.

## Environment Variables

Defined in [`.env.schema`](./.env.schema) via Varlock (example in [`.env.example`](./.env.example)):

| Variable | Description | Default / Example |
| :--- | :--- | :--- |
| `NODE_ENV` | Runtime mode (`development`, `production`, `test`) | `development` |
| `VITE_SERVER_URL` | Base URL of the `apps/server` API | `http://localhost:3000` |

## Commands

Run from root (`bun run dev:web`) or inside `apps/web`:

```bash
bun run dev          # Vite dev server on http://localhost:3001
bun run build        # Build @kiroku/api types + production bundle into dist/
bun run check-types  # Build types, run Vite build, and run tsc --noEmit
```

## Docker

Built with [`Dockerfile`](./Dockerfile) on `nginx:alpine-slim` and served via [`nginx.conf`](./nginx.conf) on container port `80` (mapped to host `3001` in `docker-compose.yml`).
