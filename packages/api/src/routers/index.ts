import type { RouterClient } from "@orpc/server";

import { protectedProcedure, publicProcedure } from "../index";
import { notesRouter, tasksRouter } from "./future";
import { linkPreviewsRouter } from "./link-previews";
import { memosRouter } from "./memos";
import { preferencesRouter } from "./preferences";
import { privacyRouter } from "./privacy";
import { tagsRouter } from "./tags";

export const appRouter = {
  healthCheck: publicProcedure.handler(() => "OK"),
  privateData: protectedProcedure.handler(({ context }) => ({
    message: "This is private",
    user: context.session?.user,
  })),
  preferences: preferencesRouter,
  privacy: privacyRouter,
  memos: memosRouter,
  tags: tagsRouter,
  linkPreviews: linkPreviewsRouter,
  notes: notesRouter,
  tasks: tasksRouter,
};

export type AppRouter = typeof appRouter;
export type AppRouterClient = RouterClient<typeof appRouter>;
