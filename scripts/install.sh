#!/usr/bin/env bash
set -euo pipefail

# Kiroku one-line prerequisite checker & Docker installer
# Usage:
#   curl -fsSL https://raw.githubusercontent.com/blankriser/kiroku/main/scripts/install.sh | bash
#   wget -qO- https://raw.githubusercontent.com/blankriser/kiroku/main/scripts/install.sh | bash

REPO_URL="${KIROKU_REPO_URL:-https://github.com/blankriser/kiroku.git}"
BRANCH="${KIROKU_BRANCH:-main}"
INSTALL_DIR="${KIROKU_DIR:-kiroku}"
WEB_PORT="${WEB_PORT:-3001}"
API_PORT="${API_PORT:-3000}"
POSTGRES_PORT="${POSTGRES_PORT:-5432}"
POSTGRES_PASSWORD="${POSTGRES_PASSWORD:-password}"
START_STACK=1
CHECK_ONLY=0
FORCE_ENV=0

if [ -t 1 ]; then
  RED='\033[0;31m'
  GREEN='\033[0;32m'
  YELLOW='\033[1;33m'
  BLUE='\033[0;34m'
  BOLD='\033[1m'
  NC='\033[0m'
else
  RED=''
  GREEN=''
  YELLOW=''
  BLUE=''
  BOLD=''
  NC=''
fi

info() { printf "${BLUE}[info]${NC} %s\n" "$1"; }
ok() { printf "${GREEN}[ok]${NC}   %s\n" "$1"; }
warn() { printf "${YELLOW}[warn]${NC} %s\n" "$1"; }
fail() { printf "${RED}[err]${NC}  %s\n" "$1" >&2; exit 1; }

usage() {
  cat <<'EOF'
Kiroku Docker Setup Script

Options:
  --dir <path>         Directory to clone/use (default: ./kiroku, or current dir if inside repo)
  --branch <name>      Git branch to clone (default: main)
  --web-port <port>    Host port for web UI (default: 3001)
  --api-port <port>    Host port for API server (default: 3000)
  --pg-port <port>     Host port for PostgreSQL (default: 5432)
  --force-env          Overwrite existing .env files
  --check-only         Only run prerequisite checks and exit
  --no-start           Clone and configure .env files without starting Docker containers
  -h, --help           Show this help message
EOF
}

while [ "$#" -gt 0 ]; do
  case "$1" in
    --dir)
      [ "$#" -ge 2 ] || fail "Missing value for --dir"
      INSTALL_DIR="$2"
      shift 2
      ;;
    --branch)
      [ "$#" -ge 2 ] || fail "Missing value for --branch"
      BRANCH="$2"
      shift 2
      ;;
    --web-port)
      [ "$#" -ge 2 ] || fail "Missing value for --web-port"
      WEB_PORT="$2"
      shift 2
      ;;
    --api-port)
      [ "$#" -ge 2 ] || fail "Missing value for --api-port"
      API_PORT="$2"
      shift 2
      ;;
    --pg-port)
      [ "$#" -ge 2 ] || fail "Missing value for --pg-port"
      POSTGRES_PORT="$2"
      shift 2
      ;;
    --force-env)
      FORCE_ENV=1
      shift
      ;;
    --check-only)
      CHECK_ONLY=1
      shift
      ;;
    --no-start)
      START_STACK=0
      shift
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      fail "Unknown option: $1 (run with --help)"
      ;;
  esac
done

detect_os() {
  local uname_s
  uname_s="$(uname -s 2>/dev/null || echo unknown)"
  case "$uname_s" in
    Darwin*)
      OS_FAMILY="macos"
      OS_LABEL="macOS ($(uname -m))"
      ;;
    Linux*)
      if grep -qiE "microsoft|wsl" /proc/version 2>/dev/null; then
        OS_FAMILY="wsl"
        OS_LABEL="Windows WSL2 (Linux)"
      else
        OS_FAMILY="linux"
        if [ -f /etc/os-release ]; then
          # shellcheck disable=SC1091
          . /etc/os-release
          OS_LABEL="Linux (${NAME:-Unknown})"
        else
          OS_LABEL="Linux"
        fi
      fi
      ;;
    MINGW*|MSYS*|CYGWIN*)
      OS_FAMILY="windows_bash"
      OS_LABEL="Windows ($uname_s)"
      ;;
    *)
      OS_FAMILY="unknown"
      OS_LABEL="$uname_s"
      ;;
  esac
}

