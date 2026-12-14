import type { RichLinkMeta } from "@kiroku/shared/utils/commerce";
import type { MapLocationData } from "@kiroku/shared/utils/maps";
import { defineRelationsPart } from "drizzle-orm";
import {
  boolean,
  index,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

import { user } from "./auth";

export const memo = pgTable(
  "memo",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    parentId: text("parent_id"),
    content: text("content").notNull(),
    isPrivate: boolean("is_private").default(false).notNull(),
    isPinned: boolean("is_pinned").default(false).notNull(),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
    editedAt: timestamp("edited_at", { withTimezone: true }),
  },
  (table) => [
    index("memo_user_created_idx").on(table.userId, table.createdAt),
    index("memo_user_pinned_created_idx").on(
      table.userId,
      table.isPinned,
      table.createdAt
    ),
    index("memo_user_id_idx").on(table.userId),
    index("memo_parent_idx").on(table.parentId),
  ]
);

export const tag = pgTable(
  "tag",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    color: text("color").default("sage").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    uniqueIndex("tag_user_name_uniq").on(table.userId, table.name),
    index("tag_user_id_idx").on(table.userId),
  ]
);

export const memoTag = pgTable(
  "memo_tag",
  {
    memoId: text("memo_id")
      .notNull()
      .references(() => memo.id, { onDelete: "cascade" }),
    tagId: text("tag_id")
      .notNull()
      .references(() => tag.id, { onDelete: "cascade" }),
    assignedAt: timestamp("assigned_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.memoId, table.tagId] }),
    index("memo_tag_tag_idx").on(table.tagId),
  ]
);

export const linkPreview = pgTable("link_preview", {
  url: text("url").primaryKey(),
  title: text("title"),
  description: text("description"),
  image: text("image"),
  favicon: text("favicon"),
  siteName: text("site_name"),
  domain: text("domain").notNull(),
  status: text("status").default("ok").notNull(),
  location: jsonb("location").$type<MapLocationData | null>(),
  richMeta: jsonb("rich_meta").$type<RichLinkMeta | null>(),
  fetchedAt: timestamp("fetched_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const memosRelations = defineRelationsPart(
  { user, memo, tag, memoTag },
  (r) => ({
    user: {
      memos: r.many.memo({
        from: r.user.id,
        to: r.memo.userId,
      }),
      tags: r.many.tag({
        from: r.user.id,
        to: r.tag.userId,
      }),
    },
    memo: {
      user: r.one.user({
        from: r.memo.userId,
        to: r.user.id,
      }),
      memoTags: r.many.memoTag({
        from: r.memo.id,
        to: r.memoTag.memoId,
      }),
    },
    tag: {
      user: r.one.user({
        from: r.tag.userId,
        to: r.user.id,
      }),
      memoTags: r.many.memoTag({
        from: r.tag.id,
        to: r.memoTag.tagId,
      }),
    },
    memoTag: {
      memo: r.one.memo({
        from: r.memoTag.memoId,
        to: r.memo.id,
      }),
      tag: r.one.tag({
        from: r.memoTag.tagId,
        to: r.tag.id,
      }),
    },
  })
);
