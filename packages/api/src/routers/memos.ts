import {
  createMemo,
  deleteMemo,
  getMemoById,
  getMemoPrivacyInfo,
  listMemos,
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
    .input(z.object({ id: z.string().min(1) }))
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

      const removed = await deleteMemo(
        context.db,
        context.workspaceUserId,
        input.id
      );
      return { deleted: removed, id: input.id };
    }),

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
        },
        { privateUnlocked }
      );
    }),
};
