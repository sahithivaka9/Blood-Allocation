"use client";
import { useRouter } from "next/navigation";
import { useActionState, useEffect } from "react";
import { followReservation, requestCode, type SignInState, verifyCode } from "@/app/account/actions";

export function SignInForm({ next }: { next: string }) {
  const [sent, request, requesting] = useActionState<SignInState, FormData>(requestCode, {});
  const [checked, verify, verifying] = useActionState<SignInState, FormData>(verifyCode, {});
  return (
    <section className="panel">
      <form action={request}>
        <label>Email address<input name="email" type="email" required maxLength={200} autoComplete="email" defaultValue={sent.email} key={sent.email} /></label>
        {sent.error && <p className="error" role="alert">{sent.error}</p>}
        <button className={`${sent.email ? "secondary" : "primary"} wide`} disabled={requesting}>{requesting ? "Sending…" : sent.email ? "Send a new code" : "Email me a code"}</button>
      </form>
      {sent.email && (
        <form action={verify}>
          <p className="info" role="status">We sent a code to <strong>{sent.email}</strong>. It works for 10 minutes. Check spam if you don&apos;t see it.</p>
          <input type="hidden" name="email" value={sent.email} />
          <input type="hidden" name="next" value={next} />
          <label>6-digit code<input name="code" className="code-input" required inputMode="numeric" autoComplete="one-time-code" maxLength={7} autoFocus /></label>
          {checked.error && <p className="error" role="alert">{checked.error}</p>}
          <button className="primary wide" disabled={verifying}>{verifying ? "Checking…" : "Sign in"}</button>
        </form>
      )}
    </section>
  );
}

export function FollowButton({ code, email }: { code: string; email: string }) {
  const router = useRouter();
  const [state, action, pending] = useActionState(followReservation, {} as { error?: string; ok?: boolean });
  useEffect(() => { if (state.ok) router.refresh(); }, [state, router]);
  return (
    <form action={action}>
      <input type="hidden" name="code" value={code} />
      <button className="secondary wide" disabled={pending}>Email updates to {email}</button>
      {state.error && <p className="error" role="alert">{state.error}</p>}
    </form>
  );
}
