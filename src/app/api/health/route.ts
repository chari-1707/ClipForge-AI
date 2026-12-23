import { NextResponse } from "next/server";
import { getDb, isDatabaseConfigured } from "@clipforge/db";
import { getServiceReadiness } from "@/config/env";
import { logger } from "@/lib/logger";

export const dynamic = "force-dynamic";

export async function GET() {
  const services = getServiceReadiness();
  let dbReachable: boolean | null = null;

  if (isDatabaseConfigured()) {
    try {
      await getDb().$queryRaw`SELECT 1`;
      dbReachable = true;
    } catch (error) {
      dbReachable = false;
      logger.warn("Database health check failed", {
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  const healthy = dbReachable !== false;

  return NextResponse.json(
    {
      status: healthy ? "ok" : "degraded",
      service: "clipforge-web",
      timestamp: new Date().toISOString(),
      databaseReachable: dbReachable,
      services,
    },
    { status: healthy ? 200 : 503 }
  );
}
