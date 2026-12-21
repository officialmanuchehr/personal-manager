"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Logo } from "./ui";

export function Shell({ sidebar, children, menuLabel = "Open menu" }: { sidebar: React.ReactNode; children: React.ReactNode; menuLabel?: string }) {
  const [open, setOpen] = useState(false);
  const path = usePathname();
  useEffect(() => setOpen(false), [path]);
  return (
    <div className="flex h-dvh overflow-hidden bg-[#f7f6f3]">
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-[272px] border-r border-line bg-paper transition-transform md:static md:translate-x-0 ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        {sidebar}
      </aside>
      {open && <div className="fixed inset-0 z-30 bg-black/20 md:hidden" onClick={() => setOpen(false)} />}
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-center gap-3 border-b border-line px-4 py-3 md:hidden">
          <button onClick={() => setOpen(true)} aria-label={menuLabel} className="rounded-lg p-1.5 hover:bg-paper">
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8">
              <path d="M4 7h16M4 12h16M4 17h10" strokeLinecap="round" />
            </svg>
          </button>
          <Logo href="/app" />
        </div>
        {children}
      </div>
    </div>
  );
}
