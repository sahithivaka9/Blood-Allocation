import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  // Empty during "npm install", before .env exists. Generating the client does not need it.
  datasource: { url: process.env.DATABASE_URL ?? "" },
});
