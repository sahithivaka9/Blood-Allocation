// Creates .env from .env.example with random secrets. Never overwrites an existing .env.
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

if (existsSync(".env")) {
  console.log(".env already exists, so nothing was changed.");
} else {
  const password = randomBytes(24).toString("hex");
  const text = readFileSync(".env.example", "utf8")
    .replace(/^SESSION_SECRET=.*$/m, `SESSION_SECRET=${randomBytes(32).toString("hex")}`)
    .replaceAll("change-me", password);
  writeFileSync(".env", text);
  console.log("Created .env with random secrets.");
}
