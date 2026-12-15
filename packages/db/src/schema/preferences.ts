import { defineRelationsPart } from "drizzle-orm";
import {
  boolean,
  integer,
  pgTable,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

import { user } from "./auth";
import { tag } from "./memos";

export const userPreferences = pgTable("user_preferences", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  theme: text("theme").default("paper").notNull(),
  mode: text("mode").default("light").notNull(),
  defaultMemoPrivate: boolean("default_memo_private").default(false).notNull(),
  defaultTagId: text("default_tag_id").references(() => tag.id, {
    onDelete: "set null",
  }),
  memoPreviewLayout: text("memo_preview_layout").default("inline").notNull(),
  memoDisplayLength: text("memo_display_length").default("cropped").notNull(),
  linkPreviewStyle: text("link_preview_style").default("card").notNull(),
  mapStyle: text("map_style").default("osm").notNull(),
  maxUploadSizeMb: integer("max_upload_size_mb").default(15).notNull(),
  showPrivateMemos: boolean("show_private_memos").default(false).notNull(),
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
