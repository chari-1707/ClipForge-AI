import { Layers } from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import { Badge } from "@/components/ui/badge";

export default function WorkspacesPage() {
  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-[#71717a]">
            Multi-Tenancy
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-[-0.03em] text-[#f4f4f5]">
            Workspaces
          </h1>
        </div>
        <Badge variant="outline" className="font-mono">
          API Ready · UI in M9
        </Badge>
      </div>

      <EmptyState
        icon={<Layers className="h-5 w-5" />}
        title="Workspace management"
        description="Your personal workspace is created automatically on first sign-in, and the /api/workspaces endpoint supports listing and creating team workspaces with RBAC roles."
        className="py-20"
      />
    </div>
  );
}
