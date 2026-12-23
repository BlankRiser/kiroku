import z from "zod";

export const API_TOKEN_SCOPES = [
  "memos:write",
  "memos:read",
  "todos:write",
] as const;

export type ApiTokenScope = (typeof API_TOKEN_SCOPES)[number];

export const apiTokenScopeSchema = z.enum(API_TOKEN_SCOPES);

export const createApiTokenInputSchema = z.object({
  name: z.string().trim().min(1, "Token name is required").max(64),
  scopes: z.array(apiTokenScopeSchema).min(1, "Select at least one scope"),
});

export type CreateApiTokenInput = z.infer<typeof createApiTokenInputSchema>;

export const apiTokenSummarySchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  tokenPrefix: z.string().min(1),
  scopes: z.array(apiTokenScopeSchema),
  lastUsedAt: z.string().nullable(),
  expiresAt: z.string().nullable(),
  createdAt: z.string(),
});

export type ApiTokenSummary = z.infer<typeof apiTokenSummarySchema>;
