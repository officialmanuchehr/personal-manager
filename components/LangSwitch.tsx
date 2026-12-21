"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { setLang } from "@/app/actions";
import type { Lang } from "@/lib/lang";

export function LangSwitch({ lang, className = "" }: { lang: Lang; className?: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <div className={`inline-flex rounded-full border border-line bg-white/70 p-0.5 text-[12px] ${pending ? "opacity-60" : ""} ${className}`}>
      {(["ru", "en"] as const).map((l) => (
        <button
          key={l}
          type="button"
          onClick={() =>
            start(async () => {
              await setLang(l);
              router.refresh();
            })
          }
          className={`rounded-full px-2.5 py-1 font-medium uppercase ${l === lang ? "bg-ink text-white" : "text-muted hover:text-ink"}`}
        >
          {l}
        </button>
      ))}
    </div>
  );
}
