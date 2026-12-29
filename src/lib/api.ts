import type { z } from "zod";
import { allow, clientIp } from "./rate-limit";
import { ReservationError } from "./reservations";

/** Wraps a POST handler with a rate limit, validation and safe error messages. */
export function post<S extends z.ZodType>(name: string, perMinute: number, schema: S, run: (input: z.output<S>) => Promise<unknown>) {
  return async (request: Request): Promise<Response> => {
    if (!(await allow(`${name}:${await clientIp()}`, perMinute, 60_000))) {
      return Response.json({ error: "Too many requests. Wait a minute, or call a blood bank directly." }, { status: 429 });
    }
    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return Response.json({ error: parsed.error.issues[0].message }, { status: 400 });
    try {
      return Response.json(await run(parsed.data));
    } catch (e) {
      if (e instanceof ReservationError) return Response.json({ error: e.message }, { status: 409 });
      // Log the error type only: messages can contain patient details.
      console.error(`${name} failed:`, e instanceof Error ? e.name : "unknown error");
      return Response.json({ error: "Something went wrong. Please try again, or call a blood bank directly." }, { status: 500 });
    }
  };
}
