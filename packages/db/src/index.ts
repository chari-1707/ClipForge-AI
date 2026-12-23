import { PrismaNeon } from "@prisma/adapter-neon";
import { PrismaClient } from "./generated/client/client";

const globalForPrisma = globalThis as unknown as {
  prismaNeon: PrismaClient | undefined;
};

export function createNeonPrismaClient(connectionString: string): PrismaClient {
  const adapter = new PrismaNeon({ connectionString });
  return new PrismaClient({ adapter });
}

export function getDb(): PrismaClient {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL is not configured.");
  }

  if (!globalForPrisma.prismaNeon) {
    globalForPrisma.prismaNeon = createNeonPrismaClient(connectionString);
  }

  return globalForPrisma.prismaNeon;
}

export function isDatabaseConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL && process.env.DATABASE_URL.trim().length > 0);
}

export * from "./generated/client/client";
