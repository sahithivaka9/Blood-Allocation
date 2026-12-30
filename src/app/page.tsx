import { BloodFinder } from "@/components/BloodFinder";
import { requireUser } from "@/lib/auth";
import { config } from "@/lib/config";

export const dynamic = "force-dynamic";

export default async function Home() {
  return <BloodFinder userEmail={(await requireUser())?.email ?? null} maxUnits={config.maxUnits} lockHours={config.lockHours} />;
}
