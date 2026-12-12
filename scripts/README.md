# Kiroku Setup Scripts

Automated prerequisite verification and single-command Docker setup scripts for **Kiroku**.

## Files

| Script | Platform | Description |
| :--- | :--- | :--- |
| [`install.sh`](./install.sh) | macOS, Linux, Windows (WSL2 / Git Bash) | Verifies prerequisites (`git`, `docker`, `docker compose`, running daemon, disk space, ports), clones `https://github.com/blankriser/kiroku`, generates `.env` files with a random `BETTER_AUTH_SECRET`, and launches the Docker stack. |
| [`install.ps1`](./install.ps1) | Windows (PowerShell) | Windows-native equivalent of `install.sh` using PowerShell and .NET CSPRNG secret generation. |

## Quick Usage

### macOS / Linux / Windows WSL2 (`curl`)

```bash
curl -fsSL https://raw.githubusercontent.com/blankriser/kiroku/main/scripts/install.sh | bash
```

### macOS / Linux / Windows WSL2 (`wget`)

```bash
wget -qO- https://raw.githubusercontent.com/blankriser/kiroku/main/scripts/install.sh | bash
```

### Windows PowerShell

```powershell
irm https://raw.githubusercontent.com/blankriser/kiroku/main/scripts/install.ps1 | iex
```

## Passing Options

With `curl` or `wget`, pass flags after `bash -s --`:

```bash
curl -fsSL https://raw.githubusercontent.com/blankriser/kiroku/main/scripts/install.sh | bash -s -- --check-only
```

### Supported Flags (`install.sh`)

- `--dir <path>` — Target directory (defaults to `./kiroku`, or uses current directory if run inside the repo)
- `--branch <name>` — Git branch to clone (default: `main`)
- `--web-port <port>` — Host port mapped to the web container (default: `3001`)
- `--api-port <port>` — Host port mapped to the API server container (default: `3000`)
- `--pg-port <port>` — Host port mapped to PostgreSQL (default: `5432`)
- `--force-env` — Regenerate `.env` files even if they already exist
- `--check-only` — Only verify OS & system prerequisites without cloning or starting Docker
- `--no-start` — Clone and generate `.env` files without launching Docker containers
