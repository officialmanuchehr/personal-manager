"use client";

import { useState } from "react";

export function CopyBox({ text, label, multiline = false, lang = "en" }: { text: string; label: string; multiline?: boolean; lang?: "ru" | "en" }) {
  const ru = lang === "ru";
  const [done, setDone] = useState(false);
  return (
    <div className="mt-3">
      <div className="flex items-center justify-between">
        <span className="text-[12px] font-medium text-muted">{label}</span>
        <button
          type="button"
          onClick={async () => {
            await navigator.clipboard.writeText(text);
            setDone(true);
            setTimeout(() => setDone(false), 1500);
          }}
          className="rounded-full px-2.5 py-1 text-[12px] text-ink hover:bg-paper"
        >
          {done ? (ru ? "Скопировано" : "Copied") : ru ? "Копировать" : "Copy"}
        </button>
      </div>
      <pre
        className={`mt-1 overflow-x-auto rounded-xl bg-paper px-3 py-2.5 font-mono text-[12px] leading-relaxed text-ink/85 ${
          multiline ? "whitespace-pre" : "whitespace-nowrap"
        }`}
      >
        {text}
      </pre>
    </div>
  );
}
