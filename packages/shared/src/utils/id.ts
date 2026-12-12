/**
 * Generates a UUID v4 string, falling back to `crypto.getRandomValues` when
 * `crypto.randomUUID` is unavailable (for example, in non-HTTPS mobile/LAN contexts).
 */
export function generateUuid(): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return crypto.randomUUID();
  }

  const bytes = new Uint8Array(16);
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.getRandomValues === "function"
  ) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }

  const hex = Array.from(bytes, (raw, index) => {
    let value = raw;
    if (index === 6) {
      value = (raw % 16) + 64;
    } else if (index === 8) {
      value = (raw % 64) + 128;
    }
    return value.toString(16).padStart(2, "0");
  }).join("");

  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}
