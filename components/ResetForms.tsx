"use client";

import Link from "next/link";
import { useActionState } from "react";
import { forgotPassword, resetPassword } from "@/app/actions";

const input =
  "w-full rounded-2xl border border-line bg-white px-4 py-3 text-[15px] outline-none transition focus:border-ink/40 focus:ring-4 focus:ring-ink/5";
const button = "w-full rounded-full bg-ink px-5 py-3 text-[15px] font-medium text-white transition hover:bg-ink/85 disabled:opacity-60";

export function ForgotForm() {
  const [state, action, pending] = useActionState(forgotPassword, undefined);
  if (state?.sent) {
    return (
      <div className="space-y-4 text-[15px]">
        <p className="rounded-2xl bg-emerald-50 px-4 py-3 text-emerald-800">
          If this account has Telegram alerts turned on, we&apos;ve sent a reset link there.
        </p>
        <p className="text-sm text-muted">No message? Ask the support team to send you a reset link.</p>
        <Link href="/login" className="block text-center text-sm underline underline-offset-4">
          Back to log in
        </Link>
      </div>
    );
  }
  return (
    <form action={action} className="space-y-3">
      <input name="email" type="email" placeholder="Email" autoComplete="email" required className={input} />
      {state?.error && <p className="rounded-xl bg-red-50 px-4 py-2.5 text-sm text-red-700">{state.error}</p>}
      <button disabled={pending} className={button}>
        {pending ? "One moment..." : "Send reset link"}
      </button>
      <p className="pt-2 text-center text-sm text-muted">
        <Link href="/login" className="text-ink underline underline-offset-4">Back to log in</Link>
      </p>
    </form>
  );
}

export function ResetForm({ token }: { token: string }) {
  const [state, action, pending] = useActionState(resetPassword, undefined);
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="token" value={token} />
      <input name="password" type="password" placeholder="New password (8+ characters)" autoComplete="new-password" minLength={8} required className={input} />
      {state?.error && <p className="rounded-xl bg-red-50 px-4 py-2.5 text-sm text-red-700">{state.error}</p>}
      <button disabled={pending} className={button}>
        {pending ? "One moment..." : "Save new password"}
      </button>
    </form>
  );
}
