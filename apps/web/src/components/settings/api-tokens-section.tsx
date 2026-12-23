import {
  API_TOKEN_SCOPES,
  type ApiTokenScope,
  type ApiTokenSummary,
} from "@kiroku/shared/schemas/api-token";
import { Badge } from "@kiroku/ui/components/badge";
import { Button } from "@kiroku/ui/components/button";
import { Input } from "@kiroku/ui/components/input";
import { Label } from "@kiroku/ui/components/label";
import { Skeleton } from "@kiroku/ui/components/skeleton";
import { copyTextToClipboard } from "@kiroku/ui/lib/clipboard";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Copy, KeyRound, Plus, Trash2, Webhook } from "lucide-react";
import { useCallback, useState } from "react";
import { toast } from "sonner";

import { getServerUrl } from "@/lib/runtime-env";
import { orpc } from "@/utils/orpc";

const SCOPE_LABELS: Record<ApiTokenScope, string> = {
  "memos:write": "Create memos & webhooks",
  "memos:read": "Read memos",
  "todos:write": "Create tasks",
};

function formatDateLabel(iso: string | null): string {
  if (!iso) {
    return "Never used";
  }
  try {
    return new Date(iso).toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  } catch {
    return iso;
  }
}

function ScopeToggleButton({
  active,
  onToggle,
  scope,
}: {
  active: boolean;
  onToggle: (scope: ApiTokenScope) => void;
  scope: ApiTokenScope;
}) {
  const handleClick = useCallback(() => {
    onToggle(scope);
  }, [onToggle, scope]);

  return (
    <button
      className={`rounded-lg border px-2.5 py-1.5 text-left text-xs transition-colors ${
        active
          ? "border-primary bg-primary/10 text-foreground"
          : "border-border bg-background text-muted-foreground hover:text-foreground"
      }`}
      onClick={handleClick}
      type="button"
    >
      <span className="font-medium font-mono">{scope}</span>
      <span className="ml-1.5 opacity-80">({SCOPE_LABELS[scope]})</span>
    </button>
  );
}

function TokenListRow({
  isRevoking,
  onRevoke,
  token,
}: {
  isRevoking: boolean;
  onRevoke: (id: string) => void;
  token: ApiTokenSummary;
}) {
  const handleRevoke = useCallback(() => {
    onRevoke(token.id);
  }, [onRevoke, token.id]);

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/80 bg-card/60 px-4 py-3">
      <div className="min-w-0 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <KeyRound className="size-3.5 text-muted-foreground" />
          <span className="font-medium text-foreground text-sm">
            {token.name}
          </span>
          <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground">
            {token.tokenPrefix}…
          </code>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {token.scopes.map((scope) => (
            <Badge key={scope} variant="secondary">
              <span className="font-mono text-[10px]">{scope}</span>
            </Badge>
          ))}
          <span className="text-[11px] text-muted-foreground">
            · Last used: {formatDateLabel(token.lastUsedAt)}
          </span>
        </div>
      </div>

      <Button
        aria-label={`Revoke ${token.name}`}
        disabled={isRevoking}
        onClick={handleRevoke}
        size="sm"
        type="button"
        variant="outline"
      >
        <Trash2 className="size-3.5" />
        Revoke
      </Button>
    </div>
  );
}

