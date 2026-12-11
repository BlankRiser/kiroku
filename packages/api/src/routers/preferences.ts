import {
  COLOR_MODE_IDS,
  getUserThemePreferences,
  KIROKU_THEME_IDS,
  upsertUserThemePreferences,
} from "@kiroku/db/preferences";
import z from "zod";

import { protectedProcedure } from "../index";

export const themePreferencesInputSchema = z.object({
  theme: z.enum(KIROKU_THEME_IDS),
  mode: z.enum(COLOR_MODE_IDS),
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
};
