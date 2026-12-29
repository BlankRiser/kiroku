<div align="center">
  <a href="https://github.com/blankriser/kiroku">
    <img src="./apps/web/public/favicon.svg" alt="Kiroku feather mark" width="72" height="72" />
  </a>
  <h1>Kiroku</h1>
  <p><strong>A calm, self-hosted workspace for the things worth remembering.</strong></p>
  <p>Capture a thought, save a link, or keep a task moving. Your workspace runs on your own server.</p>
  <p>
    <a href="#features">Features</a> ·
    <a href="#supported-platforms">Supported platforms</a> ·
    <a href="#quick-start">Quick start</a> ·
    <a href="#self-hosting">Self-hosting</a> ·
    <a href="#development">Development</a>
  </p>
</div>

---

Kiroku is a personal workspace built around a chronological memo stream. Save a note or link without first choosing a folder, then find it later with search, tags, and filters. Kiroku includes task lists, privacy controls, and rich previews, and can be run on infrastructure you control.

> [!NOTE]
> Kiroku is under active development, and some areas are still in progress; the current feature status is listed below. It was built with the assistance of AI tools and is actively maintained, with bugs and issues reviewed and fixed regularly. If you run into a problem, [open an issue](https://github.com/blankriser/kiroku/issues).

## Features

### Capture and organize

- Write Markdown memos with links, lists, checklists, and code.
- Browse a date-grouped stream, pin important memos, and search or filter by tag, date, content, and status.
- Create color-coded tags and choose a default tag for new memos.
- Reply to a memo in a thread, attach media, and move deleted memos to trash.
- Save a link in a memo and choose whether its preview appears inline or below the text.

### Rich link previews

Kiroku builds readable cards from common web links, including when a site does not provide a full preview. Supported preview types include:

- Products and events, with available price, rating, date, and venue details.
- Google Maps links, including short links, with interactive OpenStreetMap, VersaTiles, or Liberty map styles.
- YouTube, Vimeo, Twitch, X/Twitter, Pinterest, and direct image or video links.
- Music links, including Spotify, Apple Music, and Deezer; game links from Steam and Epic Games; and IMDb and Hardcover book links.
- Optional Hardcover and TMDB API keys for additional book and IMDb movie or TV details.

Preview metadata depends on what the linked site or provider makes available.

### Tasks

- Create and organize tasks in named, color-coded lists.
- Use built-in views for today, upcoming, and completed tasks.
- Add due dates, scheduled dates, priorities, checklists, tags, and notes to tasks.
- Complete, cancel, edit, and clear completed tasks.

### Privacy and control

- Protect private memos behind a personal 6-digit PIN; locked memos stay hidden until unlocked.
- Set new memos to private by default.
- Export memos and tags to CSV or import a CSV backup.
- Choose from 16 themes with light, dark, or system color modes.
- Use the keyboard-first web workflow: `N` to write, `/` to search, `J`/`K` to move through the stream, and `?` to see shortcuts.

### Current status

| Area | Status |
| :--- | :--- |
| Memo stream, tags, private memos, and themes | Available on web and mobile |
| Rich link previews | Available on web and mobile; some embeds vary by provider |
| CSV export and backup import | Available on web |
| Task lists and task management | Available on web and mobile |
| Notes | In progress; the current route is a coming-soon page |
| Calendar | In progress; the current route is a coming-soon page |
| Automation rules | Planned; settings currently describe the roadmap |

## Supported platforms

| Client or deployment | Support |
| :--- | :--- |
| Web | Browser client served on port `3001` |
| Mobile | Expo app targeting iOS and Android; connects to your Kiroku server |
| Self-hosting | Docker Compose on macOS, Linux, or Windows with Docker Desktop / WSL2 |
| Local development | Bun `1.4.2+` and Docker for PostgreSQL; MinIO is used for local media storage |

### Raycast

The Raycast extension source is in [`extensions/raycast`](./extensions/raycast). It stores the server URL and API token in Raycast preferences, so users do not need to edit a script. A Raycast Store listing is still needed before users can install it directly from the Store; until then, the existing script setup is documented in [`scripts/automations`](./scripts/automations/README.md).

The mobile app is a companion client, not a hosted Kiroku service. You provide the server URL when connecting it.

## Quick start

The setup scripts check prerequisites, create environment files, and start the Docker Compose stack. Docker must be installed and running.

**macOS / Linux / WSL2**

```bash
curl -fsSL https://raw.githubusercontent.com/blankriser/kiroku/main/scripts/install.sh | bash
```

**Windows PowerShell**

```powershell
irm https://raw.githubusercontent.com/blankriser/kiroku/main/scripts/install.ps1 | iex
```

After setup, open the web app at [http://localhost:3001](http://localhost:3001). The API is at [http://localhost:3000](http://localhost:3000), with interactive API docs at [http://localhost:3000/api-reference](http://localhost:3000/api-reference).

To check prerequisites without installing, pass `--check-only` to the shell installer:

```bash
curl -fsSL https://raw.githubusercontent.com/blankriser/kiroku/main/scripts/install.sh | bash -s -- --check-only
```

See the [setup script guide](./scripts/README.md) for Windows options and installer flags.

## Self-hosting

The repository includes a Docker Compose stack for PostgreSQL, MinIO, the API server, and the web client. Start it from a clone with:

```bash
git clone https://github.com/blankriser/kiroku.git
cd kiroku
cp apps/server/.env.example apps/server/.env
cp apps/web/.env.example apps/web/.env
cp apps/native/.env.example apps/native/.env
```

Set a secure `BETTER_AUTH_SECRET` in `apps/server/.env` (for example, generate one with `openssl rand -hex 32`), then build and start the stack:

```bash
docker compose up -d --build
```

The Compose defaults expose the web app on `3001`, API on `3000`, PostgreSQL on `5432`, and MinIO on `9000` with its console on `9001`. Set the corresponding variables in the root or app `.env` files to change ports or configure externally reachable URLs. Use strong passwords and secrets before exposing a deployment beyond your machine.

Published releases also provide `ghcr.io/blankriser/kiroku-server` and `ghcr.io/blankriser/kiroku-web` images, tagged `latest` and by semantic version. The bundled Compose file builds from source; use the published images in a custom Compose file when you want to deploy without building locally.

Kiroku stores uploaded media in the configured S3-compatible bucket (MinIO in the bundled stack). For development without MinIO, the server can store uploads in `.kiroku-uploads/` when `S3_ENDPOINT` is unset. See [`apps/server/.env.example`](./apps/server/.env.example) for server settings and [`docker-compose.yml`](./docker-compose.yml) for the full service configuration.

Useful commands from the repository root:

```bash
bun run docker:logs  # Follow service logs
bun run docker:down  # Stop the stack
```

## Development

### Requirements

- [Bun](https://bun.sh/) `1.4.2` or newer
- [Docker](https://docs.docker.com/get-docker/) for PostgreSQL and MinIO

### Run the apps

```bash
bun install
cp apps/server/.env.example apps/server/.env
cp apps/web/.env.example apps/web/.env
cp apps/native/.env.example apps/native/.env
```

Set a random `BETTER_AUTH_SECRET` in `apps/server/.env`, then start the database, apply the schema, and launch the apps:

```bash
bun run db:start
docker compose up -d minio
bun run db:push
bun run dev
```

The web app runs on `http://localhost:3001` and the server on `http://localhost:3000`. Start one app with `bun run dev:web`, `bun run dev:server`, or `bun run dev:native`. The Expo app also has `ios`, `android`, and `web` scripts in `apps/native`.

### Repository layout

| Path | Responsibility |
| :--- | :--- |
| [`apps/web`](./apps/web/README.md) | Browser client: memo stream, tasks, settings, and rich previews |
| [`apps/native`](./apps/native/README.md) | Expo mobile companion for iOS and Android |
| [`apps/server`](./apps/server/README.md) | Bun API, authentication, OpenAPI docs, and media handling |
| `packages/api` | Typed oRPC procedures shared by clients and server |
| `packages/auth`, `packages/db`, `packages/shared` | Authentication, PostgreSQL schema and queries, and shared schemas/utilities |
| `packages/query-collections`, `packages/ui`, `packages/config` | Client data collections, shared UI, and TypeScript configuration |
| [`scripts`](./scripts/README.md) | macOS, Linux, WSL2, and PowerShell setup scripts |

### Project commands

```bash
bun run check        # Lint and formatting checks
bun run fix          # Apply lint and formatting fixes
bun run check-types  # Typecheck and build package dependencies
bun run build        # Build packages and apps
```

## Contributing

Bug reports and contributions are welcome. Please open an [issue](https://github.com/blankriser/kiroku/issues) to report a problem or discuss a change before starting larger work.
