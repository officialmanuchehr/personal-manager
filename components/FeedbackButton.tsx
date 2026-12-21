"use client";

import { usePathname } from "next/navigation";
import { useActionState, useEffect, useRef } from "react";
import { sendFeedback } from "@/app/actions";

export function FeedbackButton() {
  const [state, action, pending] = useActionState(sendFeedback, undefined);
  const path = usePathname();
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok) form.current?.reset();
  }, [state]);
  return (
    <details className="group rounded-xl">
      <summary className="flex cursor-pointer list-none items-center gap-3 rounded-xl px-3 py-2 text-[13.5px] hover:bg-white">
        <span className="inline-flex h-[26px] w-[26px] items-center justify-center rounded-lg bg-[#fff4e0] text-[14px]">💡</span>
        <span className="flex-1">Send feedback</span>
      </summary>
      <form ref={form} action={action} className="mx-1 mt-1 space-y-2 rounded-2xl bg-white p-3">
        <input type="hidden" name="page" value={path} />
        <textarea
          name="message"
          rows={3}
          required
          placeholder="What's broken, confusing, or missing?"
          className="w-full resize-none rounded-xl border border-line bg-paper px-3 py-2 text-[13px] outline-none focus:border-ink/40"
        />
        {state?.error && <p className="text-[12px] text-red-700">{state.error}</p>}
        {state?.ok && <p className="text-[12px] text-emerald-700">Thank you! We got it.</p>}
        <button disabled={pending} className="w-full rounded-full bg-ink px-3 py-1.5 text-[12.5px] font-medium text-white disabled:opacity-60">
          {pending ? "Sending..." : "Send"}
        </button>
      </form>
    </details>
  );
}
