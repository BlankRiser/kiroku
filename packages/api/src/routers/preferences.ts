import {
  COLOR_MODE_IDS,
  getUserMemoDefaults,
  getUserThemePreferences,
  KIROKU_THEME_IDS,
  upsertUserMemoDefaults,
  upsertUserThemePreferences,
} from "@kiroku/db/preferences";
import { getUserPrivacyState } from "@kiroku/db/privacy";
import {
  linkPreviewStyleSchema,
  mapStyleSchema,
  memoDisplayLengthSchema,
  memoPreviewLayoutSchema,
} from "@kiroku/shared/schemas/memo";
import { ORPCError } from "@orpc/server";
import z from "zod";

import { protectedProcedure, workspaceProcedure } from "../index";

export const themePreferencesInputSchema = z.object({
  theme: z.enum(KIROKU_THEME_IDS),
  mode: z.enum(COLOR_MODE_IDS),
});

export const memoDefaultsInputSchema = z.object({
  defaultMemoPrivate: z.boolean(),
  defaultTagId: z.string().min(1).nullable(),
  memoPreviewLayout: memoPreviewLayoutSchema.optional(),
  memoDisplayLength: memoDisplayLengthSchema.optional(),
  linkPreviewStyle: linkPreviewStyleSchema.optional(),
  mapStyle: mapStyleSchema.optional(),
  maxUploadSizeMb: z.number().int().min(1).max(100).optional(),
});

export const preferencesRouter = {
  get: protectedProcedure.handler(
    async ({ context }) =>
      await getUserThemePreferences(context.db, context.session.user.id)
  ),
  update: protectedProcedure
    .input(themePreferencesInputSchema)
    .handler(
      async ({ context, input }) =>
        await upsertUserThemePreferences(
          context.db,
          context.session.user.id,
          input
        )
    ),
  getMemoDefaults: workspaceProcedure.handler(
    async ({ context }) =>
      await getUserMemoDefaults(context.db, context.workspaceUserId)
  ),
  updateMemoDefaults: workspaceProcedure
    .input(memoDefaultsInputSchema)
    .handler(async ({ context, input }) => {
      if (input.defaultMemoPrivate) {
        if (!context.session?.user) {
          throw new ORPCError("UNAUTHORIZED", {
            message: "Sign in to make new memos private by default.",
          });
        }
        const privacyState = await getUserPrivacyState(
          context.db,
          context.session.user.id
        );
        if (!privacyState.hasPin) {
          throw new ORPCError("PRECONDITION_FAILED", {
            message:
              "Create a 6-digit PIN in Account settings before enabling private by default.",
          });
        }
      }

      return upsertUserMemoDefaults(context.db, context.workspaceUserId, input);
    }),
};
