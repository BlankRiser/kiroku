import { and, eq } from "drizzle-orm";

import type { Database } from "./index";
import { ensureWorkspaceUser } from "./memos";
import { userIntegration } from "./schema/integrations";

export interface StoredIntegrationRow {
  apiKey: string;
  provider: string;
  updatedAt: Date;
}

export function getUserIntegrations(
  db: Database,
  userId: string
): Promise<StoredIntegrationRow[]> {
  return db
    .select({
      provider: userIntegration.provider,
      apiKey: userIntegration.apiKey,
      updatedAt: userIntegration.updatedAt,
    })
    .from(userIntegration)
    .where(eq(userIntegration.userId, userId));
}

export async function getUserIntegrationApiKey(
  db: Database,
  userId: string,
  provider: string
): Promise<string | null> {
  const [row] = await db
    .select({ apiKey: userIntegration.apiKey })
    .from(userIntegration)
    .where(
      and(
        eq(userIntegration.userId, userId),
        eq(userIntegration.provider, provider)
      )
    )
    .limit(1);
  return row?.apiKey ?? null;
}

export async function upsertUserIntegration(
  db: Database,
  userId: string,
  provider: string,
  apiKey: string
): Promise<StoredIntegrationRow> {
  await ensureWorkspaceUser(db, userId);
  const now = new Date();
  const [row] = await db
    .insert(userIntegration)
    .values({
      userId,
      provider,
      apiKey,
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: [userIntegration.userId, userIntegration.provider],
      set: {
        apiKey,
        updatedAt: now,
      },
    })
    .returning({
      provider: userIntegration.provider,
      apiKey: userIntegration.apiKey,
      updatedAt: userIntegration.updatedAt,
    });

  if (!row) {
    throw new Error("Failed to save integration");
  }
  return row;
}

export async function deleteUserIntegration(
  db: Database,
  userId: string,
  provider: string
): Promise<void> {
  await db
    .delete(userIntegration)
    .where(
      and(
        eq(userIntegration.userId, userId),
        eq(userIntegration.provider, provider)
      )
    );
}
