/**
 * Imports data/blood_banks.csv and data/sample_stock.csv. Safe to run again:
 * blood banks are updated, and existing stock is kept.
 *   npm run data:import               add missing stock only
 *   npm run data:import reset-stock   also reset stock to the sample values
 */
import "dotenv/config";
import { readFileSync, writeFileSync } from "node:fs";
import { parse } from "csv-parse/sync";
import { createDb } from "@/lib/db";
import { cleanBanks, cleanStock, type Issue, type Row } from "@/lib/import-clean";

const read = (file: string): Row[] =>
  parse(readFileSync(`data/${file}`), { columns: true, bom: true, trim: true, skip_empty_lines: true });

async function main() {
  const mode = process.argv[2];
  if (mode && mode !== "reset-stock") throw new Error(`Unknown option "${mode}". Did you mean reset-stock?`);

  const bankRows = read("blood_banks.csv");
  const stockRows = read("sample_stock.csv");
  const { banks, issues: bankIssues } = cleanBanks(bankRows);
  const { stock, issues: stockIssues } = cleanStock(stockRows, new Set(banks.map((b) => b.sourceId)));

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
      const added = await tx.$executeRaw`
        INSERT INTO "Stock" ("bloodBankId", "bloodGroup", component, "unitsOnHand", "updatedAt")
        SELECT b.id, r."bloodGroup", r.component::"Component", r.units, now()
        FROM jsonb_to_recordset(${JSON.stringify(stock)}::jsonb)
          AS r("sourceId" text, "bloodGroup" text, component text, units int)
        JOIN "BloodBank" b ON b."sourceId" = r."sourceId"
        ON CONFLICT ("bloodBankId", component, "bloodGroup") DO NOTHING`;
      console.log(`New stock rows added: ${added}`);
      if (mode === "reset-stock") {
        // Lock first, then never go below the units people have already reserved.
        await tx.$executeRaw`SELECT id FROM "Stock" ORDER BY id FOR UPDATE`;
        const reset = await tx.$executeRaw`
          UPDATE "Stock" s SET "updatedAt" = now(), "unitsOnHand" = GREATEST(r.units, COALESCE((
            SELECT sum(x.units)::int FROM "Reservation" x WHERE x."stockId" = s.id
              AND (x.status = 'CONFIRMED' OR (x.status = 'PENDING' AND x."expiresAt" > now()))), 0))
          FROM jsonb_to_recordset(${JSON.stringify(stock)}::jsonb)
            AS r("sourceId" text, "bloodGroup" text, component text, units int)
          JOIN "BloodBank" b ON b."sourceId" = r."sourceId"
          WHERE s."bloodBankId" = b.id AND s.component = r.component::"Component" AND s."bloodGroup" = r."bloodGroup"`;
        console.log(`Stock rows reset to sample values: ${reset}`);
      }
    }, { timeout: 120_000, maxWait: 10_000 });
    console.log(`In the database now: ${await db.bloodBank.count()} blood banks, ${await db.stock.count()} stock rows`);
  } finally {
    await db.$disconnect();
  }
  report(bankRows.length, banks.length, stockRows.length, stock.length, [...bankIssues, ...stockIssues]);
}

function report(bankTotal: number, banks: number, stockTotal: number, stock: number, issues: Issue[]) {
  console.log(`\nBlood banks: read ${bankTotal}, imported ${banks}, skipped ${bankTotal - banks}`);
  console.log(`Stock rows:  read ${stockTotal}, usable ${stock}, skipped ${stockTotal - stock}`);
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
