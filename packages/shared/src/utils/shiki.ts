import {
  createHighlighterCore,
  type HighlighterCore,
  type LanguageRegistration,
  type ThemeRegistrationAny,
} from "shiki/core";
import { createJavaScriptRegexEngine } from "shiki/engine/javascript";

export type ShikiColorMode = "light" | "dark";

export interface HighlightedToken {
  bold?: boolean;
  color?: string;
  content: string;
  italic?: boolean;
  underline?: boolean;
}

export interface HighlightedCodeResult {
  fg?: string;
  lines: HighlightedToken[][];
}

function decodeFontStyle(fontStyle?: number): {
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
} {
  if (!fontStyle || fontStyle <= 0) {
    return {};
  }
  const italic = fontStyle % 2 === 1;
  const bold = Math.floor(fontStyle / 2) % 2 === 1;
  const underline = Math.floor(fontStyle / 4) % 2 === 1;
  return {
    bold: bold || undefined,
    italic: italic || undefined,
    underline: underline || undefined,
  };
}

type LanguageLoader = () => Promise<{
  default: LanguageRegistration | LanguageRegistration[];
}>;

const LANGUAGE_LOADERS: Record<string, LanguageLoader> = {
  bash: () => import("shiki/langs/bash.mjs"),
  c: () => import("shiki/langs/c.mjs"),
  cpp: () => import("shiki/langs/cpp.mjs"),
  csharp: () => import("shiki/langs/csharp.mjs"),
  css: () => import("shiki/langs/css.mjs"),
  diff: () => import("shiki/langs/diff.mjs"),
  docker: () => import("shiki/langs/docker.mjs"),
  go: () => import("shiki/langs/go.mjs"),
  graphql: () => import("shiki/langs/graphql.mjs"),
  html: () => import("shiki/langs/html.mjs"),
  java: () => import("shiki/langs/java.mjs"),
  javascript: () => import("shiki/langs/javascript.mjs"),
  json: () => import("shiki/langs/json.mjs"),
  jsonc: () => import("shiki/langs/jsonc.mjs"),
  jsx: () => import("shiki/langs/jsx.mjs"),
  kotlin: () => import("shiki/langs/kotlin.mjs"),
  markdown: () => import("shiki/langs/markdown.mjs"),
  php: () => import("shiki/langs/php.mjs"),
  python: () => import("shiki/langs/python.mjs"),
  ruby: () => import("shiki/langs/ruby.mjs"),
  rust: () => import("shiki/langs/rust.mjs"),
  scss: () => import("shiki/langs/scss.mjs"),
  sql: () => import("shiki/langs/sql.mjs"),
  svelte: () => import("shiki/langs/svelte.mjs"),
  swift: () => import("shiki/langs/swift.mjs"),
  toml: () => import("shiki/langs/toml.mjs"),
  tsx: () => import("shiki/langs/tsx.mjs"),
  typescript: () => import("shiki/langs/typescript.mjs"),
  vue: () => import("shiki/langs/vue.mjs"),
  xml: () => import("shiki/langs/xml.mjs"),
  yaml: () => import("shiki/langs/yaml.mjs"),
};

const LANGUAGE_ALIASES: Record<string, string> = {
  "c++": "cpp",
  cjs: "javascript",
  cs: "csharp",
  cts: "typescript",
  dockerfile: "docker",
  gql: "graphql",
  htm: "html",
  js: "javascript",
  kt: "kotlin",
  kts: "kotlin",
  md: "markdown",
  mdx: "markdown",
  mjs: "javascript",
  mts: "typescript",
  py: "python",
  rb: "ruby",
  rs: "rust",
  sh: "bash",
  shell: "bash",
  shellscript: "bash",
  ts: "typescript",
  yml: "yaml",
  zsh: "bash",
};

const MAX_CACHE_ENTRIES = 150;
const tokenCache = new Map<string, HighlightedCodeResult>();
const loadingLanguages = new Map<string, Promise<boolean>>();
let highlighterPromise: Promise<HighlighterCore> | null = null;

