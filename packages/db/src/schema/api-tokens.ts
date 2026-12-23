import type { ApiTokenScope } from "@kiroku/shared/schemas/api-token";
import { defineRelationsPart } from "drizzle-orm";
import { index, jsonb, pgTable, text, timestamp } from "drizzle-orm/pg-core";

import { user } from "./auth";

export const apiToken = pgTable(
  "api_token",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    tokenPrefix: text("token_prefix").notNull(),
    tokenHash: text("token_hash").notNull().unique(),
    scopes: jsonb("scopes").$type<ApiTokenScope[]>().notNull(),
    lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("api_token_user_idx").on(table.userId),
    index("api_token_hash_idx").on(table.tokenHash),
  ]
);

export const apiTokensRelations = defineRelationsPart(
  { user, apiToken },
  (r) => ({
    user: {
      apiTokens: r.many.apiToken({
        from: r.user.id,
        to: r.apiToken.userId,
      }),
    },
    apiToken: {
      user: r.one.user({
        from: r.apiToken.userId,
        to: r.user.id,
      }),
    },
  })
);
