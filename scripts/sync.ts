/**
 * npm run data:sync   copies blood banks and stock for all of India from e-RaktKosh
 * Run once during setup. After that, each search refreshes the states around it.
 */
import "dotenv/config";
import { createDb } from "@/lib/db";
import { STATE_CODES } from "@/lib/eraktkosh";
import { refreshState } from "@/lib/live-sync";

async function main() {
  const db = createDb();
  try {
    const queue = [...STATE_CODES];
    const results = { done: 0, skipped: 0, failed: 0 };
    // Two at a time, to go easy on a public service.
    await Promise.all([0, 1].map(async () => {
      for (let code = queue.shift(); code !== undefined; code = queue.shift()) results[await refreshState(db, code)]++;
    }));
    const live = { live: true };
    const day = new Date(Date.now() - 86_400_000);
    console.log(`States: ${results.done} updated, ${results.skipped} already fresh, ${results.failed} failed`);
    console.log(`Blood banks: ${await db.bloodBank.count({ where: live })}, of which ${await db.bloodBank.count({ where: { ...live, stockReportedAt: { gte: day } } })} reported stock in the last 24 hours`);
    console.log(`Approximate locations: ${await db.bloodBank.count({ where: { ...live, locationSource: { not: "DIRECTORY" } } })}`);
    // Not an error: the site still works, and tries again when people search.
    if (results.failed) console.log("Some states failed because e-RaktKosh did not answer. Run this again later.");
  } finally {
    await db.$disconnect();
  }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
