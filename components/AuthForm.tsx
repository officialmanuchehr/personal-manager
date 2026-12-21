"use client";

import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import type { FormState } from "@/app/actions";
import { type Lang, pick } from "@/lib/lang";

export function AuthForm({
  mode,
  action,
  lang,
}: {
  lang: Lang;
  mode: "login" | "signup";
  action: (s: FormState, f: FormData) => Promise<FormState>;
}) {
  const [state, formAction, pending] = useActionState(action, undefined);
  const t = (ru: string, en: string) => pick(lang, ru, en);
  const [tz, setTz] = useState("UTC");
  useEffect(() => setTz(Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"), []);

  const input =
    "w-full rounded-2xl border border-line bg-white px-4 py-3 text-[15px] outline-none transition focus:border-ink/40 focus:ring-4 focus:ring-ink/5";

  return (
    <form action={formAction} className="space-y-3">
      {mode === "signup" && (
        <>
          <input name="name" defaultValue={state?.name} placeholder={t("Ваше имя", "Your name")} autoComplete="name" required className={input} />
          <input type="hidden" name="timezone" value={tz} />
        </>
      )}
      <input name="email" type="email" defaultValue={state?.email} placeholder="Email" autoComplete="email" required className={input} />
      <input
        name="password"
        type="password"
        placeholder={mode === "signup" ? t("Пароль (от 8 символов)", "Password (8+ characters)") : t("Пароль", "Password")}
        autoComplete={mode === "signup" ? "new-password" : "current-password"}
        required
        minLength={mode === "signup" ? 8 : undefined}
        className={input}
      />
      {mode === "login" && (
        <p className="text-right text-[13px]">
          <Link href="/forgot" className="text-muted underline underline-offset-4 hover:text-ink">{t("Забыли пароль?", "Forgot password?")}</Link>
        </p>
      )}
      {state?.error && <p className="rounded-xl bg-red-50 px-4 py-2.5 text-sm text-red-700">{state.error}</p>}
      <button
        disabled={pending}
        className="w-full rounded-full bg-ink px-5 py-3 text-[15px] font-medium text-white transition hover:bg-ink/85 disabled:opacity-60"
      >
        {pending ? t("Секунду...", "One moment...") : mode === "signup" ? t("Создать аккаунт", "Create account") : t("Войти", "Log in")}
      </button>
      <p className="pt-2 text-center text-sm text-muted">
        {mode === "signup" ? (
          <>
            {t("Уже есть аккаунт?", "Already have an account?")}{" "}
            <Link href="/login" className="text-ink underline underline-offset-4">{t("Войти", "Log in")}</Link>
          </>
        ) : (
          <>
            {t("Впервые здесь?", "New here?")}{" "}
            <Link href="/signup" className="text-ink underline underline-offset-4">{t("Создать аккаунт", "Create an account")}</Link>
          </>
        )}
      </p>
    </form>
  );
}
