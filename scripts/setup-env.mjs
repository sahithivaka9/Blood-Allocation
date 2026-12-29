// Creates .env from .env.example with random secrets. If .env exists, only adds settings it lacks.
import { randomBytes } from "node:crypto";
import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";

const example = readFileSync(".env.example", "utf8");
if (existsSync(".env")) {
  const has = (text, name) => new RegExp(`^${name}=`, "m").test(text);
  const current = readFileSync(".env", "utf8");
  // Secrets are never filled in here: they must match the existing database.
  const missing = example.split(/\r?\n/).filter((line) => /^[A-Z_]+=/.test(line) && !line.includes("change-me") && !has(current, line.split("=")[0]));
  if (missing.length) appendFileSync(".env", `${current.endsWith("\n") ? "" : "\n"}${missing.join("\n")}\n`);
  console.log(missing.length ? `Added new settings to .env: ${missing.map((l) => l.split("=")[0]).join(", ")}` : ".env is up to date.");
} else {
  const password = randomBytes(24).toString("hex");
  const text = example
    .replace(/^SESSION_SECRET=.*$/m, `SESSION_SECRET=${randomBytes(32).toString("hex")}`)
    .replaceAll("change-me", password);
  writeFileSync(".env", text);
  console.log("Created .env with random secrets.");
}
