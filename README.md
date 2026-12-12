<div align="center">
  <a href="https://github.com/blankriser/kiroku">
    <img src="./apps/web/public/favicon.svg" alt="Kiroku Feather Logo" width="76" height="76" />
  </a>
  <h1>Kiroku</h1>
  <p>
    <strong>A minimal, keyboard-first personal workspace to capture, organize, and protect the things worth remembering.</strong>
  </p>
  <p>
    Built with React, TanStack Router &amp; DB, oRPC, Elysia, Better Auth, Drizzle ORM, PostgreSQL, and Bun.
  </p>
  <p>
    <a href="https://github.com/blankriser/kiroku">Repository</a> •
    <a href="#quick-start-one-line-docker-setup">One-Line Setup</a> •
    <a href="#features">Features</a> •
    <a href="#upcoming-features-roadmap">Roadmap</a> •
    <a href="#os-setup-guides">OS Guides</a> •
    <a href="#monorepo-structure">Packages</a>
  </p>
</div>

---

## Overview

Traditional productivity tools encourage building complex databases before jotting down a single thought. **Kiroku** takes the opposite approach: an effortless, keyboard-first memo stream backed by PostgreSQL, end-to-end TypeScript safety, rich link intelligence, and PIN-protected private memos.

---

## Features

### Memo Stream & Writing
- **Effortless capture & editing**: Markdown memo composer with instant optimistic updates (`@tanstack/db`), keyboard submit (`Enter` / `Mod+Enter`), pinning, copy, and inline edit/delete actions.
- **Timeline & search**: Reverse-chronological stream with virtualized rendering (`@tanstack/react-virtual`), live text search (`/`), and URL-synced tag/visibility filters.
- **Colored tags**: Create custom tags with curated palette colors, filter the timeline by tag, or configure a default tag applied automatically to new memos.
- **Keyboard-first workflow**: Full hotkey navigation (`N` composer, `/` search, `J`/`K` select memo, `E` edit, `Delete` remove, `G` then `T` filter tags, `?` shortcuts modal).

### Rich Link Previews & Media Intelligence
All detected URLs in a memo can render **inline with paragraphs** (default) or **grouped below the memo**, configurable in `/settings/memo`:
- **Product, Event & Place Previews**: Extracts Schema.org `JSON-LD` (`Product`, `ProductGroup`, `Event`, `Restaurant`/`Place`) and OpenGraph/commerce meta tags for prices, price ranges, ratings, review counts, stock availability, event dates, and venues, with readable URL-slug fallback cards for blocked domains and 7-day PostgreSQL caching.
- **Interactive Maps**: Detects Google Maps links (including `maps.app.goo.gl` short links) and renders interactive MapLibre GL map previews with configurable tile styles (**OpenStreetMap** default, **VersaTiles**, **OpenFreeMap Liberty**).
- **Rich Media Embeds**: Built-in support for YouTube embeds, X/Twitter posts (`react-tweet`), Pinterest pins, and direct image/video links.

### Privacy & Security
- **Private Memo Vault**: Lock sensitive memos behind a **6-digit PIN** hashed on the server (`scrypt` + HMAC-signed unlock token stored per session), with account-level reset/change flows and optional "default new memos to private" mode.
- **Authentication**: Email/password authentication via Better Auth with secure HTTP-only cookies and Expo mobile integration support.

### Personalization & Data Ownership
- **11 Built-in Themes & 3 Modes**: Choose between **Paper**, **Midnight**, **Latte**, **Mist**, **Dusk**, **Catppuccin**, **Dracula**, **Vesper**, **T3 Chat**, **Tokyo Night**, and **Nord** in **Light**, **Dark**, or **System** mode — synced to PostgreSQL and pre-applied before hydration to prevent theme flicker.
- **CSV Import & Export**: Export your entire memo stream cleanly to CSV or batch-import backups with automatic tag creation and private-vault protection checks.

### Architecture & Developer Experience
- **Type-Safe Full-Stack**: Shared Zod schemas and utilities (`@kiroku/shared`), oRPC API procedures + OpenAPI docs (`/api-reference`), Drizzle ORM schema definitions (`@kiroku/db`), and Turborepo task orchestration.
- **Containerized Stack**: Multi-service `docker-compose.yml` running **PostgreSQL 18**, **Elysia API (`apps/server`)**, and **Nginx Web (`apps/web`)** with automatic schema sync (`drizzle-kit push`).

---

## Upcoming Features (Roadmap)

The workspace navigation and API stubs (`packages/api/src/routers/future.ts`, `/notes`, `/todo`, `/calendar`, `/settings/rules`) already lay the groundwork for upcoming releases:

