import {
  assignTagToMemo,
  createTag,
  deleteTag,
  listTags,
  removeTagFromMemo,
  updateTag,
} from "@kiroku/db/memos";
import {
  createTagInputSchema,
  updateTagInputSchema,
} from "@kiroku/shared/schemas/memo";
import { ORPCError } from "@orpc/server";
import z from "zod";

import { workspaceProcedure } from "../index";

export const tagsRouter = {
  list: workspaceProcedure.handler(async ({ context }) =>
    listTags(context.db, context.workspaceUserId)
  ),

  create: workspaceProcedure
    .input(createTagInputSchema)
    .handler(async ({ context, input }) =>
      createTag(context.db, context.workspaceUserId, input)
    ),

  update: workspaceProcedure
    .input(updateTagInputSchema)
    .handler(async ({ context, input }) => {
      const updated = await updateTag(
        context.db,
        context.workspaceUserId,
        input
      );
      if (!updated) {
        throw new ORPCError("NOT_FOUND", { message: "Tag not found" });
      }
      return updated;
    }),

  delete: workspaceProcedure
    .input(z.object({ id: z.string().min(1) }))
    .handler(async ({ context, input }) => {
      const deleted = await deleteTag(
        context.db,
        context.workspaceUserId,
        input.id
      );
      return { deleted, id: input.id };
    }),

  assign: workspaceProcedure
    .input(
      z.object({
        memoId: z.string().min(1),
        tagId: z.string().min(1),
      })
    )
    .handler(async ({ context, input }) => {
      const updated = await assignTagToMemo(
        context.db,
        context.workspaceUserId,
        input.memoId,
        input.tagId
      );
      if (!updated) {
        throw new ORPCError("NOT_FOUND", { message: "Memo or tag not found" });
      }
      return updated;
    }),

  remove: workspaceProcedure
    .input(
      z.object({
        memoId: z.string().min(1),
        tagId: z.string().min(1),
      })
    )
    .handler(async ({ context, input }) => {
      const updated = await removeTagFromMemo(
        context.db,
        context.workspaceUserId,
        input.memoId,
        input.tagId
      );
      if (!updated) {
        throw new ORPCError("NOT_FOUND", { message: "Memo not found" });
      }
      return updated;
    }),
};
