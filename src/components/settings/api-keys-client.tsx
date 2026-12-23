"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, KeyRound, Loader2, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

interface ApiKeyItem {
  id: string;
  name: string;
  keyPrefix: string;
  lastUsedAt: string | null;
  createdAt: string;
}

export function ApiKeysClient({ enabled }: { enabled: boolean }) {
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [revealedKey, setRevealedKey] = useState<string | null>(null);

  const keysQuery = useQuery<{ apiKeys: ApiKeyItem[] }>({
    queryKey: ["api-keys"],
    enabled,
    queryFn: async () => {
      const res = await fetch("/api/api-keys");
      const json = (await res.json()) as { apiKeys?: ApiKeyItem[]; error?: string };
      if (!res.ok) throw new Error(json.error || "Failed to load API keys.");
      return { apiKeys: json.apiKeys ?? [] };
    },
  });

  const createMutation = useMutation({
    mutationFn: async (keyName: string) => {
      const res = await fetch("/api/api-keys", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: keyName }),
      });
      const json = (await res.json()) as { secretKey?: string; error?: string };
      if (!res.ok || !json.secretKey) {
        throw new Error(json.error || "Could not create API key.");
      }
      return json.secretKey;
    },
    onSuccess: (secretKey) => {
      setName("");
      setRevealedKey(secretKey);
      toast.success("API key created — copy it now (shown only once)");
      void queryClient.invalidateQueries({ queryKey: ["api-keys"] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Create failed."),
  });

  const revokeMutation = useMutation({
    mutationFn: async (keyId: string) => {
      const res = await fetch(`/api/api-keys/${keyId}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Failed to revoke API key.");
    },
    onSuccess: () => {
      toast.info("API key revoked");
      void queryClient.invalidateQueries({ queryKey: ["api-keys"] });
    },
  });

  if (!enabled) {
    return (
      <div className="studio-card rounded-2xl p-5 text-xs text-[#71717a]">
        Configure Clerk & DATABASE_URL to manage workspace API keys.
      </div>
    );
  }

  return (
    <div className="studio-card space-y-4 rounded-2xl p-5">
      <div className="flex items-center gap-2">
        <KeyRound className="h-4 w-4 text-[#60a5fa]" />
        <div>
          <h3 className="text-sm font-semibold text-[#f4f4f5]">Workspace API Keys</h3>
          <p className="text-xs text-[#71717a]">
            Stored as SHA-256 hash (+ optional AES-256-GCM encryption via ENCRYPTION_KEY).
          </p>
        </div>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim().length < 2) return;
          createMutation.mutate(name.trim());
        }}
        className="flex flex-col gap-2 sm:flex-row"
      >
        <Input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="CI automation key"
          className="flex-1 text-xs"
        />
        <Button
          type="submit"
          size="sm"
          disabled={name.trim().length < 2 || createMutation.isPending}
        >
          {createMutation.isPending ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Plus className="h-3.5 w-3.5" />
          )}
          Generate Key
        </Button>
      </form>

      {revealedKey && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-[#10b981]/30 bg-[#10b981]/[0.08] p-3">
          <code className="truncate font-mono text-xs text-[#6ee7b7]">
            {revealedKey}
          </code>
          <Button
            variant="secondary"
            size="sm"
            onClick={async () => {
              await navigator.clipboard.writeText(revealedKey);
              toast.success("Copied to clipboard");
            }}
          >
            <Copy className="h-3 w-3" />
            Copy
          </Button>
        </div>
      )}

      <div className="divide-y divide-white/[0.06]">
        {(keysQuery.data?.apiKeys ?? []).length === 0 ? (
          <p className="py-4 text-center text-xs text-[#71717a]">
            No active API keys.
          </p>
        ) : (
          (keysQuery.data?.apiKeys ?? []).map((key) => (
            <div key={key.id} className="flex items-center justify-between py-2.5 text-xs">
              <div>
                <p className="font-medium text-[#f4f4f5]">{key.name}</p>
                <p className="font-mono text-[11px] text-[#71717a]">
                  {key.keyPrefix}… · created {new Date(key.createdAt).toLocaleDateString()}
                </p>
              </div>
              <button
                type="button"
                onClick={() => revokeMutation.mutate(key.id)}
                className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[#71717a] hover:bg-[#ef4444]/15 hover:text-[#fca5a5] cursor-pointer"
                aria-label={`Revoke ${key.name}`}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