print_install_hints() {
  echo ""
  printf "${BOLD}How to install missing prerequisites for %s:${NC}\n" "$OS_LABEL"
  case "$OS_FAMILY" in
    macos)
      echo "  • Git:    xcode-select --install  (or: brew install git)"
      echo "  • Docker: brew install --cask docker  (then open Docker.app)"
      ;;
    linux)
      echo "  • Debian/Ubuntu: sudo apt-get update && sudo apt-get install -y git curl docker.io docker-compose-v2"
      echo "                   sudo systemctl enable --now docker && sudo usermod -aG docker \$USER"
      echo "  • Fedora/RHEL:   sudo dnf install -y git curl docker docker-compose-plugin && sudo systemctl enable --now docker"
      echo "  • Arch Linux:    sudo pacman -S --needed git curl docker docker-compose && sudo systemctl enable --now docker"
      ;;
    wsl|windows_bash)
      echo "  • Docker Desktop for Windows (enable WSL 2 backend): https://docs.docker.com/desktop/install/windows-install/"
      echo "  • Git (in WSL Ubuntu/Debian): sudo apt-get update && sudo apt-get install -y git curl"
      echo "  • Or run PowerShell installer natively: irm https://raw.githubusercontent.com/blankriser/kiroku/main/scripts/install.ps1 | iex"
      ;;
    *)
      echo "  • Install Git (https://git-scm.com/) and Docker with Compose v2 (https://docs.docker.com/get-docker/)."
      ;;
  esac
  echo ""
}

is_port_in_use() {
  local port="$1"
  if command -v lsof >/dev/null 2>&1; then
    lsof -iTCP:"$port" -sTCP:LISTEN -n -P >/dev/null 2>&1
    return $?
  elif command -v ss >/dev/null 2>&1; then
    ss -tuln 2>/dev/null | grep -qE "[:.]${port}[[:space:]]"
    return $?
  elif command -v nc >/dev/null 2>&1; then
    nc -z 127.0.0.1 "$port" >/dev/null 2>&1
    return $?
  fi
  return 1
}

check_prerequisites() {
  local missing=0
  detect_os
  info "Detected environment: $OS_LABEL"

  if command -v git >/dev/null 2>&1; then
    ok "git found ($(git --version))"
  else
    warn "git is not installed"
    missing=1
  fi

  if command -v docker >/dev/null 2>&1; then
    ok "docker found ($(docker --version))"
  else
    warn "docker is not installed"
    missing=1
  fi

  COMPOSE_CMD=""
  if command -v docker >/dev/null 2>&1 && docker compose version >/dev/null 2>&1; then
    COMPOSE_CMD="docker compose"
    ok "docker compose found ($(docker compose version --short 2>/dev/null || echo v2))"
  elif command -v docker-compose >/dev/null 2>&1; then
    COMPOSE_CMD="docker-compose"
    ok "docker-compose found ($(docker-compose --version))"
  else
    warn "docker compose plugin (or docker-compose) is not available"
    missing=1
  fi

  if [ "$missing" -ne 0 ]; then
    print_install_hints
    fail "Missing required dependencies. Install them and re-run this script."
  fi

  if docker info >/dev/null 2>&1; then
    ok "Docker daemon is running"
  else
    echo ""
    case "$OS_FAMILY" in
      macos|wsl|windows_bash)
        warn "Docker daemon is not running. Start Docker Desktop and wait until it says 'Engine running'."
        ;;
      linux)
        warn "Docker daemon is not accessible. Run: sudo systemctl start docker (and ensure your user is in the 'docker' group)."
        ;;
    esac
    fail "Docker daemon is not reachable."
  fi

  local avail_kb
  avail_kb="$(df -Pk . | awk 'NR==2 {print $4}' 2>/dev/null || echo 0)"
  if [ "${avail_kb:-0}" -gt 0 ] && [ "$avail_kb" -lt 2097152 ]; then
    warn "Less than 2 GB free disk space available in $(pwd); Docker builds may run out of space."
  else
    ok "Sufficient disk space available"
  fi

  for port in "$API_PORT" "$WEB_PORT" "$POSTGRES_PORT"; do
    if is_port_in_use "$port"; then
      warn "Port $port is already in use on localhost (may conflict unless already running Kiroku or overridden via --api-port / --web-port / --pg-port)."
    else
      ok "Port $port is available"
    fi
  done
}

generate_secret() {
  if command -v openssl >/dev/null 2>&1; then
    openssl rand -hex 32
  elif command -v python3 >/dev/null 2>&1; then
    python3 -c 'import secrets; print(secrets.token_hex(32))'
  else
    LC_ALL=C tr -dc 'a-f0-9' </dev/urandom | head -c 64
    echo ""
  fi
}

