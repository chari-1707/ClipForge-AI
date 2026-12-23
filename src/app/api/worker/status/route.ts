import { NextResponse } from "next/server";
import { getWorkerHeartbeat } from "@/lib/redis";

export const dynamic = "force-dynamic";

export async function GET() {
  const status = await getWorkerHeartbeat();
  return NextResponse.json(status);
}
