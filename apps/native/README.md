# `apps/native` — Kiroku Mobile App (Expo / React Native)

The Expo / React Native app for iOS, iPadOS, and Android. It connects to a
Kiroku server selected by the user; the app does not provide hosted accounts or
operate a Kiroku server.

## What It Does

- Uses **Expo Router** (`app/`) with memo, task, and settings screens.
- Connects to a user-selected server using Better Auth and typed oRPC calls.
- Supports memo capture, rich link previews, tags, tasks, share intents,
  themes, and PIN-protected private memos.
- Provides account settings, including sign-out and account deletion on the
  connected server.
- Targets iPhone, iPad, and Android devices. `app.json` contains the shared
  production bundle/package identifiers.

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

## Downloadable mobile builds

The GitHub Actions tab has separate **Build Android APKs** and **Build iOS IPA**
workflows, plus **Build Android and iOS** for both platforms together. Start
one with **Run workflow**. Each run publishes downloadable artifacts for 30
days. Publishing a GitHub release also attaches the files to that release.

Android produces APKs for `arm64-v8a`, `armeabi-v7a`, and `x86_64`. Install the
APK matching the device's CPU architecture and allow installs from the browser
or file manager when Android asks.

The iOS workflow produces an unsigned IPA because signing it for direct device
installation requires Apple's signing credentials and registered devices. Use
Sideloadly on a computer to sign and install the IPA with your Apple ID. With a
free Apple ID, the installed app's signing generally expires after seven days,
so repeat the Sideloadly install to refresh it. This workflow does not include
Apple credentials or automatically install the app.
