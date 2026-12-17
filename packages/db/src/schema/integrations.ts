import { defineRelationsPart } from "drizzle-orm";
import { pgTable, primaryKey, text, timestamp } from "drizzle-orm/pg-core";

import { user } from "./auth";

export const userIntegration = pgTable(
  "user_integration",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    provider: text("provider").notNull(),
    apiKey: text("api_key").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.provider] })]
);

export const integrationsRelations = defineRelationsPart(
  { user, userIntegration },
  (r) => ({
    user: {
      integrations: r.many.userIntegration({
        from: r.user.id,
        to: r.userIntegration.userId,
      }),
    },
    userIntegration: {
      user: r.one.user({
        from: r.userIntegration.userId,
        to: r.user.id,
      }),
    },
  })
);
