import { after } from "next/server";
import { BloodFinder } from "@/components/BloodFinder";
import { requireUser } from "@/lib/auth";
import { cleanUp } from "@/lib/cleanup";
import { config } from "@/lib/config";
import { getDb } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function Home() {
  const user = await requireUser();
  after(cleanUp);
  const day = new Date(new Date().getTime() - 86_400_000);
  const [banks, today] = await Promise.all([
    getDb().bloodBank.count({ where: { live: true } }),
    getDb().bloodBank.count({ where: { live: true, stockReportedAt: { gte: day } } }),
  ]);
  return <BloodFinder userEmail={user?.email ?? null} maxUnits={config.maxUnits} lockHours={config.lockHours} callAfterMinutes={config.callAfterMinutes} stats={{ banks, today }} />;
}
