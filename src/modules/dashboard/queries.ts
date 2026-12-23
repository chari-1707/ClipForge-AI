import { getDb, isDatabaseConfigured } from "@clipforge/db";
import { ACTIVE_JOB_STATUSES } from "@clipforge/shared";
import { isClerkConfigured } from "@/config/env";
import { requireAuthenticatedContext } from "@/modules/auth/session";

export interface DashboardSnapshot {
  configured: {
    clerk: boolean;
    database: boolean;
  };
  authenticated: boolean;
  user: {
    name: string;
    email: string;
    avatarUrl: string | null;
  } | null;
  workspace: {
    id: string;
    name: string;
    planTier: string;
    creditBalance: number;
    monthlyCreditCap: number;
    role: string;
  } | null;
  stats: {
    totalVideos: number;
    processedVideos: number;
    storageUsedBytes: number;
    processingMinutes: number;
    activeJobs: number;
  };
  recentVideos: Array<{
    id: string;
    title: string;
    status: string;
    durationSeconds: number;
    fileSizeBytes: number;
    width: number | null;
    height: number | null;
    createdAt: string;
  }>;
  recentJobs: Array<{
    id: string;
    videoId: string;
    videoTitle: string;
    type: string;
    status: string;
    progress: number;
    stageLabel: string | null;
    createdAt: string;
  }>;
  recentActivity: Array<{
    id: string;
    metric: string;
    quantity: number;
    creditsCharged: number;
    createdAt: string;
  }>;
}

const EMPTY_SNAPSHOT = (clerk: boolean, database: boolean): DashboardSnapshot => ({
  configured: { clerk, database },
  authenticated: false,
  user: null,
  workspace: null,
  stats: {
    totalVideos: 0,
    processedVideos: 0,
    storageUsedBytes: 0,
    processingMinutes: 0,
    activeJobs: 0,
  },
  recentVideos: [],
  recentJobs: [],
  recentActivity: [],
});

export async function getDashboardSnapshot(): Promise<DashboardSnapshot> {
  const clerk = isClerkConfigured();
  const database = isDatabaseConfigured();

  if (!clerk || !database) {
    return EMPTY_SNAPSHOT(clerk, database);
  }

  let ctx;
  try {
    ctx = await requireAuthenticatedContext();
  } catch {
    return EMPTY_SNAPSHOT(clerk, database);
  }

  const db = getDb();
  const workspaceId = ctx.workspace.id;

  const [
    totalVideos,
    processedVideos,
    activeJobs,
    recentVideos,
    recentJobs,
    recentUsage,
  ] = await Promise.all([
    db.video.count({ where: { workspaceId } }),
    db.video.count({ where: { workspaceId, status: "READY" } }),
    db.processingJob.count({
      where: {
        workspaceId,
        status: { in: [...ACTIVE_JOB_STATUSES] },
      },
    }),
    db.video.findMany({
      where: { workspaceId },
      orderBy: { createdAt: "desc" },
      take: 6,
      select: {
        id: true,
        title: true,
        status: true,
        durationSeconds: true,
        fileSizeBytes: true,
        width: true,
        height: true,
        createdAt: true,
      },
    }),
    db.processingJob.findMany({
      where: { workspaceId },
      orderBy: { createdAt: "desc" },
      take: 6,
      select: {
        id: true,
        videoId: true,
        type: true,
        status: true,
        progress: true,
        stageLabel: true,
        createdAt: true,
        video: { select: { title: true } },
      },
    }),
    db.usageRecord.findMany({
      where: { workspaceId },
      orderBy: { createdAt: "desc" },
      take: 6,
      select: {
        id: true,
        metric: true,
        quantity: true,
        creditsCharged: true,
        createdAt: true,
      },
    }),
  ]);

  return {
    configured: { clerk: true, database: true },
    authenticated: true,
    user: {
      name: ctx.user.name ?? ctx.user.email.split("@")[0] ?? "Creator",
      email: ctx.user.email,
      avatarUrl: ctx.user.avatarUrl,
    },
    workspace: {
      id: ctx.workspace.id,
      name: ctx.workspace.name,
      planTier: ctx.workspace.planTier,
      creditBalance: ctx.workspace.creditBalance,
      monthlyCreditCap: ctx.workspace.monthlyCreditCap,
      role: ctx.workspace.role,
    },
    stats: {
      totalVideos,
      processedVideos,
      storageUsedBytes: Number(ctx.workspace.storageUsedBytes),
      processingMinutes: Math.round((ctx.workspace.processingSeconds / 60) * 10) / 10,
      activeJobs,
    },
    recentVideos: recentVideos.map((v) => ({
      ...v,
      fileSizeBytes: Number(v.fileSizeBytes),
      createdAt: v.createdAt.toISOString(),
    })),
    recentJobs: recentJobs.map((j) => ({
      id: j.id,
      videoId: j.videoId,
      videoTitle: j.video.title,
      type: j.type,
      status: j.status,
      progress: j.progress,
      stageLabel: j.stageLabel,
      createdAt: j.createdAt.toISOString(),
    })),
    recentActivity: recentUsage.map((u) => ({
      ...u,
      createdAt: u.createdAt.toISOString(),
    })),
  };
}
