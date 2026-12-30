import nodemailer from "nodemailer";

const isLocal = (host: string | undefined) => host === "127.0.0.1" || host === "localhost";

/** True when emails only reach the test inbox on this computer. */
export const usesTestInbox = () => isLocal(process.env.SMTP_HOST);
export const emailEnabled = () => Boolean(process.env.SMTP_HOST);

/** Never taken from the request, so nobody can make our emails link to another site. */
export function siteUrl(): string {
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  return (process.env.APP_URL || (vercel ? `https://${vercel}` : "http://localhost:3000")).replace(/\/+$/, "");
}

/** Plain text only: easy to read on any phone, and nothing to escape. */
export async function sendEmail(to: string, subject: string, text: string): Promise<void> {
  const host = process.env.SMTP_HOST;
  if (!host) throw new Error("Email is not set up");
  const port = Number(process.env.SMTP_PORT) || 587;
  const local = isLocal(host);
  const transport = nodemailer.createTransport({
    host, port, secure: port === 465, requireTLS: !local && port !== 465,
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD } : undefined,
    connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 15_000,
  });
  try {
    await transport.sendMail({ from: process.env.EMAIL_FROM || process.env.SMTP_USER, to, subject, text });
  } finally {
    transport.close();
  }
}
