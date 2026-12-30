"use client";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useState } from "react";
import { type FormState, login, updateRequest, updateStock } from "@/app/staff/actions";
import { DECLINE_REASONS } from "@/lib/decline-reasons";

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

export function RequestActions({ id, accepted, authority }: { id: number; accepted: boolean; authority: boolean }) {
  const [state, action, pending] = useStaffAction(updateRequest);
  const [declining, setDeclining] = useState(false);
  const error = state.error && <p className="error" role="alert">{state.error}</p>;
  if (accepted) {
    return (
      <form action={action}>
        <input type="hidden" name="id" value={id} />
        <div className="row">
          <button className="primary" name="action" value="complete" disabled={pending}>Blood handed over</button>
          <button className="secondary" name="action" value="release" disabled={pending}>Release units</button>
        </div>
        {error}
      </form>
    );
  }
  return declining ? (
    <form action={action}>
      <input type="hidden" name="id" value={id} />
      <label>Reason (the person who asked will see this)
        <select name="reason" required defaultValue=""><option value="" disabled>Choose a reason</option>{DECLINE_REASONS.map((r) => <option key={r}>{r}</option>)}</select>
      </label>
      <div className="row">
        <button className="urgent" name="action" value="decline" disabled={pending}>Decline request</button>
        <button type="button" className="secondary" onClick={() => setDeclining(false)}>Go back</button>
      </div>
      {error}
    </form>
  ) : (
    <form action={action}>
      <input type="hidden" name="id" value={id} />
      {authority && <label className="check"><input type="checkbox" name="agreed" required /> I called the blood bank and they agreed to keep these units</label>}
      <div className="row">
        <button className="primary" name="action" value="confirm" disabled={pending}>Accept</button>
        <button type="button" className="secondary" onClick={() => setDeclining(true)}>Decline</button>
      </div>
      {error}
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
