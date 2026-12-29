import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

export function createDb(url = process.env.DATABASE_URL) {
  if (!url) throw new Error('DATABASE_URL is missing. Run "npm run setup:env" first.');
  return new PrismaClient({ adapter: new PrismaPg({ connectionString: url, max: 5 }) });
}

export type Db = PrismaClient;

const store = globalThis as unknown as { db?: Db };
/** Created on first use, so building the app does not need a database. */
export function getDb(): Db {
  return (store.db ??= createDb());
}
