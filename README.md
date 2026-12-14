<div align="center">
  <a href="https://github.com/blankriser/kiroku">
    <img src="./apps/web/public/favicon.svg" alt="Kiroku Feather Logo" width="76" height="76" />
  </a>
  <h1>Kiroku</h1>
  <p>
    <strong>A minimal, keyboard-first personal workspace to capture, organize, and protect the things worth remembering.</strong>
  </p>
  <p>
    <a href="https://github.com/blankriser/kiroku">Repository</a> •
    <a href="#features">Features</a> •
    <a href="#upcoming-features-roadmap">Roadmap</a> •
    <a href="#quick-start-one-line-docker-setup">One-Line Setup</a> •
    <a href="#os-setup-guides">OS Guides</a> •
    <a href="#monorepo-structure">Packages</a>
  </p>
</div>

---

## Overview

Most note apps force you to set up folders, templates, and databases before you even write a single sentence. **Kiroku** works like your own private, searchable feed: open it, type a thought or paste a link, press Enter, and move on with your day.

> [!NOTE]
> **Work in progress:** Kiroku is still under active development, so you may run into bugs, rough edges, or changing behavior between updates. Exporting a backup periodically and reporting any issues on [GitHub Issues](https://github.com/blankriser/kiroku/issues) helps a lot.

---

## Features

### Fast, Effortless Memo Stream
- **Write and save in seconds**: Jot down quick notes with full Markdown formatting (bold, lists, checklists, links, code snippets), press `Enter` to save immediately, or edit and pin important memos to the top.
- **Find anything fast**: Browse your memos chronologically by day, search your history live as you type, and filter by tags or visibility in one click.
- **Color-coded tags**: Group ideas with custom colored tags, filter your feed by tag, or choose a default tag so every new capture is organized automatically.

### Smart Previews for Every Link You Save
Drop any link into a memo and Kiroku turns it into a clean preview card — either **inline right where you pasted it** or **neatly grouped below your text** (customizable in Memo Settings):
- **Shopping & Events**: Paste a store or ticket link and see the product photo, price (or price range), star rating, review count, stock status, event date, and venue — and even when a website blocks previews, Kiroku builds a clean readable card from the link itself.
- **Interactive Maps**: Paste a Google Maps link (including short `maps.app.goo.gl` links) to get an interactive map preview inside your memo, with your choice of **OpenStreetMap**, **VersaTiles**, or **Liberty** map styles.
- **Videos, Social Posts & Media**: Watch YouTube videos, view X/Twitter posts and Pinterest pins, and preview shared images or video clips right inside your timeline.

### Private Memos Behind a 6-Digit PIN
- **Keep sensitive notes hidden**: Mark any memo as private and lock it behind your own 6-digit PIN so locked memos stay out of sight until you unlock your vault.
- **Privacy by default**: Optionally set all new memos to be created as private automatically, and update or reset your PIN anytime in Account Settings.

### Keyboard-First Workflow
- Move through your workspace without reaching for your mouse: press `N` to start writing, `/` to search, `J` / `K` to move up and down your stream, `E` to edit, `Delete` to remove, `G` then `T` to filter tags, and `?` anytime for the full shortcuts cheat sheet.

### Themes & Personalization
- **11 themes & Light/Dark/System modes**: Pick the look that fits your workspace (**Paper**, **Midnight**, **Latte**, **Mist**, **Dusk**, **Catppuccin**, **Dracula**, **Vesper**, **T3 Chat**, **Tokyo Night**, or **Nord**), saved automatically to your account across sessions.

### Your Data Is Always Yours
- **One-click CSV export & backup import**: Download all your memos and tags as a portable CSV spreadsheet anytime, or import a backup with automatic tag matching and privacy checks.

---

## Upcoming Features (Roadmap)

Several new views are already built into Kiroku's navigation and actively in development for upcoming releases:

- **Notes**: A dedicated space for longer documents and writing with titles and live Markdown previews alongside your quick daily memos.
- **To-do**: Calm, simple task tracking with due dates, priorities, and active vs. completed views without heavy project-management clutter.
- **Calendar**: A unified monthly and weekly date view showing all your memos, notes, and scheduled tasks by date.
- **Automation Rules**: Custom rules to automatically add tags, mark sensitive captures private, create recurring daily templates, or send captures from external tools.
- **Mobile App**: Expanding the mobile companion app so you can capture memos, browse your stream, and view private notes directly from iOS and Android.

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

### Host with the published images

Releases publish `ghcr.io/blankriser/kiroku-server` and `ghcr.io/blankriser/kiroku-web` to GHCR with `latest` as well as version tags (e.g. `0.0.1`, `0.0`, `0`). The example below uses `latest` so you stay on the newest release; replace `latest` with a specific version tag if you prefer to pin a release.

Create a directory for the deployment, then save the following as `compose.yaml` there:

```yaml
name: kiroku

services:
  postgres:
    image: postgres:18
    environment:
      POSTGRES_DB: kiroku
      POSTGRES_USER: postgres
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD:?Set POSTGRES_PASSWORD in .env}
    volumes:
      - postgres_data:/var/lib/postgresql
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U postgres -d kiroku"]
      interval: 10s
      timeout: 5s
      retries: 5
    restart: unless-stopped

  minio:
    image: minio/minio:latest
    command: server /data --console-address ":9001"
    environment:
      MINIO_ROOT_USER: ${MINIO_ROOT_USER:-minioadmin}
      MINIO_ROOT_PASSWORD: ${MINIO_ROOT_PASSWORD:?Set MINIO_ROOT_PASSWORD in .env}
    ports:
      - "${MINIO_PORT:-9000}:9000"
      - "${MINIO_CONSOLE_PORT:-9001}:9001"
    volumes:
      - minio_data:/data
    healthcheck:
      test: ["CMD", "mc", "ready", "local"]
      interval: 10s
      timeout: 5s
      retries: 5
    restart: unless-stopped

  server:
    image: ghcr.io/blankriser/kiroku-server:latest
    depends_on:
      postgres:
        condition: service_healthy
      minio:
        condition: service_healthy
    environment:
      NODE_ENV: production
      BETTER_AUTH_SECRET: ${BETTER_AUTH_SECRET:?Set BETTER_AUTH_SECRET in .env}
      BETTER_AUTH_URL: ${BETTER_AUTH_URL:-http://localhost:3000}
      CORS_ORIGIN: ${CORS_ORIGIN:-http://localhost:3001}
      DATABASE_URL: postgresql://postgres:${POSTGRES_PASSWORD}@postgres:5432/kiroku
      S3_ENDPOINT: ${S3_ENDPOINT:-http://minio:9000}
      S3_REGION: ${S3_REGION:-us-east-1}
      S3_BUCKET: ${S3_BUCKET:-kiroku-media}
      S3_ACCESS_KEY_ID: ${S3_ACCESS_KEY_ID:-minioadmin}
      S3_SECRET_ACCESS_KEY: ${S3_SECRET_ACCESS_KEY:-${MINIO_ROOT_PASSWORD}}
      S3_CONSOLE_URL: ${S3_CONSOLE_URL:-http://localhost:9001/browser/kiroku-media}
    ports:
      - "${API_PORT:-3000}:3000"
    healthcheck:
      test:
        ["CMD", "bun", "-e", "fetch('http://127.0.0.1:3000/').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"]
      interval: 10s
      timeout: 5s
      retries: 5
      start_period: 15s
    restart: unless-stopped

  web:
    image: ghcr.io/blankriser/kiroku-web:latest
    depends_on:
      server:
        condition: service_healthy
    environment:
      VITE_SERVER_URL: ${VITE_SERVER_URL:-http://localhost:3000}
    ports:
      - "${WEB_PORT:-3001}:80"
    restart: unless-stopped

volumes:
  postgres_data:
  minio_data:
```

Create a `.env` file beside `compose.yaml`:

```dotenv
POSTGRES_PASSWORD=replace-with-a-long-random-password
BETTER_AUTH_SECRET=replace-with-at-least-32-random-characters
API_PORT=3000
WEB_PORT=3001
# Must use the same host port as API_PORT.
BETTER_AUTH_URL=http://localhost:3000
# Browser-reachable server URL (must match API_PORT and host/domain).
VITE_SERVER_URL=http://localhost:3000
# Must use the same host port as WEB_PORT.
CORS_ORIGIN=http://localhost:3001

# MinIO / S3 media storage
MINIO_PORT=9000
MINIO_CONSOLE_PORT=9001
MINIO_ROOT_USER=minioadmin
MINIO_ROOT_PASSWORD=replace-with-a-strong-minio-password
S3_ENDPOINT=http://minio:9000
S3_REGION=us-east-1
S3_BUCKET=kiroku-media
S3_ACCESS_KEY_ID=minioadmin
# Must match MINIO_ROOT_PASSWORD when using the bundled MinIO service.
S3_SECRET_ACCESS_KEY=replace-with-a-strong-minio-password
# Browser-reachable MinIO console link shown in Settings -> About.
S3_CONSOLE_URL=http://localhost:9001/browser/kiroku-media
```

Generate strong values for the two secrets with `openssl rand -hex 32`, then start Kiroku:

```bash
docker compose up -d
```

Open the web app at [http://localhost:3001](http://localhost:3001). Set `API_PORT` and `WEB_PORT` in `.env` to choose different host ports, for example `API_PORT=3300` and `WEB_PORT=3301`. These map to container ports `3000` and `80`, which stay fixed. Set `BETTER_AUTH_URL` and `VITE_SERVER_URL` to the browser-reachable server URL (using `API_PORT`), and `CORS_ORIGIN` to the web URL (using `WEB_PORT`), then apply the changes with `docker compose up -d`.

For access from another device on your network or behind a domain (for example `http://192.168.1.50:3000` and `http://192.168.1.50:3001`), set `VITE_SERVER_URL`, `BETTER_AUTH_URL`, `CORS_ORIGIN`, and `S3_CONSOLE_URL` (for example `http://192.168.1.50:9001/browser/kiroku-media`) in `.env` to those reachable URLs and restart with `docker compose up -d`. Also make the GHCR packages **Public** if Docker hosts should be able to pull without authenticating.

### Build from a clone

If you prefer cloning manually:

```bash
git clone https://github.com/blankriser/kiroku.git
cd kiroku

cp apps/server/.env.example apps/server/.env
cp apps/web/.env.example apps/web/.env
cp apps/native/.env.example apps/native/.env
```

Edit `apps/server/.env` and set a strong random `BETTER_AUTH_SECRET` (at least 32 characters, e.g. `openssl rand -hex 32`). `apps/server/.env.example` already includes the default local MinIO settings (`S3_ENDPOINT`, `S3_BUCKET=kiroku-media`, `S3_ACCESS_KEY_ID=minioadmin`, `S3_SECRET_ACCESS_KEY=minioadmin`, `S3_CONSOLE_URL`); if you change `MINIO_ROOT_USER` or `MINIO_ROOT_PASSWORD`, update `S3_ACCESS_KEY_ID` and `S3_SECRET_ACCESS_KEY` to match, then build and launch:

```bash
bun run docker:up
```

Useful Docker commands from the root directory:
- `bun run docker:logs` — Tail logs across `postgres`, `minio`, `server`, and `web`
- `bun run docker:down` — Stop and remove containers

### Media Storage (MinIO / S3)

`docker-compose.yml` includes a **MinIO** service (`9000` for S3 API, `9001` for the web console) wired into `server` via `@aws-sdk/client-s3` (`forcePathStyle: true`).
- Uploaded images, voice memos, and files are stored in the `kiroku-media` bucket (auto-created on first upload) and proxied through `server` at `/api/uploads/:userId/:filename`, so media works reliably over non-HTTPS LAN/self-hosted origins without CORS or mixed-content issues.
- To link the **Visit S3 bucket** button in **Settings → About** to a reachable host/domain, set `S3_CONSOLE_URL` (for example `http://192.168.1.50:9001/browser/kiroku-media`).
- If `S3_ENDPOINT` is omitted in local development, the server falls back to `.kiroku-uploads/` on disk.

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

3. Start PostgreSQL (and MinIO for S3 media uploads), then push the Drizzle schema:

   ```bash
   bun run db:start
   docker compose up -d minio
   bun run db:push
   ```

   > If you omit `S3_ENDPOINT` in `apps/server/.env`, local dev falls back to storing uploads on disk in `.kiroku-uploads/`.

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
