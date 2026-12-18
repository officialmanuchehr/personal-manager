import Link from "next/link";
import { BRAND } from "@/lib/brand";

export function Logo({ href = "/" }: { href?: string }) {
  return (
    <Link href={href} className="inline-flex items-baseline gap-0.5 text-[19px] font-semibold tracking-tight">
      {BRAND}
      <span className="text-[10px] font-medium align-super">°</span>
    </Link>
  );
}

export function Arrow({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" className={`h-3.5 w-3.5 ${className}`} fill="none" stroke="currentColor" strokeWidth="1.6">
      <path d="M3 8h10M9 4l4 4-4 4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Spark({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor">
      <path d="M12 0c.6 6.3 5.7 11.4 12 12-6.3.6-11.4 5.7-12 12-.6-6.3-5.7-11.4-12-12C6.3 11.4 11.4 6.3 12 0z" />
    </svg>
  );
}

export function Check({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" className={`h-4 w-4 ${className}`} fill="none" stroke="currentColor" strokeWidth="1.8">
      <path d="M3.5 8.5l3 3 6-7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

type IconName = "mail" | "calendar" | "whatsapp" | "telegram" | "instagram" | "ads" | "mic" | "chat" | "web";

export function ServiceIcon({ name, size = 36 }: { name: IconName; size?: number }) {
  const bg: Record<IconName, string> = {
    mail: "#fdecea",
    calendar: "#e8f0fe",
    whatsapp: "#e6f7ec",
    telegram: "#e6f3fb",
    instagram: "#fdebf3",
    ads: "#eaf0fb",
    mic: "#fdeee8",
    chat: "#efeee9",
    web: "#eef6ee",
  };
  const fg: Record<IconName, string> = {
    mail: "#d93025",
    calendar: "#1a73e8",
    whatsapp: "#1fa855",
    telegram: "#229ed9",
    instagram: "#d62976",
    ads: "#1877f2",
    mic: "#e8603c",
    chat: "#121212",
    web: "#2f7d32",
  };
  const paths: Record<IconName, React.ReactNode> = {
    web: (
      <>
        <circle cx="12" cy="12" r="8.5" />
        <path d="M3.5 12h17M12 3.5c2.5 2.6 3.5 5.4 3.5 8.5s-1 5.9-3.5 8.5c-2.5-2.6-3.5-5.4-3.5-8.5s1-5.9 3.5-8.5z" />
      </>
    ),
    mail: (
      <>
        <rect x="3" y="5.5" width="18" height="13" rx="2.5" />
        <path d="M4 7l8 6 8-6" />
      </>
    ),
    calendar: (
      <>
        <rect x="3.5" y="5" width="17" height="15" rx="2.5" />
        <path d="M3.5 9.5h17M8 3v4M16 3v4" />
        <circle cx="12" cy="14.5" r="1.2" fill="currentColor" />
      </>
    ),
    whatsapp: (
      <>
        <path d="M4 20l1.3-4A8 8 0 1 1 8.4 19z" />
        <path d="M9.2 9.4c.3 1.8 1.6 3.4 3.4 4.2l1-1 1.8.8-.4 1.4c-3 .2-6.3-2.8-6.4-6l1.4-.5.9 1.7z" fill="currentColor" stroke="none" />
      </>
    ),
    telegram: <path d="M20.5 4.5L3.5 11l5.5 2 2 6 3-4 4.5 3.5 2-14zM9 13l9-6.5" />,
    instagram: (
      <>
        <rect x="4" y="4" width="16" height="16" rx="5" />
        <circle cx="12" cy="12" r="3.6" />
        <circle cx="16.8" cy="7.2" r="0.9" fill="currentColor" />
      </>
    ),
    ads: (
      <>
        <path d="M4 10v4h3l6 4V6L7 10z" />
        <path d="M16.5 9a4 4 0 0 1 0 6M19 7a7 7 0 0 1 0 10" />
      </>
    ),
    mic: (
      <>
        <rect x="9" y="3.5" width="6" height="11" rx="3" />
        <path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3" />
      </>
    ),
    chat: <path d="M5 5h14a1.5 1.5 0 0 1 1.5 1.5v8A1.5 1.5 0 0 1 19 16h-8l-4.5 3.5V16H5a1.5 1.5 0 0 1-1.5-1.5v-8A1.5 1.5 0 0 1 5 5z" />,
  };
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-xl"
      style={{ width: size, height: size, background: bg[name], color: fg[name] }}
    >
      <svg viewBox="0 0 24 24" width={size * 0.55} height={size * 0.55} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" strokeLinecap="round">
        {paths[name]}
      </svg>
    </span>
  );
}
