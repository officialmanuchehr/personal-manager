"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Fragment, useEffect, useRef, useState } from "react";
import { type Lang, pick } from "@/lib/lang";
import { ServiceIcon, Spark } from "./ui";

type Msg = { id: string; role: "user" | "assistant"; content: string; error?: boolean };

type SpeechRec = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  start(): void;
  stop(): void;
};

const SUGGESTIONS: Record<Lang, string[]> = {
  ru: ["Сколько заявок с сайта сегодня?", "Кто ждёт моего ответа в Telegram?", "Сделай сводку за неделю", "Сколько писем пришло сегодня?"],
  en: ["Any new leads from my website today?", "Who is waiting for my reply on Telegram?", "Summarise this week", "How many emails did I get today?"],
};

const LANGS = [
  { code: "en-US", label: "EN" },
  { code: "ru-RU", label: "RU" },
];

function greeting(tz: string, ui: Lang) {
  const h = Number(new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "numeric", hourCycle: "h23" }).format(new Date()));
  if (ui === "ru") return h < 5 ? "Доброй ночи" : h < 12 ? "Доброе утро" : h < 18 ? "Добрый день" : "Добрый вечер";
  return h < 5 ? "Good evening" : h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}

/** Minimal formatting: **bold**, and lines starting with "- " or "• " as list items. */
function Rich({ text }: { text: string }) {
  const inline = (s: string) =>
    s.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
      part.startsWith("**") && part.endsWith("**") ? <b key={i} className="font-semibold">{part.slice(2, -2)}</b> : <Fragment key={i}>{part}</Fragment>,
    );
  const blocks: React.ReactNode[] = [];
  let list: string[] = [];
  const flush = () => {
    if (list.length) {
      blocks.push(
        <ul key={blocks.length} className="my-1.5 space-y-1 pl-1">
          {list.map((l, i) => (
            <li key={i} className="flex gap-2">
              <span className="mt-[9px] h-1 w-1 shrink-0 rounded-full bg-ink/50" />
              <span>{inline(l)}</span>
            </li>
          ))}
        </ul>,
      );
      list = [];
    }
  };
  for (const line of text.split("\n")) {
    const m = line.match(/^\s*(?:[-•*]|\d+\.)\s+(.*)$/);
    if (m) list.push(m[1]);
    else {
      flush();
      if (line.trim()) blocks.push(<p key={blocks.length} className="my-1.5">{inline(line.replace(/^#+\s*/, ""))}</p>);
    }
  }
  flush();
  return <>{blocks}</>;
}

const plain = (s: string) => s.replace(/\*\*/g, "").replace(/^\s*[-•*]\s+/gm, "").replace(/\(Demo mode:[^)]*\)\s*/g, "");

export function Chat({
  conversationId,
  initial,
  firstName,
  timezone,
  connected,
  ui,
}: {
  ui: Lang;
  conversationId: string | null;
  initial: Msg[];
  firstName: string;
  timezone: string;
  connected: boolean;
}) {
  const router = useRouter();
  const [messages, setMessages] = useState<Msg[]>(initial);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [convId, setConvId] = useState(conversationId);
  const [listening, setListening] = useState(false);
  const [voiceOk, setVoiceOk] = useState(false);
  const [lang, setLang] = useState("en-US");
  const [speak, setSpeak] = useState(false);
  const [hello, setHello] = useState(pick(ui, "Здравствуйте", "Hello"));
  const tr = (ru: string, en: string) => pick(ui, ru, en);
  const recRef = useRef<SpeechRec | null>(null);
  const heardRef = useRef("");
  const sendRef = useRef<(t: string, fromVoice?: boolean) => void>(() => {});
  const bottomRef = useRef<HTMLDivElement>(null);
  const taRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    setHello(greeting(timezone, ui));
    const w = window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown };
    setVoiceOk(Boolean(w.SpeechRecognition || w.webkitSpeechRecognition));
    const saved = localStorage.getItem("voice-lang");
    if (saved) setLang(saved);
    else if (ui === "ru" || navigator.language.startsWith("ru")) setLang("ru-RU");
    setSpeak(localStorage.getItem("speak-replies") === "1");
  }, [timezone, ui]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, busy]);

  useEffect(() => {
    const ta = taRef.current;
    if (!ta) return;
    ta.style.height = "0px";
    ta.style.height = Math.min(ta.scrollHeight, 200) + "px";
  }, [input]);

  function say(text: string) {
    if (!("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(plain(text));
    u.lang = /[а-яё]/i.test(text) ? "ru-RU" : "en-US";
    window.speechSynthesis.speak(u);
  }

  async function send(text: string, fromVoice = false) {
    const t = text.trim();
    if (!t || busy) return;
    setInput("");
    setBusy(true);
    setMessages((m) => [...m, { id: crypto.randomUUID(), role: "user", content: t }]);
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: t, conversationId: convId }),
      });
      const data = (await res.json()) as { reply?: string; conversationId?: string; error?: string };
      if (!res.ok || !data.reply) throw new Error(data.error ?? tr("Что-то пошло не так.", "Something went wrong."));
      setMessages((m) => [...m, { id: crypto.randomUUID(), role: "assistant", content: data.reply! }]);
      if (speak || fromVoice) say(data.reply);
      if (!convId && data.conversationId) {
        setConvId(data.conversationId);
        window.history.replaceState(null, "", `/app/c/${data.conversationId}`);
      }
      router.refresh();
    } catch (e) {
      setMessages((m) => [
        ...m,
        { id: crypto.randomUUID(), role: "assistant", content: e instanceof Error ? e.message : tr("Что-то пошло не так.", "Something went wrong."), error: true },
      ]);
    } finally {
      setBusy(false);
    }
  }
  sendRef.current = send;

  function toggleMic() {
    if (listening) {
      recRef.current?.stop();
      return;
    }
    const w = window as unknown as { SpeechRecognition?: new () => SpeechRec; webkitSpeechRecognition?: new () => SpeechRec };
    const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!Ctor) return;
    window.speechSynthesis?.cancel();
    const rec = new Ctor();
    rec.lang = lang;
    rec.interimResults = true;
    rec.continuous = false;
    heardRef.current = "";
    rec.onresult = (e) => {
      let text = "";
      for (let i = 0; i < e.results.length; i++) text += e.results[i][0].transcript;
      heardRef.current = text;
      setInput(text);
    };
    rec.onerror = (e) => {
      if (e.error === "not-allowed") alertMic();
    };
    rec.onend = () => {
      setListening(false);
      recRef.current = null;
      const heard = heardRef.current.trim();
      if (heard) sendRef.current(heard, true);
    };
    recRef.current = rec;
    setListening(true);
    rec.start();
  }

  function alertMic() {
    setMessages((m) => [
      ...m,
      { id: crypto.randomUUID(), role: "assistant", content: tr("Не слышу вас: доступ к микрофону заблокирован. Разрешите его в адресной строке браузера и попробуйте снова.", "I can't hear you: microphone access is blocked. Allow it in your browser's address bar and try again."), error: true },
    ]);
  }

  const empty = messages.length === 0;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto">
        {empty ? (
          <div className="mx-auto flex h-full max-w-2xl flex-col items-center justify-center px-5 pb-10 text-center">
            <Spark className="h-7 w-7 text-accent" />
            <h1 className="mt-5 font-serif text-5xl leading-tight sm:text-6xl">
              {hello}, <em>{firstName}</em>
            </h1>
            <p className="mt-3 text-[15px] text-muted">
              {tr("Спросите о заявках, сообщениях и вашем дне. Напишите или нажмите на микрофон и просто говорите.", "Ask about your leads, messages and day. Type, or tap the mic and just talk.")}
            </p>
            {!connected && (
              <Link
                href="/app/connections"
                className="mt-6 flex items-center gap-3 rounded-2xl border border-line bg-white px-4 py-3 text-left text-sm shadow-soft hover:border-ink/20"
              >
                <ServiceIcon name="web" size={32} />
                <span>
                  <span className="font-medium">{tr("Подключите сайт и Telegram", "Connect your website and Telegram")}</span>
                  <span className="block text-[13px] text-muted">{tr("Тогда я смогу отвечать по вашим настоящим данным.", "So I can answer with your real data.")}</span>
                </span>
              </Link>
            )}
          </div>
        ) : (
          <div className="mx-auto max-w-2xl px-5 py-8">
            {messages.map((m) =>
              m.role === "user" ? (
                <div key={m.id} className="mb-6 flex justify-end">
                  <div className="max-w-[85%] whitespace-pre-wrap rounded-3xl rounded-br-lg bg-paper-2 px-4 py-2.5 text-[15px]">{m.content}</div>
                </div>
              ) : (
                <div key={m.id} className="group mb-7 flex gap-3">
                  <Spark className={`mt-1.5 h-4 w-4 shrink-0 ${m.error ? "text-red-500" : "text-accent"}`} />
                  <div className={`min-w-0 flex-1 text-[15px] leading-relaxed ${m.error ? "text-red-700" : ""}`}>
                    <Rich text={m.content} />
                    {!m.error && (
                      <button
                        onClick={() => say(m.content)}
                        className="mt-1 rounded-lg px-1.5 py-1 text-[12px] text-muted opacity-0 transition group-hover:opacity-100 hover:bg-paper"
                      >
                        {tr("Прочитать вслух", "Read aloud")}
                      </button>
                    )}
                  </div>
                </div>
              ),
            )}
            {busy && (
              <div className="mb-6 flex gap-3">
                <Spark className="mt-1 h-4 w-4 shrink-0 animate-spin text-accent [animation-duration:2.5s]" />
                <div className="flex items-center gap-1 pt-1 text-muted">
                  <span className="dot h-1.5 w-1.5 rounded-full bg-current" />
                  <span className="dot h-1.5 w-1.5 rounded-full bg-current" />
                  <span className="dot h-1.5 w-1.5 rounded-full bg-current" />
                </div>
              </div>
            )}
            <div ref={bottomRef} />
          </div>
        )}
      </div>

      <div className="mx-auto w-full max-w-2xl px-4 pb-5">
        {empty && (
          <div className="mb-3 flex flex-wrap justify-center gap-2">
            {SUGGESTIONS[ui].map((s) => (
              <button
                key={s}
                onClick={() => send(s)}
                className="rounded-full border border-line bg-white px-3.5 py-1.5 text-[13px] text-ink/80 transition hover:border-ink/25 hover:text-ink"
              >
                {s}
              </button>
            ))}
          </div>
        )}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            send(input);
          }}
          className="rounded-[26px] border border-line bg-white p-2 shadow-soft focus-within:border-ink/25"
        >
          <textarea
            ref={taRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                send(input);
              }
            }}
            rows={1}
            placeholder={listening ? tr("Слушаю...", "Listening...") : tr("Спросите что угодно о бизнесе...", "Ask anything about your business...")}
            className="block max-h-[200px] w-full resize-none bg-transparent px-3 pt-2 text-[15px] outline-none placeholder:text-muted"
          />
          <div className="mt-1 flex items-center gap-1.5 px-1">
            <button
              type="button"
              onClick={() => {
                const next = !speak;
                setSpeak(next);
                localStorage.setItem("speak-replies", next ? "1" : "0");
                if (!next) window.speechSynthesis?.cancel();
              }}
              title={speak ? tr("Ответы читаются вслух", "Replies are read aloud") : tr("Читать ответы вслух", "Read replies aloud")}
              className={`rounded-full px-2.5 py-1.5 text-[12px] transition ${speak ? "bg-ink text-white" : "text-muted hover:bg-paper"}`}
            >
              <span className="inline-flex items-center gap-1.5">
                <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.8">
                  <path d="M4 10v4h3l5 4V6L7 10z" strokeLinejoin="round" />
                  <path d="M16 9a4 4 0 0 1 0 6" strokeLinecap="round" />
                </svg>
                {tr("Голосовые ответы", "Voice replies")}
              </span>
            </button>
            {voiceOk && (
              <select
                value={lang}
                onChange={(e) => {
                  setLang(e.target.value);
                  localStorage.setItem("voice-lang", e.target.value);
                }}
                title={tr("Язык речи", "Speech language")}
                className="rounded-full bg-transparent px-1.5 py-1.5 text-[12px] text-muted outline-none hover:bg-paper"
              >
                {LANGS.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.label}
                  </option>
                ))}
              </select>
            )}
            <div className="flex-1" />
            {voiceOk && (
              <button
                type="button"
                onClick={toggleMic}
                aria-label={listening ? tr("Остановить", "Stop listening") : tr("Говорить", "Speak")}
                className={`flex h-9 w-9 items-center justify-center rounded-full transition ${
                  listening ? "listening bg-accent text-white" : "text-ink hover:bg-paper"
                }`}
              >
                <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.8">
                  <rect x="9" y="3.5" width="6" height="11" rx="3" />
                  <path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3" strokeLinecap="round" />
                </svg>
              </button>
            )}
            <button
              type="submit"
              disabled={!input.trim() || busy}
              aria-label={tr("Отправить", "Send")}
              className="flex h-9 w-9 items-center justify-center rounded-full bg-ink text-white transition disabled:bg-ink/20"
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M12 19V5M6 11l6-6 6 6" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          </div>
        </form>
        <p className="mt-2 text-center text-[11.5px] text-muted">
          {tr("Доступ только на чтение. Ответы могут ошибаться, проверяйте важное.", "Read-only access. Answers can be wrong, so check important details.")}
        </p>
      </div>
    </div>
  );
}
