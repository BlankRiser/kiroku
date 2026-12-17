import z from "zod";

import { INTEGRATION_PROVIDER_IDS } from "../utils/integrations";

export const integrationProviderIdSchema = z.enum(INTEGRATION_PROVIDER_IDS);

export const integrationItemSchema = z.object({
  provider: integrationProviderIdSchema,
  hasKey: z.boolean(),
  maskedKey: z.string().nullable(),
  updatedAt: z.string().nullable(),
});

export type IntegrationItem = z.infer<typeof integrationItemSchema>;

export const upsertIntegrationInputSchema = z.object({
  provider: integrationProviderIdSchema,
  apiKey: z.string().trim().min(1, "API key is required").max(4096),
});

export const removeIntegrationInputSchema = z.object({
  provider: integrationProviderIdSchema,
});