- **Notes (`/notes`)**: Long-form Markdown documents with titles, live preview, pinning, and shared search/tags alongside your daily memo stream.
- **To-do (`/todo`)**: Calm, lightweight task tracking with due dates, priorities, descriptions, and active/completed views.
- **Calendar (`/calendar`)**: Unified monthly and weekly date view bringing together memos, notes, and scheduled tasks.
- **Automation Rules (`/settings/rules`)**: Rule engine for automatic keyword/domain tagging, conditional privacy based on patterns or tags, scheduled daily log templates, and external capture webhooks.
- **Mobile Companion (`apps/native`)**: Expanding the Expo / React Native client beyond authentication & API connectivity into full mobile memo capture and timeline sync.

---

## Quick Start (One-Line Docker Setup)

The fastest way to run Kiroku is using the setup script in [`scripts/`](./scripts), which checks all system prerequisites (`git`, `docker`, `docker compose`, running Docker daemon, disk space, and port availability), clones `https://github.com/blankriser/kiroku`, generates secure `.env` files, and starts the full Docker Compose stack.

### macOS & Linux (`curl`)

```bash
curl -fsSL https://raw.githubusercontent.com/blankriser/kiroku/main/scripts/install.sh | bash
```

### macOS & Linux (`wget`)

```bash
wget -qO- https://raw.githubusercontent.com/blankriser/kiroku/main/scripts/install.sh | bash
```

### Windows (PowerShell)

```powershell
irm https://raw.githubusercontent.com/blankriser/kiroku/main/scripts/install.ps1 | iex
```

