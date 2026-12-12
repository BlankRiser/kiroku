import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import tailwindcss from "@tailwindcss/vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import { varlockVitePlugin } from "@varlock/vite-integration";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

function resolveAppVersion(): string {
  const envVersion = process.env.VITE_APP_VERSION?.trim();
  if (envVersion) {
    return envVersion.startsWith("v") ? envVersion : `v${envVersion}`;
  }
  try {
    const raw = readFileSync(
      resolve(import.meta.dirname, "../../package.json"),
      "utf8"
    );
    const parsed = JSON.parse(raw) as { version?: string };
    const pkgVersion = parsed.version?.trim();
    if (pkgVersion) {
      return pkgVersion.startsWith("v") ? pkgVersion : `v${pkgVersion}`;
    }
  } catch {
    // Fallback below if package.json cannot be read
  }
  return "v0.0.0";
}

export default defineConfig({
  define: {
    "import.meta.env.VITE_APP_VERSION": JSON.stringify(resolveAppVersion()),
  },
  server: {
    port: 3001,
  },
  resolve: {
    tsconfigPaths: true,
  },
  plugins: [
    varlockVitePlugin({ ssrInjectMode: "auto-load" }),
    tailwindcss(),
    tanstackRouter({
      target: "react",
      autoCodeSplitting: true,
    }),
    react(),
  ],
});
