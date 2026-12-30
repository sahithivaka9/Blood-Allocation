"use client";
import { useRouter } from "next/navigation";
import { useActionState, useEffect } from "react";
import { type AccountState, followReservation, requestCode, savePassword, userLogin } from "@/app/account/actions";

export function UserLoginForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState<AccountState, FormData>(userLogin, {});
  return (
    <form action={action}>
      <input type="hidden" name="next" value={next} />
      <label>Email<input name="email" type="email" required maxLength={200} autoComplete="username" defaultValue={state.email} key={state.email} /></label>
      <label>Password<input name="password" type="password" required maxLength={72} autoComplete="current-password" /></label>
      {state.error && <p className="error" role="alert">{state.error}</p>}
      <button className="primary wide" disabled={pending}>{pending ? "Logging in…" : "Log in"}</button>
    </form>
  );
}

/** Used for new accounts and forgotten passwords: email, then code and password. */
export function PasswordForm({ isNew }: { isNew: boolean }) {
  const [sent, request, requesting] = useActionState<AccountState, FormData>(requestCode, {});
  const [saved, save, saving] = useActionState<AccountState, FormData>(savePassword, {});
  return (
    <section className="panel">
      <form action={request}>
        <label>Email<input name="email" type="email" required maxLength={200} autoComplete="email" defaultValue={sent.email} key={sent.email} /></label>
        {sent.error && <p className="error" role="alert">{sent.error}</p>}
        <button className={`${sent.email ? "secondary" : "primary"} wide`} disabled={requesting}>{requesting ? "Sending…" : sent.email ? "Send a new code" : "Email me a code"}</button>
      </form>
      {sent.email && (
        <form action={save}>
          {sent.testInbox
            ? <p className="warn" role="status">Test mode: real email is not set up, so nothing was sent to {sent.email}. <a href="http://localhost:8025" target="_blank" rel="noopener noreferrer">Open the test inbox</a> to see the code.</p>
            : <p className="info" role="status">We sent a code to <strong>{sent.email}</strong>. It works for 10 minutes. Check spam if you don&apos;t see it.</p>}
          <input type="hidden" name="email" value={sent.email} autoComplete="username" />
          <label>6-digit code<input name="code" className="code-input" required inputMode="numeric" autoComplete="one-time-code" maxLength={7} autoFocus /></label>
          <label>{isNew ? "Choose a password" : "New password"} (at least 8 characters)<input name="password" type="password" required minLength={8} maxLength={72} autoComplete="new-password" /></label>
          {saved.error && <p className="error" role="alert">{saved.error}</p>}
          <button className="primary wide" disabled={saving}>{saving ? "Saving…" : isNew ? "Create account" : "Save new password"}</button>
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
