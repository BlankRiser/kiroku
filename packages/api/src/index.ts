import { LOCAL_WORKSPACE_USER_ID } from "@kiroku/db/memos";
import { ORPCError, os } from "@orpc/server";

import type { Context } from "./context";

export const o = os.$context<Context>();

export const publicProcedure = o;

const requireAuth = o.middleware(({ context, next }) => {
  if (!context.session?.user) {
    throw new ORPCError("UNAUTHORIZED");
  }
  return next({
    context: {
      session: context.session,
    },
  });
});

export const protectedProcedure = publicProcedure.use(requireAuth);

const resolveWorkspaceUser = o.middleware(({ context, next }) => {
  const workspaceUserId = context.session?.user.id ?? LOCAL_WORKSPACE_USER_ID;
  return next({
    context: {
      workspaceUserId,
    },
  });
});

export const workspaceProcedure = publicProcedure.use(resolveWorkspaceUser);
