import {
  INTEGRATION_PROVIDERS,
  type IntegrationProviderDefinition,
  type IntegrationProviderId,
} from "@kiroku/shared/utils/integrations";
import { Badge } from "@kiroku/ui/components/badge";
import { Button } from "@kiroku/ui/components/button";
import { Input } from "@kiroku/ui/components/input";
import { Label } from "@kiroku/ui/components/label";
import { Skeleton } from "@kiroku/ui/components/skeleton";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { ArrowUpRight, CheckCircle2, KeyRound, Trash2 } from "lucide-react";
import { useCallback, useState } from "react";
import { toast } from "sonner";
import { ApiTokensSection } from "@/components/settings/api-tokens-section";
import { orpc } from "@/utils/orpc";

export const Route = createFileRoute("/settings/integrations")({
  component: IntegrationsSettingsPage,
});

function IntegrationProviderCard({
  definition,
  hasKey,
  isSaving,
  isRemoving,
  maskedKey,
  onRemove,
  onSave,
}: {
  definition: IntegrationProviderDefinition;
  hasKey: boolean;
  isRemoving: boolean;
  isSaving: boolean;
  maskedKey: string | null;
  onRemove: (provider: IntegrationProviderId) => void;
  onSave: (provider: IntegrationProviderId, apiKey: string) => void;
}) {
  const [draftKey, setDraftKey] = useState("");
  const inputId = `integration-key-${definition.id}`;

  const handleSubmit = useCallback(
    (event: React.FormEvent) => {
      event.preventDefault();
      const trimmed = draftKey.trim();
      if (!trimmed) {
        toast.error(`Enter a ${definition.name} API key first`);
        return;
      }
      onSave(definition.id, trimmed);
      setDraftKey("");
    },
    [definition.id, definition.name, draftKey, onSave]
  );

  const handleInputChange = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      setDraftKey(event.target.value);
    },
    []
  );

  const handleRemove = useCallback(() => {
    onRemove(definition.id);
  }, [definition.id, onRemove]);

  const busy = isSaving || isRemoving;

  return (
    <form
      className="rounded-xl border border-border/80 bg-card/60 p-5 shadow-2xs"
      onSubmit={handleSubmit}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <h3 className="font-medium text-base text-foreground">
              {definition.name}
            </h3>
            {hasKey ? (
              <Badge className="gap-1" variant="secondary">
                <CheckCircle2 className="size-3 text-emerald-500" />
                Connected {maskedKey ? `(${maskedKey})` : ""}
              </Badge>
            ) : (
              <Badge variant="outline">Not configured</Badge>
            )}
          </div>
          <p className="max-w-2xl text-muted-foreground text-sm leading-relaxed">
            {definition.description}
          </p>
        </div>

        <a
          className="inline-flex items-center gap-1 text-muted-foreground text-xs transition-colors hover:text-foreground"
          href={definition.docsUrl}
          rel="noopener noreferrer"
          target="_blank"
        >
          <span>API Docs</span>
          <ArrowUpRight className="size-3.5" />
        </a>
      </div>

      <div className="mt-4 space-y-2">
        <Label htmlFor={inputId}>{definition.keyLabel}</Label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Input
            autoComplete="off"
            className="flex-1 font-mono text-sm"
            disabled={busy}
            id={inputId}
            onChange={handleInputChange}
            placeholder={
              hasKey
                ? "Enter a new key to replace the saved one"
                : definition.placeholder
            }
            type="password"
            value={draftKey}
          />
          <div className="flex items-center gap-2">
            <Button disabled={busy || !draftKey.trim()} type="submit">
              <KeyRound className="size-4" />
              {hasKey ? "Update" : "Save"}
            </Button>
            {hasKey ? (
              <Button
                aria-label={`Remove ${definition.name} API key`}
                disabled={busy}
                onClick={handleRemove}
                type="button"
                variant="outline"
              >
                <Trash2 className="size-4" />
                Remove
              </Button>
            ) : null}
          </div>
        </div>
      </div>
    </form>
  );
}

function IntegrationsSettingsPage() {
  const queryClient = useQueryClient();
  const { data: integrationsList } = useQuery(
    orpc.integrations.list.queryOptions()
  );

  const invalidateIntegrations = useCallback(async () => {
    await Promise.all([
      queryClient.invalidateQueries({
        queryKey: orpc.integrations.list.queryKey(),
      }),
      queryClient.invalidateQueries({
        queryKey: ["orpc", "linkPreviews"],
      }),
    ]);
  }, [queryClient]);

  const upsertMutation = useMutation({
    ...orpc.integrations.upsert.mutationOptions(),
    onSuccess: async () => {
      await invalidateIntegrations();
      toast.success("Integration API key saved");
    },
    onError: (error) => {
      toast.error(
        error instanceof Error ? error.message : "Failed to save API key"
      );
    },
  });

  const removeMutation = useMutation({
    ...orpc.integrations.remove.mutationOptions(),
    onSuccess: async () => {
      await invalidateIntegrations();
      toast.success("Integration API key removed");
    },
    onError: (error) => {
      toast.error(
        error instanceof Error ? error.message : "Failed to remove API key"
      );
    },
  });

  const handleSave = useCallback(
    (provider: IntegrationProviderId, apiKey: string) => {
      upsertMutation.mutate({ provider, apiKey });
    },
    [upsertMutation]
  );

  const handleRemove = useCallback(
    (provider: IntegrationProviderId) => {
      removeMutation.mutate({ provider });
    },
    [removeMutation]
  );

  const byProvider = new Map(
    (integrationsList ?? []).map((item) => [item.provider, item])
  );

  return (
    <section aria-labelledby="integrations-heading" className="space-y-6">
      <div className="space-y-1">
        <h2
          className="font-heading font-semibold text-foreground text-lg tracking-tight"
          id="integrations-heading"
        >
          Integrations
        </h2>
        <p className="text-muted-foreground text-sm">
          Connect external APIs to enrich link previews across your memos. Keys
          are stored securely in your database.
        </p>
      </div>

      {integrationsList === undefined ? (
        <div className="space-y-4">
          {INTEGRATION_PROVIDERS.map((provider) => (
            <Skeleton className="h-36 w-full rounded-xl" key={provider.id} />
          ))}
        </div>
      ) : (
        <div className="space-y-4">
          {INTEGRATION_PROVIDERS.map((definition) => {
            const stored = byProvider.get(definition.id);
            return (
              <IntegrationProviderCard
                definition={definition}
                hasKey={stored?.hasKey ?? false}
                isRemoving={
                  removeMutation.isPending &&
                  removeMutation.variables?.provider === definition.id
                }
                isSaving={
                  upsertMutation.isPending &&
                  upsertMutation.variables?.provider === definition.id
                }
                key={definition.id}
                maskedKey={stored?.maskedKey ?? null}
                onRemove={handleRemove}
                onSave={handleSave}
              />
            );
          })}
        </div>
      )}

      <ApiTokensSection />
    </section>
  );
}