Once complete, open:
- **Web App**: [http://localhost:3001](http://localhost:3001)
- **API Server**: [http://localhost:3000](http://localhost:3000)
- **OpenAPI Docs**: [http://localhost:3000/api-reference](http://localhost:3000/api-reference)

To check prerequisites only without cloning or starting containers:

```bash
curl -fsSL https://raw.githubusercontent.com/blankriser/kiroku/main/scripts/install.sh | bash -s -- --check-only
```

---

## OS Setup Guides

<details>
<summary><strong>macOS (Apple Silicon &amp; Intel)</strong></summary>

1. **Install prerequisites**:
   ```bash
   xcode-select --install          # Provides git and curl
   brew install --cask docker      # Or download Docker Desktop from docker.com
   ```
2. **Start Docker Desktop** and wait until the status says *Engine running*.
3. **Run the installer**:
   ```bash
   curl -fsSL https://raw.githubusercontent.com/blankriser/kiroku/main/scripts/install.sh | bash
   ```
4. **Optional (Local Dev without Docker app containers)**:
   ```bash
   brew install oven-sh/bun/bun
   git clone https://github.com/blankriser/kiroku.git && cd kiroku
   bun install
   ```

</details>

<details>
<summary><strong>Linux (Ubuntu / Debian, Fedora / RHEL, Arch)</strong></summary>

1. **Install Git, curl/wget, and Docker + Compose v2**:
   - **Ubuntu / Debian**:
     ```bash
     sudo apt-get update
     sudo apt-get install -y git curl docker.io docker-compose-v2
     sudo systemctl enable --now docker
     sudo usermod -aG docker "$USER" && newgrp docker
     ```
   - **Fedora / RHEL**:
     ```bash
     sudo dnf install -y git curl docker docker-compose-plugin
     sudo systemctl enable --now docker
     sudo usermod -aG docker "$USER" && newgrp docker
     ```
   - **Arch Linux**:
     ```bash
     sudo pacman -S --needed git curl docker docker-compose
     sudo systemctl enable --now docker
     sudo usermod -aG docker "$USER" && newgrp docker
     ```
2. **Run the installer** (`curl` or `wget`):
   ```bash
   curl -fsSL https://raw.githubusercontent.com/blankriser/kiroku/main/scripts/install.sh | bash
   # or
   wget -qO- https://raw.githubusercontent.com/blankriser/kiroku/main/scripts/install.sh | bash
   ```

</details>

<details>
<summary><strong>Windows 10 / 11 (PowerShell or WSL2)</strong></summary>

1. **Install prerequisites**:
   - Install [Docker Desktop for Windows](https://docs.docker.com/desktop/install/windows-install/) (WSL 2 backend enabled) and start Docker Desktop.
   - Install Git (for PowerShell) or enable Ubuntu in WSL2:
     ```powershell
     winget install Git.Git Docker.DockerDesktop
     ```
2. **Option A — Native PowerShell**:
   ```powershell
   irm https://raw.githubusercontent.com/blankriser/kiroku/main/scripts/install.ps1 | iex
   ```
3. **Option B — Inside WSL2 (Ubuntu/Debian)**:
   ```bash
   curl -fsSL https://raw.githubusercontent.com/blankriser/kiroku/main/scripts/install.sh | bash
   ```

</details>

---

## Manual Docker Setup

If you prefer cloning manually:

```bash
git clone https://github.com/blankriser/kiroku.git
cd kiroku

cp apps/server/.env.example apps/server/.env
cp apps/web/.env.example apps/web/.env
cp apps/native/.env.example apps/native/.env
```

Edit `apps/server/.env` and set a strong random `BETTER_AUTH_SECRET` (at least 32 characters, e.g. `openssl rand -hex 32`), then build and launch:

```bash
bun run docker:up
```

Useful Docker commands from the root directory:
- `bun run docker:logs` — Tail logs across `postgres`, `server`, and `web`
- `bun run docker:down` — Stop and remove containers

---

## Local Development Setup

### Prerequisites
- [Bun](https://bun.sh/) `1.4.2+`
- [Docker](https://docs.docker.com/get-docker/) (for local PostgreSQL 18 via `docker-compose.yml`)

### Run Locally

1. Install workspace dependencies (runs `varlock codegen` automatically via `postinstall`):

   ```bash
   bun install
   ```

2. Create `.env` files from the examples:

   ```bash
   cp apps/server/.env.example apps/server/.env
   cp apps/web/.env.example apps/web/.env
   cp apps/native/.env.example apps/native/.env
   ```

   Update `BETTER_AUTH_SECRET` in `apps/server/.env` to a random string of 32+ characters.

3. Start PostgreSQL and push the Drizzle schema:

   ```bash
   bun run db:start
   bun run db:push
   ```

4. Start all dev servers (`web` on `:3001`, `server` on `:3000`):

   ```bash
   bun run dev
   ```

   Or run individual targets: `bun run dev:web`, `bun run dev:server`, `bun run dev:native`.

### Quality & Verification Commands

- `bun run check` — Run Ultracite / Biome lint & format checks
- `bun run fix` — Auto-fix formatting and lint issues
- `bun run check-types` — Run TypeScript typechecking & package builds across the monorepo
- `bun run build` — Build all packages and apps via Turborepo

---

## Monorepo Structure

### Apps (`apps/`)

| App | Description | Docs |
| :--- | :--- | :--- |
| `apps/web` | React + Vite + TanStack Router SPA (memo timeline, Markdown, rich link/map previews, settings) | [`apps/web/README.md`](./apps/web/README.md) |
| `apps/server` | Elysia + Bun API host serving Better Auth, oRPC (`/rpc`), OpenAPI (`/api-reference`), and tweet proxy | [`apps/server/README.md`](./apps/server/README.md) |
| `apps/native` | Expo / React Native mobile companion app (Better Auth Expo + oRPC client + HeroUI Native) | [`apps/native/README.md`](./apps/native/README.md) |

### Packages (`packages/`)

| Package | Description | Docs |
| :--- | :--- | :--- |
| `@kiroku/api` | oRPC router definitions (`memos`, `tags`, `preferences`, `privacy`, `linkPreviews`, `future`) | [`packages/api/README.md`](./packages/api/README.md) |
| `@kiroku/auth` | Better Auth factory configured with Drizzle PostgreSQL adapter and Expo support | [`packages/auth/README.md`](./packages/auth/README.md) |
| `@kiroku/db` | Drizzle PostgreSQL schema, query repositories, migrations, and DB client factory | [`packages/db/README.md`](./packages/db/README.md) |
| `@kiroku/shared` | Shared Zod schemas, constants, URL/commerce/map/date/tag utilities | [`packages/shared/README.md`](./packages/shared/README.md) |
| `@kiroku/query-collections` | TanStack DB collections & optimistic mutations synced with oRPC + TanStack Query | [`packages/query-collections/README.md`](./packages/query-collections/README.md) |
| `@kiroku/ui` | Shared shadcn/ui + Base UI component library, Tailwind CSS v4 theme tokens, and theme manager | [`packages/ui/README.md`](./packages/ui/README.md) |
| `@kiroku/config` | Shared base TypeScript compiler configuration extended across apps and packages | [`packages/config/README.md`](./packages/config/README.md) |

### Setup Scripts (`scripts/`)

| Path | Description | Docs |
| :--- | :--- | :--- |
| `scripts/install.sh` | One-line POSIX/Bash prerequisite checker and Docker installer (`curl` / `wget`) | [`scripts/README.md`](./scripts/README.md) |
| `scripts/install.ps1` | Windows PowerShell prerequisite checker and Docker installer | [`scripts/README.md`](./scripts/README.md) |
