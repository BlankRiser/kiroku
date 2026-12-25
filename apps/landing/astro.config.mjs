import { defineConfig } from "astro/config";

export default defineConfig({
  site: "https://github.com/blankriser/kiroku",
  output: "static",
  i18n: {
    defaultLocale: "en",
    locales: ["en"],
    routing: {
      prefixDefaultLocale: false,
    },
  },
});
