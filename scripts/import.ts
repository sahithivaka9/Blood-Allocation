/**
 * npm run data:import
 * Loads the 2018 directory (data/blood_banks.csv), used only to look up cities and PIN codes.
 * Current blood banks and stock come from e-RaktKosh: see scripts/sync.ts. Safe to run again.
 */
import "dotenv/config";
import { readFileSync, writeFileSync } from "node:fs";
import { parse } from "csv-parse/sync";
import { createDb } from "@/lib/db";
import { cleanBanks, type Issue, type Row } from "@/lib/import-clean";

const read = (file: string): Row[] =>
  parse(readFileSync(`data/${file}`), { columns: true, bom: true, trim: true, skip_empty_lines: true });

async function main() {
  const bankRows = read("blood_banks.csv");
  const { banks, issues } = cleanBanks(bankRows);

  const db = createDb();
  try {
    await db.$transaction(async (tx) => {
      await tx.$executeRaw`
        INSERT INTO "BloodBank" ("sourceId", name, address, city, district, state, pincode, phone, helpline,
          category, "openingHours", latitude, longitude, "locationSource")
        SELECT "sourceId", name, address, city, district, state, pincode, phone, helpline,
          category, "openingHours", latitude, longitude, "locationSource"::"LocationSource"
        FROM jsonb_to_recordset(${JSON.stringify(banks)}::jsonb) AS r("sourceId" text, name text, address text,
          city text, district text, state text, pincode text, phone text, helpline text, category text,
          "openingHours" text, latitude float8, longitude float8, "locationSource" text)
        ON CONFLICT ("sourceId") DO UPDATE SET name = EXCLUDED.name, address = EXCLUDED.address,
          city = EXCLUDED.city, district = EXCLUDED.district, state = EXCLUDED.state, pincode = EXCLUDED.pincode,
          phone = EXCLUDED.phone, helpline = EXCLUDED.helpline, category = EXCLUDED.category,
          "openingHours" = EXCLUDED."openingHours", latitude = EXCLUDED.latitude, longitude = EXCLUDED.longitude,
          "locationSource" = EXCLUDED."locationSource"`;
    }, { timeout: 120_000, maxWait: 10_000 });
  } finally {
    await db.$disconnect();
  }
  report(bankRows.length, banks.length, issues);
}

function report(bankTotal: number, banks: number, issues: Issue[]) {
  console.log(`2018 directory: read ${bankTotal}, imported ${banks}, skipped ${bankTotal - banks}`);
  const totals = new Map<string, number>();
  for (const i of issues) {
    const key = `${i.action.padEnd(8)} ${i.file}: ${i.reason.replace(/\d+ km/, "too far")}`;
    totals.set(key, (totals.get(key) ?? 0) + 1);
  }
  for (const [key, n] of [...totals].sort((a, b) => b[1] - a[1])) console.log(`${String(n).padStart(6)}  ${key}`);
  const quote = (v: unknown) => `"${String(v).replaceAll('"', '""')}"`;
  writeFileSync("data/import-report.csv", ["file,line,source_id,action,reason",
    ...issues.map((i) => [i.file, i.line, i.id, i.action, i.reason].map(quote).join(","))].join("\n") + "\n");
  console.log("Every skipped or changed row is listed in data/import-report.csv");
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
