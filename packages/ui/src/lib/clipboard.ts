/**
 * Copies text to the system clipboard, falling back to a temporary `<textarea>`
 * and `document.execCommand("copy")` when `navigator.clipboard` is unavailable
 * (e.g. on non-HTTPS self-hosted or LAN origins).
 */
export async function copyTextToClipboard(text: string): Promise<void> {
  if (
    typeof navigator !== "undefined" &&
    typeof navigator.clipboard?.writeText === "function"
  ) {
    try {
      await navigator.clipboard.writeText(text);
      return;
    } catch {
      // Fall back to execCommand below when Clipboard API is blocked or unsupported.
    }
  }

  if (typeof document === "undefined") {
    throw new Error("Clipboard is unavailable outside a browser context");
  }

  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute("readonly", "");
  textarea.style.position = "fixed";
  textarea.style.top = "-9999px";
  textarea.style.left = "-9999px";
  textarea.style.opacity = "0";

  const activeElement =
    document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;

  document.body.appendChild(textarea);
  try {
    textarea.focus();
    textarea.select();
    textarea.setSelectionRange(0, text.length);

    const copied = document.execCommand("copy");
    if (!copied) {
      throw new Error("Failed to copy text to clipboard");
    }
  } finally {
    document.body.removeChild(textarea);
    activeElement?.focus();
  }
}
