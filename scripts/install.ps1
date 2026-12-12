<#
.SYNOPSIS
  Prerequisite checker and one-line Docker setup script for Kiroku on Windows.
.EXAMPLE
  irm https://raw.githubusercontent.com/blankriser/kiroku/main/scripts/install.ps1 | iex
#>

[CmdletBinding()]
param(
  [string]$RepoUrl = $(if ($env:KIROKU_REPO_URL) { $env:KIROKU_REPO_URL } else { "https://github.com/blankriser/kiroku.git" }),
  [string]$Branch = $(if ($env:KIROKU_BRANCH) { $env:KIROKU_BRANCH } else { "main" }),
  [string]$InstallDir = $(if ($env:KIROKU_DIR) { $env:KIROKU_DIR } else { "kiroku" }),
  [int]$WebPort = $(if ($env:WEB_PORT) { [int]$env:WEB_PORT } else { 3001 }),
  [int]$ApiPort = $(if ($env:API_PORT) { [int]$env:API_PORT } else { 3000 }),
  [int]$PostgresPort = $(if ($env:POSTGRES_PORT) { [int]$env:POSTGRES_PORT } else { 5432 }),
  [string]$PostgresPassword = $(if ($env:POSTGRES_PASSWORD) { $env:POSTGRES_PASSWORD } else { "password" }),
  [switch]$ForceEnv,
  [switch]$CheckOnly,
  [switch]$NoStart
)

$ErrorActionPreference = "Stop"

function Write-Info([string]$Message) { Write-Host "[info] $Message" -ForegroundColor Cyan }
function Write-Ok([string]$Message)   { Write-Host "[ok]   $Message" -ForegroundColor Green }
function Write-Warn([string]$Message) { Write-Host "[warn] $Message" -ForegroundColor Yellow }
function Write-Fail([string]$Message) { Write-Host "[err]  $Message" -ForegroundColor Red; exit 1 }

function Test-PortInUse([int]$Port) {
  try {
    $connections = [System.Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties().GetActiveTcpListeners()
    return ($connections | Where-Object { $_.Port -eq $Port }).Count -gt 0
  } catch {
    return $false
  }
}

function New-HexSecret {
  $bytes = New-Object byte[] 32
  [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
  return -join ($bytes | ForEach-Object { $_.ToString("x2") })
}

Write-Host "`nKiroku Windows Setup & Docker Launcher`n" -ForegroundColor White

$missing = $false

if (Get-Command git -ErrorAction SilentlyContinue) {
  Write-Ok "git found ($(git --version))"
} else {
  Write-Warn "git is not installed"
  $missing = $true
}

if (Get-Command docker -ErrorAction SilentlyContinue) {
  Write-Ok "docker found ($(docker --version))"
} else {
  Write-Warn "docker is not installed"
  $missing = $true
}

$composeOk = $false
if (Get-Command docker -ErrorAction SilentlyContinue) {
  docker compose version *> $null
  if ($LASTEXITCODE -eq 0) {
    $composeOk = $true
    Write-Ok "docker compose v2 found"
  }
}
if (-not $composeOk) {
  Write-Warn "docker compose v2 is not available"
  $missing = $true
}

if ($missing) {
  Write-Host "`nInstall missing prerequisites on Windows:" -ForegroundColor White
  Write-Host "  winget install Git.Git"
  Write-Host "  winget install Docker.DockerDesktop`n"
  Write-Fail "Missing required dependencies."
}

docker info *> $null
if ($LASTEXITCODE -ne 0) {
  Write-Fail "Docker daemon is not running. Start Docker Desktop and wait for the engine to become ready."
}
Write-Ok "Docker daemon is running"

foreach ($port in @($ApiPort, $WebPort, $PostgresPort)) {
  if (Test-PortInUse -Port $port) {
    Write-Warn "Port $port is currently in use on localhost."
  } else {
    Write-Ok "Port $port is available"
  }
}

if ($CheckOnly) {
  Write-Ok "All prerequisite checks completed."
  exit 0
}

if ((Test-Path ".\docker-compose.yml") -and (Test-Path ".\apps\web") -and (Test-Path ".\apps\server")) {
  $projectDir = (Get-Location).Path
  Write-Ok "Using existing Kiroku repository at $projectDir"
} elseif (Test-Path (Join-Path $InstallDir ".git")) {
  $projectDir = (Resolve-Path $InstallDir).Path
  Write-Info "Updating existing checkout at $projectDir..."
  git -C $projectDir pull --ff-only
} elseif (Test-Path $InstallDir) {
  Write-Fail "Target path '$InstallDir' exists and is not a Kiroku repository."
} else {
  Write-Info "Cloning Kiroku ($Branch) into $InstallDir..."
  git clone --branch $Branch --depth 1 $RepoUrl $InstallDir
  $projectDir = (Resolve-Path $InstallDir).Path
  Write-Ok "Cloned into $projectDir"
}

$secret = New-HexSecret
$serverEnvPath = Join-Path $projectDir "apps\server\.env"
$webEnvPath = Join-Path $projectDir "apps\web\.env"
$nativeEnvPath = Join-Path $projectDir "apps\native\.env"

if ((-not (Test-Path $serverEnvPath)) -or $ForceEnv) {
  @"
NODE_ENV=development
BETTER_AUTH_SECRET=$secret
BETTER_AUTH_URL=http://localhost:$ApiPort
CORS_ORIGIN=http://localhost:$WebPort
DATABASE_URL=postgresql://postgres:${PostgresPassword}@localhost:$PostgresPort/kiroku
"@ | Set-Content -Path $serverEnvPath -Encoding UTF8
  Write-Ok "Created apps/server/.env"
} else {
  Write-Ok "Keeping existing apps/server/.env"
}

if ((-not (Test-Path $webEnvPath)) -or $ForceEnv) {
  @"
NODE_ENV=development
VITE_SERVER_URL=http://localhost:$ApiPort
"@ | Set-Content -Path $webEnvPath -Encoding UTF8
  Write-Ok "Created apps/web/.env"
} else {
  Write-Ok "Keeping existing apps/web/.env"
}

if ((-not (Test-Path $nativeEnvPath)) -or $ForceEnv) {
  @"
NODE_ENV=development
EXPO_PUBLIC_SERVER_URL=http://localhost:$ApiPort
"@ | Set-Content -Path $nativeEnvPath -Encoding UTF8
  Write-Ok "Created apps/native/.env"
} else {
  Write-Ok "Keeping existing apps/native/.env"
}

if ($NoStart) {
  Write-Ok "Setup complete (-NoStart). Start with: cd $projectDir; docker compose up -d --build"
  exit 0
}

Write-Info "Building and starting Kiroku containers..."
Push-Location $projectDir
try {
  $env:API_PORT = "$ApiPort"
  $env:WEB_PORT = "$WebPort"
  $env:POSTGRES_PORT = "$PostgresPort"
  $env:POSTGRES_PASSWORD = "$PostgresPassword"
  $env:VITE_SERVER_URL = "http://localhost:$ApiPort"
  $env:DOCKER_BUILDKIT = "1"
  $env:COMPOSE_DOCKER_CLI_BUILD = "1"
  docker compose up -d --build
  if ($LASTEXITCODE -ne 0) {
    Write-Fail "Docker Compose failed."
  }
} finally {
  Pop-Location
}

Write-Host "`nKiroku is starting:" -ForegroundColor White
Write-Host "  • Web App:  http://localhost:$WebPort"
Write-Host "  • API:      http://localhost:$ApiPort"
Write-Host "  • API Docs: http://localhost:$ApiPort/api-reference`n"
