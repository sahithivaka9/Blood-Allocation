import { BloodFinder } from "@/components/BloodFinder";
import { config } from "@/lib/config";

export const dynamic = "force-dynamic";

export default function Home() {
  return <BloodFinder maxUnits={config.maxUnits} lockHours={config.lockHours} />;
}
