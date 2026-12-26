import { defineConfig } from "astro/config";

export default defineConfig({
  site: "https://kiroku.ram.codes",
  output: "static",
  i18n: {
    defaultLocale: "en",
    locales: ["en"],
    routing: {
      prefixDefaultLocale: false,
    },
  },
});
