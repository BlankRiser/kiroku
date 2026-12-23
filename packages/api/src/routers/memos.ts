import {
  createMemo,
  deleteMemo,
  emptyTrashMemos,
  exportMemosForCsv,
  getMemoActivityHeatmap,
  getMemoById,
  getMemoPrivacyInfo,
  importMemosFromCsv,
  listMemos,
  listThreadMemos,
  updateMemo,
} from "@kiroku/db/memos";
import { getUserPrivacyState, isUserPrivateUnlocked } from "@kiroku/db/privacy";
import {
  createMemoInputSchema,
  memoListInputSchema,
  updateMemoInputSchema,
} from "@kiroku/shared/schemas/memo";
import { ORPCError } from "@orpc/server";
import z from "zod";

import type { Context } from "../context";
import { workspaceProcedure } from "../index";

function resolvePrivateUnlocked(context: Context): Promise<boolean> {
  if (!context.session?.user) {
    return Promise.resolve(false);
  }
  return isUserPrivateUnlocked(
    context.db,
    context.session.user.id,
    context.privateUnlockToken,
    context.privateSecret
  );
}

export const memosRouter = {
  list: workspaceProcedure
    .input(memoListInputSchema)
    .handler(async ({ context, input }) => {
      const privateUnlocked = await resolvePrivateUnlocked(context);
      return listMemos(context.db, context.workspaceUserId, input, {
        privateUnlocked,
      });
    }),

  getById: workspaceProcedure
    .input(z.object({ id: z.string().min(1) }))
    .handler(async ({ context, input }) => {
      const privateUnlocked = await resolvePrivateUnlocked(context);
      const item = await getMemoById(
        context.db,
        context.workspaceUserId,
        input.id,
        { privateUnlocked }
      );
      if (!item) {
        throw new ORPCError("NOT_FOUND", { message: "Memo not found" });
      }
      return item;
    }),

  create: workspaceProcedure
    .input(createMemoInputSchema)
    .handler(async ({ context, input }) => {
      if (input.isPrivate) {
        if (!context.session?.user) {
          throw new ORPCError("UNAUTHORIZED", {
            message: "Sign in to create private memos.",
          });
        }
        const privacyState = await getUserPrivacyState(
          context.db,
          context.session.user.id
        );
        if (!privacyState.hasPin) {
          throw new ORPCError("PRECONDITION_FAILED", {
            message: "Create a 6-digit PIN before creating private memos.",
          });
        }
      }

      const privateUnlocked = await resolvePrivateUnlocked(context);
      return createMemo(context.db, context.workspaceUserId, input, {
        privateUnlocked,
      });
    }),

  update: workspaceProcedure
    .input(updateMemoInputSchema)
    .handler(async ({ context, input }) => {
      const info = await getMemoPrivacyInfo(
        context.db,
        context.workspaceUserId,
        input.id
      );
      if (!info.exists) {
        throw new ORPCError("NOT_FOUND", { message: "Memo not found" });
      }

      if (input.isPrivate !== undefined) {
        if (!context.session?.user) {
          throw new ORPCError("UNAUTHORIZED", {
            message: "Sign in to manage private memos.",
          });
        }
        const privacyState = await getUserPrivacyState(
          context.db,
          context.session.user.id
        );
        if (!privacyState.hasPin) {
          throw new ORPCError("PRECONDITION_FAILED", {
            message: "Create a 6-digit PIN before marking a memo private.",
          });
        }
      }

      const privateUnlocked = await resolvePrivateUnlocked(context);
      if (info.isPrivate && !privateUnlocked) {
        throw new ORPCError("FORBIDDEN", {
          message: "Unlock private memos with your 6-digit PIN first.",
        });
      }

      const updated = await updateMemo(
        context.db,
        context.workspaceUserId,
        input,
        { privateUnlocked }
      );
      if (!updated) {
        throw new ORPCError("NOT_FOUND", { message: "Memo not found" });
      }
      return updated;
    }),

  delete: workspaceProcedure
    .input(
      z.object({
        id: z.string().min(1),
        permanent: z.boolean().optional(),
      })
    )
    .handler(async ({ context, input }) => {
      const info = await getMemoPrivacyInfo(
        context.db,
        context.workspaceUserId,
        input.id
      );
      const privateUnlocked = await resolvePrivateUnlocked(context);
      if (info.isPrivate && !privateUnlocked) {
        throw new ORPCError("FORBIDDEN", {
          message: "Unlock private memos with your 6-digit PIN first.",
        });
      }

      const result = await deleteMemo(
        context.db,
        context.workspaceUserId,
        input.id,
        { permanent: input.permanent }
      );
      if (context.deleteMediaFile && result.unreferencedMedia.length > 0) {
        const cleanup = context.deleteMediaFile;
        await Promise.all(
          result.unreferencedMedia.map((ref) =>
            cleanup(ref).catch(() => undefined)
          )
        );
      }
      return { deleted: result.deleted, id: input.id };
    }),

  emptyTrash: workspaceProcedure.handler(async ({ context }) => {
    const result = await emptyTrashMemos(context.db, context.workspaceUserId);
    if (context.deleteMediaFile && result.unreferencedMedia.length > 0) {
      const cleanup = context.deleteMediaFile;
      await Promise.all(
        result.unreferencedMedia.map((ref) =>
          cleanup(ref).catch(() => undefined)
        )
      );
    }
    return { deletedCount: result.deletedCount };
  }),

  listThread: workspaceProcedure
    .input(z.object({ parentId: z.string().min(1) }))
    .handler(async ({ context, input }) => {
      const privateUnlocked = await resolvePrivateUnlocked(context);
      return listThreadMemos(
        context.db,
        context.workspaceUserId,
        input.parentId,
        { privateUnlocked }
      );
    }),

  activityHeatmap: workspaceProcedure
    .input(
      z
        .object({
          days: z.number().int().min(30).max(365).default(140),
        })
        .optional()
    )
    .handler(async ({ context, input }) =>
      getMemoActivityHeatmap(
        context.db,
        context.workspaceUserId,
        input?.days ?? 140
      )
    ),

  search: workspaceProcedure
    .input(
      z.object({
        query: z.string().trim().min(1),
        limit: z.number().int().min(1).max(100).default(30),
        cursor: z.string().optional(),
        tagIds: z.array(z.string()).optional(),
        dateFrom: z.string().optional(),
        dateTo: z.string().optional(),
      })
    )
    .handler(async ({ context, input }) => {
      const privateUnlocked = await resolvePrivateUnlocked(context);
      return listMemos(
        context.db,
        context.workspaceUserId,
        {
          search: input.query,
          limit: input.limit,
          cursor: input.cursor,
          tagIds: input.tagIds,
          dateFrom: input.dateFrom,
          dateTo: input.dateTo,
          status: "active",
        },
        { privateUnlocked }
      );
    }),

  byDateRange: workspaceProcedure
    .input(
      z.object({
        dateFrom: z.string().optional(),
        dateTo: z.string().optional(),
        limit: z.number().int().min(1).max(100).default(50),
        cursor: z.string().optional(),
      })
    )
    .handler(async ({ context, input }) => {
      const privateUnlocked = await resolvePrivateUnlocked(context);
      return listMemos(
        context.db,
        context.workspaceUserId,
        {
          dateFrom: input.dateFrom,
          dateTo: input.dateTo,
          limit: input.limit,
          cursor: input.cursor,
          status: "active",
        },
        { privateUnlocked }
      );
    }),

  exportCsvData: workspaceProcedure.handler(async ({ context }) => {
    const privateUnlocked = await resolvePrivateUnlocked(context);
    return exportMemosForCsv(context.db, context.workspaceUserId, {
      privateUnlocked,
    });
  }),

  importCsvData: workspaceProcedure
    .input(
      z.object({
        items: z
          .array(
            z.object({
              id: z.string().min(1).optional(),
              content: z.string().trim().min(1),
              tags: z
                .array(
                  z.object({
                    name: z.string().trim().min(1).max(64),
                    color: z.string().optional(),
                  })
                )
                .optional(),
              isPrivate: z.boolean().optional(),
              isPinned: z.boolean().optional(),
              createdAt: z.string().optional(),
              updatedAt: z.string().optional(),
              editedAt: z.string().nullable().optional(),
            })
          )
          .max(1000),
      })
    )
    .handler(async ({ context, input }) => {
      let allowPrivate = false;
      if (context.session?.user) {
        const privacyState = await getUserPrivacyState(
          context.db,
          context.session.user.id
        );
        allowPrivate = privacyState.hasPin;
      }

      return importMemosFromCsv(
        context.db,
        context.workspaceUserId,
        input.items,
        { allowPrivate }
      );
    }),
};
