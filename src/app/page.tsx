import { BloodFinder } from "@/components/BloodFinder";
import { currentUser } from "@/lib/auth";
import { config } from "@/lib/config";

export const dynamic = "force-dynamic";

export default async function Home() {
  return <BloodFinder userEmail={(await currentUser())?.email ?? null} maxUnits={config.maxUnits} lockHours={config.lockHours} />;
}
