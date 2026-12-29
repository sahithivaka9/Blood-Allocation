"use client";
import { useRouter } from "next/navigation";
import { useActionState, useEffect } from "react";
import { type FormState, login, updateRequest, updateStock } from "@/app/staff/actions";

const none: FormState = {};

function useStaffAction(action: (state: FormState, form: FormData) => Promise<FormState>) {
  const router = useRouter();
  const result = useActionState(action, none);
  // Reload the numbers after every attempt, including failed ones.
  useEffect(() => { if (result[0] !== none) router.refresh(); }, [result[0], router]);
  return result;
}

export function LoginForm() {
  const [state, action, pending] = useActionState(login, none);
  return (
    <form action={action}>
      <label>Email<input name="email" type="email" required autoComplete="username" /></label>
      <label>Password<input name="password" type="password" required maxLength={72} autoComplete="current-password" /></label>
      {state.error && <p className="error" role="alert">{state.error}</p>}
      <button className="primary wide" disabled={pending}>{pending ? "Logging in…" : "Log in"}</button>
    </form>
  );
}

export function RequestActions({ id, confirmed }: { id: number; confirmed: boolean }) {
  const [state, action, pending] = useStaffAction(updateRequest);
  return (
    <form action={action}>
      <input type="hidden" name="id" value={id} />
      <div className="row">
        {confirmed
          ? <button className="primary" name="action" value="complete" disabled={pending}>Complete</button>
          : <button className="primary" name="action" value="confirm" disabled={pending}>Confirm</button>}
        <button className="secondary" name="action" value="release" disabled={pending}>Release units</button>
      </div>
      {state.error && <p className="error" role="alert">{state.error}</p>}
    </form>
  );
}

export function StockForm({ component, bloodGroup, units, held }: { component: string; bloodGroup: string; units: number; held: number }) {
  const [state, action, pending] = useStaffAction(updateStock);
  return (
    <form action={action} className="stock-row">
      <input type="hidden" name="component" value={component} />
      <input type="hidden" name="bloodGroup" value={bloodGroup} />
      <input type="hidden" name="previous" value={units} />
      <b className="group">{bloodGroup}</b>
      <input key={units} name="units" type="number" inputMode="numeric" min={0} max={99999} required defaultValue={units} aria-label={`${bloodGroup} units on hand`} />
      <span className="muted">{held} reserved</span>
      <button className="secondary" disabled={pending}>Save</button>
      {state.error ? <p className="error" role="alert">{state.error}</p> : state.ok && <p className="saved" role="status">{state.ok}</p>}
    </form>
  );
}