setup_repository() {
  if [ -f "./docker-compose.yml" ] && [ -d "./apps/web" ] && [ -d "./apps/server" ]; then
    PROJECT_DIR="$(pwd)"
    ok "Using existing Kiroku repository at $PROJECT_DIR"
    return
  fi

  if [ -d "$INSTALL_DIR/.git" ] && [ -f "$INSTALL_DIR/docker-compose.yml" ]; then
    PROJECT_DIR="$(cd "$INSTALL_DIR" && pwd)"
    info "Repository already exists at $PROJECT_DIR; updating..."
    git -C "$PROJECT_DIR" pull --ff-only || warn "Could not fast-forward $PROJECT_DIR; keeping local checkout."
    return
  fi

  if [ -e "$INSTALL_DIR" ]; then
    fail "Target path '$INSTALL_DIR' already exists and is not a Kiroku repository. Pass --dir <other-path>."
  fi

  info "Cloning Kiroku ($BRANCH) into ./$INSTALL_DIR..."
  git clone --branch "$BRANCH" --depth 1 "$REPO_URL" "$INSTALL_DIR"
  PROJECT_DIR="$(cd "$INSTALL_DIR" && pwd)"
  ok "Cloned into $PROJECT_DIR"
}

write_env_files() {
  local secret
  secret="$(generate_secret)"

  local server_env="$PROJECT_DIR/apps/server/.env"
  local web_env="$PROJECT_DIR/apps/web/.env"
  local native_env="$PROJECT_DIR/apps/native/.env"

  if [ ! -f "$server_env" ] || [ "$FORCE_ENV" -eq 1 ]; then
    cat >"$server_env" <<EOF
NODE_ENV=development
BETTER_AUTH_SECRET=${secret}
BETTER_AUTH_URL=http://localhost:${API_PORT}
CORS_ORIGIN=http://localhost:${WEB_PORT}
DATABASE_URL=postgresql://postgres:${POSTGRES_PASSWORD}@localhost:${POSTGRES_PORT}/kiroku
EOF
    ok "Created apps/server/.env"
  else
    ok "Keeping existing apps/server/.env"
  fi

  if [ ! -f "$web_env" ] || [ "$FORCE_ENV" -eq 1 ]; then
    cat >"$web_env" <<EOF
NODE_ENV=development
VITE_SERVER_URL=http://localhost:${API_PORT}
EOF
    ok "Created apps/web/.env"
  else
    ok "Keeping existing apps/web/.env"
  fi

  if [ ! -f "$native_env" ] || [ "$FORCE_ENV" -eq 1 ]; then
    cat >"$native_env" <<EOF
NODE_ENV=development
EXPO_PUBLIC_SERVER_URL=http://localhost:${API_PORT}
EOF
    ok "Created apps/native/.env"
  else
    ok "Keeping existing apps/native/.env"
  fi
}

start_docker_stack() {
  info "Building and starting Kiroku services (postgres, server, web)..."
  (
    cd "$PROJECT_DIR"
    API_PORT="$API_PORT" \
    WEB_PORT="$WEB_PORT" \
    POSTGRES_PORT="$POSTGRES_PORT" \
    POSTGRES_PASSWORD="$POSTGRES_PASSWORD" \
    VITE_SERVER_URL="http://localhost:${API_PORT}" \
    DOCKER_BUILDKIT=1 \
    COMPOSE_DOCKER_CLI_BUILD=1 \
    $COMPOSE_CMD up -d --build
  )

  if command -v curl >/dev/null 2>&1; then
    info "Waiting for API and Web services to become ready..."
    local attempts=0
    local max_attempts=45
    while [ "$attempts" -lt "$max_attempts" ]; do
      if curl -fsS "http://127.0.0.1:${API_PORT}/" >/dev/null 2>&1 &&
         curl -fsS "http://127.0.0.1:${WEB_PORT}/" >/dev/null 2>&1; then
        ok "Kiroku is live!"
        return
      fi
      attempts=$((attempts + 1))
      sleep 2
    done
    warn "Containers started, though health checks are still warming up. Run '$COMPOSE_CMD logs -f' inside $PROJECT_DIR to inspect."
  else
    ok "Docker containers started."
  fi
}

main() {
  printf "\n${BOLD}Kiroku Setup & Docker Launcher${NC}\n\n"
  check_prerequisites

  if [ "$CHECK_ONLY" -eq 1 ]; then
    echo ""
    ok "All prerequisite checks completed."
    exit 0
  fi

  setup_repository
  write_env_files

  if [ "$START_STACK" -eq 0 ]; then
    echo ""
    ok "Setup complete (--no-start). Start Docker anytime with:"
    echo "  cd $PROJECT_DIR && docker compose up -d --build"
    exit 0
  fi

  start_docker_stack

  echo ""
  printf "${BOLD}Kiroku is running:${NC}\n"
  echo "  • Web App:   http://localhost:${WEB_PORT}"
  echo "  • API:       http://localhost:${API_PORT}"
  echo "  • API Docs:  http://localhost:${API_PORT}/api-reference"
  echo ""
  echo "Useful commands (from $PROJECT_DIR):"
  echo "  • View logs:   $COMPOSE_CMD logs -f"
  echo "  • Stop stack:  $COMPOSE_CMD down"
  echo ""
}

main "$@"
