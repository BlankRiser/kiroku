import {
  createHmac,
  randomBytes,
  scryptSync,
  timingSafeEqual,
} from "node:crypto";
import { and, count, eq } from "drizzle-orm";

import type { Database } from "./index";
import { memo } from "./schema/memos";
import { userPreferences } from "./schema/preferences";

const DEFAULT_UNLOCK_TTL_MS = 12 * 60 * 60 * 1000;
const PIN_REGEX = /^\d{6}$/;

export interface UserPrivacyState {
  hasPin: boolean;
  pinVersion: number | null;
  privatePinHash: string | null;
  showPrivateMemos: boolean;
}

export function hashPin(pin: string): string {
  if (!PIN_REGEX.test(pin)) {
    throw new Error("PIN must be 6 digits");
  }
  const salt = randomBytes(16).toString("hex");
  const derived = scryptSync(pin, salt, 32).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPinHash(pin: string, storedHash: string): boolean {
  if (!PIN_REGEX.test(pin)) {
    return false;
  }
  const [salt, expectedHex] = storedHash.split(":");
  if (!(salt && expectedHex)) {
    return false;
  }
  const derived = scryptSync(pin, salt, 32);
  const expected = Buffer.from(expectedHex, "hex");
  if (derived.length !== expected.length) {
    return false;
  }
  return timingSafeEqual(derived, expected);
}

export function createUnlockToken(params: {
  pinVersion: number;
  secret: string;
  ttlMs?: number;
  userId: string;
}): { expiresAt: string; token: string } {
  const expMs = Date.now() + (params.ttlMs ?? DEFAULT_UNLOCK_TTL_MS);
  const payload = Buffer.from(
    JSON.stringify({
      uid: params.userId,
      pv: params.pinVersion,
      exp: expMs,
    }),
    "utf8"
  ).toString("base64url");
  const sig = createHmac("sha256", params.secret)
    .update(payload)
    .digest("base64url");

  return {
    token: `${payload}.${sig}`,
    expiresAt: new Date(expMs).toISOString(),
  };
}

export function verifyUnlockToken(params: {
  pinVersion: number;
  secret: string;
  token: string;
  userId: string;
}): boolean {
  const parts = params.token.split(".");
  if (parts.length !== 2) {
    return false;
  }
  const [payload, providedSig] = parts;
  if (!(payload && providedSig)) {
    return false;
  }

  const expectedSig = createHmac("sha256", params.secret)
    .update(payload)
    .digest("base64url");

  const providedBuf = Buffer.from(providedSig, "utf8");
  const expectedBuf = Buffer.from(expectedSig, "utf8");
  if (
    providedBuf.length !== expectedBuf.length ||
    !timingSafeEqual(providedBuf, expectedBuf)
  ) {
    return false;
  }

  try {
    const parsed: unknown = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8")
    );
    if (
      typeof parsed !== "object" ||
      parsed === null ||
      !("uid" in parsed) ||
      !("pv" in parsed) ||
      !("exp" in parsed)
    ) {
      return false;
    }

    const { uid, pv, exp } = parsed as {
      exp: unknown;
      pv: unknown;
      uid: unknown;
    };
    return (
      uid === params.userId &&
      pv === params.pinVersion &&
      typeof exp === "number" &&
      exp > Date.now()
    );
  } catch {
    return false;
  }
}

export async function getUserPrivacyState(
  db: Database,
  userId: string
): Promise<UserPrivacyState> {
  const [row] = await db
    .select({
      privatePinHash: userPreferences.privatePinHash,
      privatePinUpdatedAt: userPreferences.privatePinUpdatedAt,
      showPrivateMemos: userPreferences.showPrivateMemos,
    })
    .from(userPreferences)
    .where(eq(userPreferences.userId, userId))
    .limit(1);

  if (!row?.privatePinHash) {
    return {
      hasPin: false,
      pinVersion: null,
      privatePinHash: null,
      showPrivateMemos: false,
    };
  }

  return {
    hasPin: true,
    pinVersion: row.privatePinUpdatedAt?.getTime() ?? 0,
    privatePinHash: row.privatePinHash,
    showPrivateMemos: Boolean(row.showPrivateMemos),
  };
}

export async function countPrivateMemos(
  db: Database,
  userId: string
): Promise<number> {
  const [row] = await db
    .select({ total: count(memo.id) })
    .from(memo)
    .where(and(eq(memo.userId, userId), eq(memo.isPrivate, true)));

  return Number(row?.total ?? 0);
}

export async function setUserPrivatePin(
  db: Database,
  userId: string,
  pin: string
): Promise<{ pinVersion: number }> {
  const pinHash = hashPin(pin);
  const now = new Date();

  await db
    .insert(userPreferences)
    .values({
      userId,
      privatePinHash: pinHash,
      privatePinUpdatedAt: now,
      showPrivateMemos: false,
    })
    .onConflictDoUpdate({
      target: userPreferences.userId,
      set: {
        privatePinHash: pinHash,
        privatePinUpdatedAt: now,
        showPrivateMemos: false,
      },
    });

  return { pinVersion: now.getTime() };
}

export async function setUserPrivateMemosVisible(
  db: Database,
  userId: string,
  visible: boolean
): Promise<void> {
  await db
    .insert(userPreferences)
    .values({
      userId,
      showPrivateMemos: visible,
    })
    .onConflictDoUpdate({
      target: userPreferences.userId,
      set: {
        showPrivateMemos: visible,
      },
    });
}

export async function isUserPrivateUnlocked(
  db: Database,
  userId: string | undefined,
  token: string | null | undefined,
  secret: string | undefined
): Promise<boolean> {
  if (!userId) {
    return false;
  }

  const state = await getUserPrivacyState(db, userId);
  if (!state.hasPin || state.pinVersion === null) {
    return false;
  }

  if (state.showPrivateMemos) {
    return true;
  }

  if (!(token && secret)) {
    return false;
  }

  return verifyUnlockToken({
    token,
    userId,
    pinVersion: state.pinVersion,
    secret,
  });
}
