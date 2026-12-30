/**
 * npm run staff find <text>          list blood banks matching a name or city
 * npm run staff create <id> <email>  create a login, or give it a new password
 * npm run staff authority <email>    create a login that reviews requests for every blood bank
 */
import "dotenv/config";
import { randomBytes } from "node:crypto";
import { hash } from "bcryptjs";
import { z } from "zod";
import { createDb } from "@/lib/db";

async function main() {
  const [command, ...args] = process.argv.slice(2);
  const db = createDb();
  try {
    if (command === "find" && args.length) {
      const contains = { contains: args.join(" "), mode: "insensitive" as const };
      const banks = await db.bloodBank.findMany({ where: { live: true, OR: [{ name: contains }, { city: contains }] }, take: 30, orderBy: { name: "asc" } });
      for (const b of banks) console.log(`${b.sourceId.padEnd(12)}  ${b.name} (${b.city}, ${b.state})`);
      if (!banks.length) console.log("No blood banks found.");
    } else if (command === "create" && args.length === 2) {
      const email = z.email("Not a valid email address").parse(args[1]).toLowerCase();
      const bank = await db.bloodBank.findUnique({ where: { sourceId: args[0] } });
      if (!bank) throw new Error(`No blood bank has the id ${args[0]}. Use "npm run staff find <city>" to look it up.`);
      const password = randomBytes(12).toString("base64url");
      const data = { role: "BANK" as const, bloodBankId: bank.id, passwordHash: await hash(password, 12) };
      await db.staffUser.upsert({ where: { email }, create: { email, ...data }, update: data });
      console.log(`Blood bank: ${bank.name}, ${bank.city}\nEmail:      ${email}\nPassword:   ${password}\nSave the password now. It is not shown again.`);
    } else if (command === "authority" && args.length === 1) {
      const email = z.email("Not a valid email address").parse(args[0]).toLowerCase();
      const password = randomBytes(12).toString("base64url");
      const data = { role: "AUTHORITY" as const, bloodBankId: null, passwordHash: await hash(password, 12) };
      await db.staffUser.upsert({ where: { email }, create: { email, ...data }, update: data });
      console.log(`Authority: can see and answer requests for every blood bank, including patient names and phone numbers.\nEmail:     ${email}\nPassword:  ${password}\nSave the password now. It is not shown again.`);
    } else {
      console.log("Use:\n  npm run staff find <name or city>\n  npm run staff create <blood bank id> <email>\n  npm run staff authority <email>");
    }
  } finally {
    await db.$disconnect();
  }
}
main().catch((e) => {
  console.error(e instanceof z.ZodError ? e.issues[0].message : e.message);
  process.exitCode = 1;
});
