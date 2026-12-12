# `@kiroku/ui`

Shared **UI design system, shadcn/ui + Base UI components, and theme tokens** for Kiroku web interfaces.

## What It Provides

- **Global Styles & Themes ([`src/styles/globals.css`](./src/styles/globals.css))**: Tailwind CSS v4 setup with `@fontsource-variable/geist` & `@fontsource-variable/raleway` and full CSS variable palettes for **11 themes**: `paper`, `midnight`, `latte`, `mist`, `dusk`, `catppuccin`, `dracula`, `vesper`, `t3-chat`, `tokyo-night`, and `nord` (each with light & dark variants).
- **Theme Utilities ([`src/lib/theme.ts`](./src/lib/theme.ts))**: Theme metadata (`KIROKU_THEMES`), color mode helpers (`light` / `dark` / `system`), `applyTheme`, and `localStorage` persistence helpers.
- **UI Components ([`src/components/`](./src/components))**: Accessible primitives (Button, Dialog, Drawer, DropdownMenu, Input, InputOTP, Select, Sidebar, Skeleton, Sonner Toaster, Switch, Tabs, Tooltip, etc.) built on `@base-ui/react` and styled with Tailwind CSS + `cva`.
- **Hooks ([`src/hooks/`](./src/hooks))**: Shared UI hooks including mobile breakpoint detection (`use-mobile.ts`).

## Usage

- Styles imported via `@import "@kiroku/ui/globals.css";` in [`apps/web/src/index.css`](../../apps/web/src/index.css).
- Components imported via `@kiroku/ui/components/<name>` across `apps/web`.
- Add new primitives from the monorepo root with:
  ```bash
  npx shadcn@latest add <component> -c packages/ui
  ```
