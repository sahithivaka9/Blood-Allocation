import { compare, hash, hashSync } from "bcryptjs";
import type { Db } from "./db";
import { redeemLoginCode } from "./login-codes";

let dummyHash: string | undefined;
/** Does the same work for unknown emails, so timing does not reveal who has an account. */
export async function passwordMatches(password: string, passwordHash: string | null | undefined): Promise<boolean> {
  const matches = await compare(password, passwordHash ?? (dummyHash ??= hashSync("unused", 12)));
  return Boolean(passwordHash) && matches;
}

export async function logIn(db: Db, email: string, password: string): Promise<number | null> {
  const user = await db.user.findUnique({ where: { email } });
  return (await passwordMatches(password, user?.passwordHash)) && user ? user.id : null;
}

/** Creates an account or resets its password. Either way, the emailed code proves who owns the address. */
export async function setPassword(db: Db, email: string, code: string, password: string, now = new Date()): Promise<number | null> {
  const id = await redeemLoginCode(db, email, code, now);
  if (!id) return null;
  await db.user.update({ where: { id }, data: { passwordHash: await hash(password, 12), passwordChangedAt: now } });
  return id;
}
