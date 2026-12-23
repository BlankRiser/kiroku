import type { Context as ApiContext } from "@kiroku/api/context";
import type { Context as ElysiaContext } from "elysia";

import { ENV } from "./env.server";
import { auth, db } from "./services";
import { deleteMediaFile } from "./storage";

export interface CreateContextOptions {
  context: ElysiaContext;
}

export async function createContext({
  context,
}: CreateContextOptions): Promise<ApiContext> {
  const session = await auth.api.getSession({
    headers: context.request.headers,
  });
  const privateUnlockToken =
    context.request.headers.get("x-kiroku-private-token") ?? null;

  return {
    db,
    deleteMediaFile,
    session,
    privateUnlockToken,
    privateSecret: ENV.BETTER_AUTH_SECRET,
  };
}

export type Context = Awaited<ReturnType<typeof createContext>>;
