import { auth, currentUser } from "@clerk/nextjs/server";
import { getDb, isDatabaseConfigured, type WorkspaceRole } from "@clipforge/db";
import { PLAN_LIMITS, slugifyWorkspaceName } from "@clipforge/shared";
import { isClerkConfigured } from "@/config/env";
import { forbidden, serviceUnavailable, unauthorized } from "@/lib/errors";
import { randomBytes } from "node:crypto";

export interface AuthenticatedContext {
  user: {
    id: string;
    clerkUserId: string;
    email: string;
    name: string | null;
    avatarUrl: string | null;
  };
  workspace: {
    id: string;
    name: string;
    slug: string;
    isPersonal: boolean;
    planTier: "FREE" | "PRO" | "BUSINESS";
    creditBalance: number;
    monthlyCreditCap: number;
    storageUsedBytes: bigint;
    processingSeconds: number;
    role: WorkspaceRole;
  };
}

const ROLE_WEIGHT: Record<WorkspaceRole, number> = {
  MEMBER: 1,
  ADMIN: 2,
  OWNER: 3,
};

export function hasRequiredRole(
  userRole: WorkspaceRole,
  requiredRole: WorkspaceRole
): boolean {
  return ROLE_WEIGHT[userRole] >= ROLE_WEIGHT[requiredRole];
}

export function assertRole(userRole: WorkspaceRole, requiredRole: WorkspaceRole): void {
  if (!hasRequiredRole(userRole, requiredRole)) {
    throw forbidden(`This action requires ${requiredRole} permissions.`);
  }
}

export async function upsertUserWithPersonalWorkspace(input: {
  clerkUserId: string;
  email: string;
  name: string | null;
  avatarUrl: string | null;
}): Promise<AuthenticatedContext> {
  const db = getDb();

  const user = await db.user.upsert({
    where: { clerkUserId: input.clerkUserId },
    create: {
      clerkUserId: input.clerkUserId,
      email: input.email,
      name: input.name,
      avatarUrl: input.avatarUrl,
    },
    update: {
      email: input.email,
      name: input.name,
      avatarUrl: input.avatarUrl,
    },
  });

  let membership = await db.workspaceMember.findFirst({
    where: { userId: user.id },
    orderBy: [{ workspace: { isPersonal: "desc" } }, { createdAt: "asc" }],
    include: { workspace: true },
  });

  if (!membership) {
    const baseName = input.name?.split(" ")[0] || input.email.split("@")[0] || "Personal";
    const suffix = randomBytes(3).toString("hex");
    const slug = `${slugifyWorkspaceName(baseName) || "studio"}-${suffix}`;
    const freePlan = PLAN_LIMITS.FREE;

    const createdWorkspace = await db.$transaction(async (tx) => {
      const ws = await tx.workspace.create({
        data: {
          name: `${baseName}'s Studio`,
          slug,
          isPersonal: true,
          planTier: "FREE",
          creditBalance: freePlan.monthlyCredits,
          monthlyCreditCap: freePlan.monthlyCredits,
        },
      });

      const member = await tx.workspaceMember.create({
        data: {
          workspaceId: ws.id,
          userId: user.id,
          role: "OWNER",
        },
        include: { workspace: true },
      });

      await tx.subscription.create({
        data: {
          workspaceId: ws.id,
          planTier: "FREE",
          status: "ACTIVE",
        },
      });

      return member;
    });

    membership = createdWorkspace;
  }

  return {
    user: {
      id: user.id,
      clerkUserId: user.clerkUserId,
      email: user.email,
      name: user.name,
      avatarUrl: user.avatarUrl,
    },
    workspace: {
      id: membership.workspace.id,
      name: membership.workspace.name,
      slug: membership.workspace.slug,
      isPersonal: membership.workspace.isPersonal,
      planTier: membership.workspace.planTier,
      creditBalance: membership.workspace.creditBalance,
      monthlyCreditCap: membership.workspace.monthlyCreditCap,
      storageUsedBytes: membership.workspace.storageUsedBytes,
      processingSeconds: membership.workspace.processingSeconds,
      role: membership.role,
    },
  };
}

export async function requireAuthenticatedContext(): Promise<AuthenticatedContext> {
  if (!isClerkConfigured()) {
    throw serviceUnavailable("Clerk authentication is not configured in environment variables.");
  }
  if (!isDatabaseConfigured()) {
    throw serviceUnavailable("Database connection (DATABASE_URL) is not configured.");
  }

  const { userId } = await auth();
  if (!userId) {
    throw unauthorized();
  }

  const clerkProfile = await currentUser();
  const primaryEmail =
    clerkProfile?.emailAddresses.find(
      (e) => e.id === clerkProfile.primaryEmailAddressId
    )?.emailAddress ??
    clerkProfile?.emailAddresses[0]?.emailAddress;

  if (!primaryEmail) {
    throw unauthorized("Authenticated account does not have a verified email address.");
  }

  const fullName = [clerkProfile?.firstName, clerkProfile?.lastName]
    .filter(Boolean)
    .join(" ")
    .trim();

  return upsertUserWithPersonalWorkspace({
    clerkUserId: userId,
    email: primaryEmail,
    name: fullName.length > 0 ? fullName : clerkProfile?.username ?? null,
    avatarUrl: clerkProfile?.imageUrl ?? null,
  });
}

export async function requireWorkspaceAccess(
  workspaceId: string,
  requiredRole: WorkspaceRole = "MEMBER"
): Promise<AuthenticatedContext> {
  const ctx = await requireAuthenticatedContext();
  const db = getDb();

  const membership = await db.workspaceMember.findUnique({
    where: {
      workspaceId_userId: {
        workspaceId,
        userId: ctx.user.id,
      },
    },
    include: { workspace: true },
  });

  if (!membership) {
    throw forbidden("You do not have access to this workspace.");
  }

  assertRole(membership.role, requiredRole);

  return {
    user: ctx.user,
    workspace: {
      id: membership.workspace.id,
      name: membership.workspace.name,
      slug: membership.workspace.slug,
      isPersonal: membership.workspace.isPersonal,
      planTier: membership.workspace.planTier,
      creditBalance: membership.workspace.creditBalance,
      monthlyCreditCap: membership.workspace.monthlyCreditCap,
      storageUsedBytes: membership.workspace.storageUsedBytes,
      processingSeconds: membership.workspace.processingSeconds,
      role: membership.role,
    },
  };
}