export function resolveShikiLanguage(
  rawLanguage?: string | null
): string | null {
  if (!rawLanguage) {
    return null;
  }
  const normalized = rawLanguage.trim().toLowerCase();
  if (!normalized || normalized === "text" || normalized === "plaintext") {
    return null;
  }
  const canonical = LANGUAGE_ALIASES[normalized] ?? normalized;
  return canonical in LANGUAGE_LOADERS ? canonical : null;
}

function getThemeName(mode: ShikiColorMode): string {
  return mode === "dark" ? "github-dark" : "github-light";
}

function getHighlighter(): Promise<HighlighterCore> {
  if (!highlighterPromise) {
    highlighterPromise = (async () => {
      const [lightTheme, darkTheme] = await Promise.all([
        import("shiki/themes/github-light.mjs"),
        import("shiki/themes/github-dark.mjs"),
      ]);
      return createHighlighterCore({
        engine: createJavaScriptRegexEngine({ forgiving: true }),
        langs: [],
        themes: [
          lightTheme.default as ThemeRegistrationAny,
          darkTheme.default as ThemeRegistrationAny,
        ],
      });
    })().catch((error) => {
      highlighterPromise = null;
      throw error;
    });
  }
  return highlighterPromise;
}

function ensureLanguageLoaded(
  highlighter: HighlighterCore,
  lang: string
): Promise<boolean> {
  if (highlighter.getLoadedLanguages().includes(lang)) {
    return Promise.resolve(true);
  }

  const existing = loadingLanguages.get(lang);
  if (existing) {
    return existing;
  }

  const loader = LANGUAGE_LOADERS[lang];
  if (!loader) {
    return Promise.resolve(false);
  }

  const promise = (async () => {
    try {
      const mod = await loader();
      const registration = mod.default;
      await highlighter.loadLanguage(
        Array.isArray(registration) ? registration : [registration]
      );
      return true;
    } catch {
      return false;
    } finally {
      loadingLanguages.delete(lang);
    }
  })();

  loadingLanguages.set(lang, promise);
  return promise;
}

export function getCachedHighlightedCode(
  code: string,
  language: string | undefined | null,
  mode: ShikiColorMode
): HighlightedCodeResult | null {
  const resolvedLang = resolveShikiLanguage(language);
  if (!resolvedLang) {
    return null;
  }
  const cacheKey = `${getThemeName(mode)}:${resolvedLang}:${code}`;
  return tokenCache.get(cacheKey) ?? null;
}

export async function highlightCodeToTokens(
  code: string,
  language: string | undefined | null,
  mode: ShikiColorMode
): Promise<HighlightedCodeResult | null> {
  const resolvedLang = resolveShikiLanguage(language);
  if (!resolvedLang) {
    return null;
  }

  const theme = getThemeName(mode);
  const cacheKey = `${theme}:${resolvedLang}:${code}`;
  const cached = tokenCache.get(cacheKey);
  if (cached) {
    // Refresh LRU order
    tokenCache.delete(cacheKey);
    tokenCache.set(cacheKey, cached);
    return cached;
  }

  try {
    const highlighter = await getHighlighter();
    const loaded = await ensureLanguageLoaded(highlighter, resolvedLang);
    if (!loaded) {
      return null;
    }

    const tokenized = highlighter.codeToTokens(code, {
      lang: resolvedLang,
      theme,
    });

    const result: HighlightedCodeResult = {
      fg: tokenized.fg,
      lines: tokenized.tokens.map((line) =>
        line.map((token) => ({
          content: token.content,
          color: token.color,
          ...decodeFontStyle(token.fontStyle),
        }))
      ),
    };

    if (tokenCache.size >= MAX_CACHE_ENTRIES) {
      const oldestKey = tokenCache.keys().next().value;
      if (oldestKey) {
        tokenCache.delete(oldestKey);
      }
    }
    tokenCache.set(cacheKey, result);
    return result;
  } catch {
    return null;
  }
}
