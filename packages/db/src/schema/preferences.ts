import { defineRelationsPart } from "drizzle-orm";
import { pgTable, text, timestamp } from "drizzle-orm/pg-core";

import { user } from "./auth";

export const userPreferences = pgTable("user_preferences", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  theme: text("theme").default("paper").notNull(),
  mode: text("mode").default("light").notNull(),
  privatePinHash: text("private_pin_hash"),
  privatePinUpdatedAt: timestamp("private_pin_updated_at", {
    withTimezone: true,
  }),
  updatedAt: timestamp("updated_at")
    .defaultNow()
    .$onUpdate(() => /* @__PURE__ */ new Date())
    .notNull(),
});

export const preferencesRelations = defineRelationsPart(
  { user, userPreferences },
  (r) => ({
    user: {
      preferences: r.one.userPreferences({
        from: r.user.id,
        to: r.userPreferences.userId,
      }),
    },
    userPreferences: {
      user: r.one.user({
        from: r.userPreferences.userId,
        to: r.user.id,
      }),
    },
  })
);
