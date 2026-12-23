import {
  renderMermaidASCII,
  renderMermaidSVG,
  THEMES,
} from "beautiful-mermaid";

export type MermaidColorMode = "light" | "dark";

export function renderMermaidWebSvg(
  code: string,
  mode: MermaidColorMode
): string | null {
  const trimmed = code.trim();
  if (!trimmed) {
    return null;
  }
  try {
    const theme =
      mode === "dark" ? THEMES["github-dark"] : THEMES["github-light"];
    return renderMermaidSVG(trimmed, {
      ...theme,
      transparent: true,
    });
  } catch {
    return null;
  }
}

export function renderMermaidNativeAscii(code: string): string | null {
  const trimmed = code.trim();
  if (!trimmed) {
    return null;
  }
  try {
    return renderMermaidASCII(trimmed, {
      colorMode: "none",
      useAscii: false,
    });
  } catch {
    return null;
  }
}
