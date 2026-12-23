import {
  createApiToken,
  listApiTokens,
  revokeApiToken,
} from "@kiroku/db/api-tokens";
import { createApiTokenInputSchema } from "@kiroku/shared/schemas/api-token";
import { ORPCError } from "@orpc/server";
import z from "zod";

import { workspaceProcedure } from "../index";

export const apiTokensRouter = {
  list: workspaceProcedure.handler(({ context }) =>
    listApiTokens(context.db, context.workspaceUserId)
  ),

  create: workspaceProcedure
    .input(createApiTokenInputSchema)
    .handler(({ context, input }) =>
      createApiToken(context.db, context.workspaceUserId, input)
    ),

  revoke: workspaceProcedure
    .input(z.object({ id: z.string().min(1) }))
    .handler(async ({ context, input }) => {
      const removed = await revokeApiToken(
        context.db,
        context.workspaceUserId,
        input.id
      );
      if (!removed) {
        throw new ORPCError("NOT_FOUND", { message: "API token not found" });
      }
      return { ok: true };
    }),
};
