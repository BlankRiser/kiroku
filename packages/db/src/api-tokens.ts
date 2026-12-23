import {
  API_TOKEN_SCOPES,
  type ApiTokenScope,
  type ApiTokenSummary,
  type CreateApiTokenInput,
} from "@kiroku/shared/schemas/api-token";
import { and, desc, eq } from "drizzle-orm";

import type { Database } from "./index";
import { ensureWorkspaceUser } from "./memos";
import { apiToken } from "./schema/api-tokens";

const TOKEN_PREFIX = "krk_";
const RAW_TOKEN_BYTES = 24;

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/[=]+$/g, "");
}

async function hashApiToken(plaintext: string): Promise<string> {
  const data = new TextEncoder().encode(plaintext);
  const digest = await crypto.subtle.digest("SHA-256", data);
  const hashBytes = new Uint8Array(digest);
  return Array.from(hashBytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function normalizeScopes(scopes: readonly ApiTokenScope[]): ApiTokenScope[] {
  const unique = new Set<ApiTokenScope>();
  for (const scope of scopes) {
    if ((API_TOKEN_SCOPES as readonly string[]).includes(scope)) {
      unique.add(scope);
    }
  }
  return Array.from(unique);
}

function toSummary(row: typeof apiToken.$inferSelect): ApiTokenSummary {
  return {
    id: row.id,
    name: row.name,
    tokenPrefix: row.tokenPrefix,
    scopes: normalizeScopes(row.scopes),
    lastUsedAt: row.lastUsedAt ? row.lastUsedAt.toISOString() : null,
    expiresAt: row.expiresAt ? row.expiresAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function listApiTokens(
  db: Database,
  userId: string
): Promise<ApiTokenSummary[]> {
  const rows = await db
    .select()
    .from(apiToken)
    .where(eq(apiToken.userId, userId))
    .orderBy(desc(apiToken.createdAt));

  return rows.map(toSummary);
}

export async function createApiToken(
  db: Database,
  userId: string,
  input: CreateApiTokenInput
): Promise<{ item: ApiTokenSummary; token: string }> {
  await ensureWorkspaceUser(db, userId);

  const randomBytes = new Uint8Array(RAW_TOKEN_BYTES);
  crypto.getRandomValues(randomBytes);
  const plaintext = `${TOKEN_PREFIX}${toBase64Url(randomBytes)}`;
  const tokenPrefix = plaintext.slice(0, 12);
  const tokenHash = await hashApiToken(plaintext);
  const scopes = normalizeScopes(input.scopes);

  const [created] = await db
    .insert(apiToken)
    .values({
      id: crypto.randomUUID(),
      userId,
      name: input.name.trim(),
      tokenPrefix,
      tokenHash,
      scopes,
    })
    .returning();

  if (!created) {
    throw new Error("Could not create API token");
  }

  return {
    token: plaintext,
    item: toSummary(created),
  };
}

export async function revokeApiToken(
  db: Database,
  userId: string,
  tokenId: string
): Promise<boolean> {
  const deleted = await db
    .delete(apiToken)
    .where(and(eq(apiToken.id, tokenId), eq(apiToken.userId, userId)))
    .returning({ id: apiToken.id });

  return deleted.length > 0;
}

export interface VerifiedApiToken {
  id: string;
  scopes: ApiTokenScope[];
  userId: string;
}

export async function verifyApiToken(
  db: Database,
  plaintext: string,
  requiredScope?: ApiTokenScope
): Promise<VerifiedApiToken | null> {
  const trimmed = plaintext.trim();
  if (!trimmed.startsWith(TOKEN_PREFIX)) {
    return null;
  }

  const tokenHash = await hashApiToken(trimmed);
  const [row] = await db
    .select()
    .from(apiToken)
    .where(eq(apiToken.tokenHash, tokenHash))
    .limit(1);

  if (!row) {
    return null;
  }

  if (row.expiresAt && row.expiresAt.getTime() <= Date.now()) {
    return null;
  }

  const scopes = normalizeScopes(row.scopes);
  if (requiredScope && !scopes.includes(requiredScope)) {
    return null;
  }

  // Update lastUsedAt asynchronously without blocking the request.
  db.update(apiToken)
    .set({ lastUsedAt: new Date() })
    .where(eq(apiToken.id, row.id))
    .catch(() => undefined);

  return {
    id: row.id,
    userId: row.userId,
    scopes,
  };
}
