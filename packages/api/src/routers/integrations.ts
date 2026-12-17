import {
  deleteUserIntegration,
  getUserIntegrations,
  upsertUserIntegration,
} from "@kiroku/db/integrations";
import {
  type IntegrationItem,
  integrationItemSchema,
  removeIntegrationInputSchema,
  upsertIntegrationInputSchema,
} from "@kiroku/shared/schemas/integrations";
import {
  INTEGRATION_PROVIDERS,
  maskIntegrationApiKey,
  normalizeIntegrationApiKey,
} from "@kiroku/shared/utils/integrations";
import { ORPCError } from "@orpc/server";
import z from "zod";

import { workspaceProcedure } from "../index";

export const integrationsRouter = {
  list: workspaceProcedure
    .output(z.array(integrationItemSchema))
    .handler(async ({ context }) => {
      const rows = await getUserIntegrations(
        context.db,
        context.workspaceUserId
      );
      const byProvider = new Map(rows.map((row) => [row.provider, row]));

      return INTEGRATION_PROVIDERS.map((provider): IntegrationItem => {
        const stored = byProvider.get(provider.id);
        return {
          provider: provider.id,
          hasKey: Boolean(stored?.apiKey),
          maskedKey: stored?.apiKey
            ? maskIntegrationApiKey(stored.apiKey)
            : null,
          updatedAt: stored ? stored.updatedAt.toISOString() : null,
        };
      });
    }),

  upsert: workspaceProcedure
    .input(upsertIntegrationInputSchema)
    .output(integrationItemSchema)
    .handler(async ({ context, input }) => {
      const normalized = normalizeIntegrationApiKey(input.apiKey);
      if (!normalized) {
        throw new ORPCError("BAD_REQUEST", {
          message: "API key cannot be empty",
        });
      }

      const saved = await upsertUserIntegration(
        context.db,
        context.workspaceUserId,
        input.provider,
        normalized
      );

      return {
        provider: input.provider,
        hasKey: true,
        maskedKey: maskIntegrationApiKey(saved.apiKey),
        updatedAt: saved.updatedAt.toISOString(),
      };
    }),

  remove: workspaceProcedure
    .input(removeIntegrationInputSchema)
    .handler(async ({ context, input }) => {
      await deleteUserIntegration(
        context.db,
        context.workspaceUserId,
        input.provider
      );
      return { success: true };
    }),
};
