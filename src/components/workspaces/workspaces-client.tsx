"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Layers,
  Loader2,
  Plus,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { formatBytes } from "@clipforge/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmptyState } from "@/components/shared/empty-state";
import { cn } from "@/lib/utils";

interface WorkspaceItem {
  id: string;
  name: string;
  slug: string;
  isPersonal: boolean;
  planTier: string;
  role: string;
  creditBalance: number;
  monthlyCreditCap: number;
  storageUsedBytes: number;
  videoCount: number;
  memberCount: number;
}

interface MemberItem {
  id: string;
  role: string;
  userId: string;
  email: string;
  name: string | null;
  createdAt: string;
}

export function WorkspacesClient({ enabled }: { enabled: boolean }) {
  const queryClient = useQueryClient();
  const [newName, setNewName] = useState("");
  const [selectedWsId, setSelectedWsId] = useState<string | null>(null);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<"MEMBER" | "ADMIN">("MEMBER");

  const wsQuery = useQuery<{ workspaces: WorkspaceItem[] }>({
    queryKey: ["workspaces"],
    enabled,
    queryFn: async () => {
      const res = await fetch("/api/workspaces");
      const json = (await res.json()) as {
        workspaces?: WorkspaceItem[];
        error?: string;
      };
      if (!res.ok) throw new Error(json.error || "Failed to load workspaces.");
      return { workspaces: json.workspaces ?? [] };
    },
  });

  const workspaces = wsQuery.data?.workspaces ?? [];
  const activeWs =
    workspaces.find((w) => w.id === selectedWsId) ?? workspaces[0] ?? null;

  const membersQuery = useQuery<{ members: MemberItem[] }>({
    queryKey: ["workspace-members", activeWs?.id],
    enabled: enabled && Boolean(activeWs?.id),
    queryFn: async () => {
      const res = await fetch(`/api/workspaces/${activeWs!.id}/members`);
      const json = (await res.json()) as {
        members?: MemberItem[];
        error?: string;
      };
      if (!res.ok) throw new Error(json.error || "Failed to load members.");
      return { members: json.members ?? [] };
    },
  });

  const createWsMutation = useMutation({
    mutationFn: async (name: string) => {
      const res = await fetch("/api/workspaces", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(json.error || "Failed to create workspace.");
    },
    onSuccess: () => {
      setNewName("");
      toast.success("Workspace created");
      void queryClient.invalidateQueries({ queryKey: ["workspaces"] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Create failed."),
  });

  const addMemberMutation = useMutation({
    mutationFn: async () => {
      if (!activeWs) throw new Error("Select a workspace first.");
      const res = await fetch(`/api/workspaces/${activeWs.id}/members`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: inviteEmail.trim(), role: inviteRole }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(json.error || "Could not add member.");
    },
    onSuccess: () => {
      setInviteEmail("");
      toast.success("Member added to workspace");
      void queryClient.invalidateQueries({ queryKey: ["workspace-members", activeWs?.id] });
      void queryClient.invalidateQueries({ queryKey: ["workspaces"] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Invite failed."),
  });

  const removeMemberMutation = useMutation({
    mutationFn: async (memberId: string) => {
      if (!activeWs) return;
      const res = await fetch(
        `/api/workspaces/${activeWs.id}/members/${memberId}`,
        { method: "DELETE" }
      );
      const json = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(json.error || "Could not remove member.");
    },
    onSuccess: () => {
      toast.info("Member removed");
      void queryClient.invalidateQueries({ queryKey: ["workspace-members", activeWs?.id] });
      void queryClient.invalidateQueries({ queryKey: ["workspaces"] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Remove failed."),
  });

  if (!enabled) {
    return (
      <EmptyState
        icon={<Layers className="h-5 w-5" />}
        title="Connect Clerk & Neon to manage workspaces"
        description="Configure authentication and DATABASE_URL in .env to create team workspaces and manage RBAC members."
        className="py-16"
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Create Workspace */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (newName.trim().length < 2) return;
          createWsMutation.mutate(newName.trim());
        }}
        className="studio-card flex flex-col gap-3 rounded-2xl p-5 sm:flex-row sm:items-center"
      >
        <Input
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          placeholder="New team workspace name…"
          className="flex-1"
        />
        <Button
          type="submit"
          size="sm"
          disabled={newName.trim().length < 2 || createWsMutation.isPending}
        >
          {createWsMutation.isPending ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Plus className="h-3.5 w-3.5" />
          )}
          Create Workspace
        </Button>
      </form>

      <div className="grid gap-5 lg:grid-cols-12">
        {/* Workspace List */}
        <div className="space-y-3 lg:col-span-5">
          {workspaces.map((ws) => {
            const active = activeWs?.id === ws.id;
            return (
              <button
                key={ws.id}
                type="button"
                onClick={() => setSelectedWsId(ws.id)}
                className={cn(
                  "studio-card block w-full rounded-xl p-4 text-left transition-all cursor-pointer",
                  active ? "border-[#3b82f6]/50 bg-[#10131d]" : "hover:border-white/[0.15]"
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-sm font-semibold text-[#f4f4f5]">
                    {ws.name}
                  </span>
                  <Badge variant={ws.role === "OWNER" ? "accent" : "neutral"}>
                    {ws.role}
                  </Badge>
                </div>
                <p className="mt-1 font-mono text-[10px] text-[#71717a]">
                  /{ws.slug} · {ws.planTier} PLAN
                </p>
                <div className="mt-3 flex flex-wrap gap-3 font-mono text-[11px] tabular-nums text-[#a1a1aa]">
                  <span>{ws.videoCount} videos</span>
                  <span>{ws.memberCount} members</span>
                  <span>{formatBytes(ws.storageUsedBytes)}</span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Members RBAC Panel */}
        <div className="studio-card rounded-2xl p-5 lg:col-span-7">
          {!activeWs ? (
            <EmptyState
              icon={<Users className="h-5 w-5" />}
              title="No workspace selected"
              description="Create a workspace to manage team membership and permissions."
            />
          ) : (
            <div className="space-y-5">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-semibold text-[#f4f4f5]">
                    {activeWs.name} — Members
                  </h2>
                  <p className="mt-0.5 text-xs text-[#71717a]">
                    OWNER and ADMIN roles can invite or remove members and manage API keys.
                  </p>
                </div>
                <Badge variant="outline" className="font-mono">
                  {activeWs.creditBalance} / {activeWs.monthlyCreditCap} cr
                </Badge>
              </div>

              {(activeWs.role === "OWNER" || activeWs.role === "ADMIN") && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!inviteEmail.trim()) return;
                    addMemberMutation.mutate();
                  }}
                  className="flex flex-col gap-2 sm:flex-row"
                >
                  <Input
                    type="email"
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                    placeholder="teammate@example.com"
                    className="flex-1 text-xs"
                  />
                  <select
                    value={inviteRole}
                    onChange={(e) =>
                      setInviteRole(e.target.value as "MEMBER" | "ADMIN")
                    }
                    className="h-9 rounded-lg border border-white/[0.1] bg-[#0a0a0e] px-2.5 text-xs text-[#f4f4f5]"
                  >
                    <option value="MEMBER">MEMBER</option>
                    <option value="ADMIN">ADMIN</option>
                  </select>
                  <Button
                    type="submit"
                    size="sm"
                    variant="secondary"
                    disabled={addMemberMutation.isPending}
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    Add
                  </Button>
                </form>
              )}

              <div className="divide-y divide-white/[0.06]">
                {(membersQuery.data?.members ?? []).map((member) => (
                  <div
                    key={member.id}
                    className="flex items-center justify-between gap-3 py-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium text-[#f4f4f5]">
                        {member.name || member.email}
                      </p>
                      <p className="truncate font-mono text-[11px] text-[#71717a]">
                        {member.email}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant={member.role === "OWNER" ? "accent" : "neutral"}>
                        {member.role}
                      </Badge>
                      {(activeWs.role === "OWNER" || activeWs.role === "ADMIN") && (
                        <button
                          type="button"
                          onClick={() => removeMemberMutation.mutate(member.id)}
                          className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[#71717a] hover:bg-[#ef4444]/15 hover:text-[#fca5a5] cursor-pointer"
                          aria-label={`Remove ${member.email}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