export function ApiTokensSection() {
  const queryClient = useQueryClient();
  const serverUrl = getServerUrl();

  const [name, setName] = useState("");
  const [selectedScopes, setSelectedScopes] = useState<ApiTokenScope[]>([
    "memos:write",
  ]);
  const [revealedToken, setRevealedToken] = useState<string | null>(null);
  const [copiedToken, setCopiedToken] = useState(false);

  const tokensQuery = useQuery(orpc.apiTokens.list.queryOptions());

  const invalidateTokens = useCallback(async () => {
    await queryClient.invalidateQueries({
      queryKey: orpc.apiTokens.list.queryKey(),
    });
  }, [queryClient]);

  const createMutation = useMutation({
    ...orpc.apiTokens.create.mutationOptions(),
    onSuccess: async (data) => {
      setName("");
      setRevealedToken(data.token);
      setCopiedToken(false);
      await invalidateTokens();
      toast.success("API token created");
    },
    onError: (error) => {
      toast.error(
        error instanceof Error ? error.message : "Could not create API token"
      );
    },
  });

  const revokeMutation = useMutation({
    ...orpc.apiTokens.revoke.mutationOptions(),
    onSuccess: async () => {
      await invalidateTokens();
      toast.success("API token revoked");
    },
    onError: (error) => {
      toast.error(
        error instanceof Error ? error.message : "Could not revoke API token"
      );
    },
  });

  const handleToggleScope = useCallback((scope: ApiTokenScope) => {
    setSelectedScopes((prev) =>
      prev.includes(scope)
        ? prev.filter((item) => item !== scope)
        : [...prev, scope]
    );
  }, []);

  const handleCreate = useCallback(
    (event: React.FormEvent) => {
      event.preventDefault();
      const trimmed = name.trim();
      if (!trimmed) {
        toast.error("Enter a token name");
        return;
      }
      if (selectedScopes.length === 0) {
        toast.error("Select at least one scope");
        return;
      }
      createMutation.mutate({ name: trimmed, scopes: selectedScopes });
    },
    [createMutation, name, selectedScopes]
  );

  const handleCopyRevealed = useCallback(async () => {
    if (!revealedToken) {
      return;
    }
    try {
      await copyTextToClipboard(revealedToken);
      setCopiedToken(true);
      setTimeout(() => setCopiedToken(false), 1600);
    } catch {
      toast.error("Could not copy token");
    }
  }, [revealedToken]);

  const handleNameChange = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      setName(event.target.value);
    },
    []
  );

  const handleRevoke = useCallback(
    (id: string) => {
      revokeMutation.mutate({ id });
    },
    [revokeMutation]
  );

  const sampleToken = revealedToken ?? "krk_your_token_here";
  const tokens = tokensQuery.data;

  return (
    <section aria-labelledby="api-tokens-heading" className="space-y-5 pt-4">
      <div className="space-y-1">
        <h2
          className="font-heading font-semibold text-foreground text-lg tracking-tight"
          id="api-tokens-heading"
        >
          API Tokens &amp; Webhooks
        </h2>
        <p className="text-muted-foreground text-sm">
          Create scoped personal tokens to capture memos and tasks from Raycast,
          Telegram, iOS Shortcuts, and Android automation.
        </p>
      </div>

      {revealedToken ? (
        <div className="rounded-xl border border-primary/40 bg-primary/5 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-medium text-foreground text-sm">
              Copy your new token now — it will not be shown again.
            </p>
            <Button
              onClick={handleCopyRevealed}
              size="xs"
              type="button"
              variant="secondary"
            >
              {copiedToken ? (
                <>
                  <Check className="size-3.5 text-emerald-500" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="size-3.5" />
                  <span>Copy Token</span>
                </>
              )}
            </Button>
          </div>
          <pre className="mt-2 overflow-x-auto rounded-lg border border-border bg-background px-3 py-2 font-mono text-foreground text-xs">
            {revealedToken}
          </pre>
        </div>
      ) : null}

      <form
        className="space-y-4 rounded-xl border border-border/80 bg-card/60 p-5 shadow-2xs"
        onSubmit={handleCreate}
      >
        <div className="space-y-2">
          <Label htmlFor="api-token-name">Token Name</Label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input
              className="flex-1 text-sm"
              disabled={createMutation.isPending}
              id="api-token-name"
              onChange={handleNameChange}
              placeholder="e.g. Raycast, Telegram Bot, iPhone Shortcut"
              value={name}
            />
            <Button
              disabled={
                createMutation.isPending ||
                !name.trim() ||
                selectedScopes.length === 0
              }
              type="submit"
            >
              <Plus className="size-4" />
              Create Token
            </Button>
          </div>
        </div>

        <div className="space-y-2">
          <span className="font-medium text-foreground text-xs">Scopes</span>
          <div className="flex flex-wrap gap-2">
            {API_TOKEN_SCOPES.map((scope) => (
              <ScopeToggleButton
                active={selectedScopes.includes(scope)}
                key={scope}
                onToggle={handleToggleScope}
                scope={scope}
              />
            ))}
          </div>
        </div>
      </form>

      <div className="space-y-3">
        <h3 className="font-medium text-muted-foreground text-xs uppercase tracking-wider">
          Active Tokens
        </h3>
        {tokens === undefined ? (
          <Skeleton className="h-24 w-full rounded-xl" />
        ) : null}
        {tokens && tokens.length === 0 ? (
          <div className="rounded-xl border border-border/70 border-dashed p-5 text-center text-muted-foreground text-sm">
            No API tokens created yet.
          </div>
        ) : null}
        {tokens && tokens.length > 0 ? (
          <div className="space-y-2.5">
            {tokens.map((token) => (
              <TokenListRow
                isRevoking={revokeMutation.isPending}
                key={token.id}
                onRevoke={handleRevoke}
                token={token}
              />
            ))}
          </div>
        ) : null}
      </div>

      <div className="space-y-3 rounded-xl border border-border/80 bg-card/40 p-4">
        <div className="flex items-center gap-2">
          <Webhook className="size-4 text-primary" />
          <h3 className="font-medium text-foreground text-sm">
            Quick Setup Endpoints
          </h3>
        </div>
        <div className="space-y-2.5 text-xs">
          <div>
            <p className="font-medium text-foreground">
              Raycast / iOS Shortcuts / Android HTTP Shortcuts
            </p>
            <pre className="mt-1 overflow-x-auto rounded-lg border border-border bg-background p-2.5 font-mono text-[11px] text-muted-foreground">
              {`POST ${serverUrl}/api/v1/memos\nAuthorization: Bearer ${sampleToken}\nContent-Type: application/json\n\n{"content": "Quick thought #inbox"}`}
            </pre>
          </div>
          <div>
            <p className="font-medium text-foreground">
              Telegram Bot Webhook (setWebhook URL)
            </p>
            <pre className="mt-1 overflow-x-auto rounded-lg border border-border bg-background p-2.5 font-mono text-[11px] text-muted-foreground">
              {`${serverUrl}/api/webhooks/telegram?token=${sampleToken}`}
            </pre>
          </div>
        </div>
      </div>
    </section>
  );
}
