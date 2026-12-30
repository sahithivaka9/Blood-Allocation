/** npm run email:test <address>  sends one test email with the settings in .env */
import "dotenv/config";
import { z } from "zod";
import { sendEmail, usesTestInbox } from "@/lib/email";

async function main() {
  const to = z.email().safeParse(process.argv[2]);
  if (!to.success) throw new Error("Use: npm run email:test you@example.com");
  await sendEmail(to.data, "Blood Finder test email", "Email is working.");
  console.log(usesTestInbox()
    ? "Sent to the TEST inbox only: http://localhost:8025\nTo send real email, change the SMTP settings in .env (see the README)."
    : `Sent to ${to.data}. Check the inbox and spam folder.`);
}
main().catch((e: Error & { code?: string }) => {
  console.error(e.code === "EAUTH" ? "The email provider refused the login. For Gmail, SMTP_PASSWORD must be an app password, not your normal password." : e.message);
  process.exitCode = 1;
});
