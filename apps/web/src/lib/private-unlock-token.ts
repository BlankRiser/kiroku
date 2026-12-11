const STORAGE_KEY = "kiroku-private-unlock-token";

let memoryToken: string | null = null;

export function getPrivateUnlockToken(): string | null {
  if (memoryToken) {
    return memoryToken;
  }
  if (typeof window === "undefined") {
    return null;
  }
  try {
    const stored = window.sessionStorage.getItem(STORAGE_KEY);
    memoryToken = stored;
    return stored;
  } catch {
    return null;
  }
}

export function setPrivateUnlockToken(token: string): void {
  memoryToken = token;
  if (typeof window === "undefined") {
    return;
  }
  try {
    window.sessionStorage.setItem(STORAGE_KEY, token);
  } catch {
    // Ignore storage errors in restricted contexts
  }
}

export function clearPrivateUnlockToken(): void {
  memoryToken = null;
  if (typeof window === "undefined") {
    return;
  }
  try {
    window.sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}
