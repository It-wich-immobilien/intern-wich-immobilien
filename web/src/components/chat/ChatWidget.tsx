"use client";
// KI-Chat as a window that stays open while you move through the app (it lives in the root layout).
//  • Three sizes: floating window (move by dragging the title bar, resize at the lower right corner),
//    docked on the right side (the page moves left), or full screen.
//  • Saved chats like ChatGPT/Claude: list, open, rename, delete, new chat. Only the owner sees them.
//  • Links in answers open the page behind the chat – the chat stays open (on phones it minimises).
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import type { Messages } from "@/i18n/config";
import { createClient } from "@/lib/supabase/client";
import { MarkdownContent } from "@/components/wiki/MarkdownContent";

type Source = { n: number; title: string; path: string };
type Turn = { role: "user" | "assistant"; content: string; sources?: Source[] | null; error?: string; pending?: boolean };
type ChatItem = { id: string; title: string; updated_at: string };
type Mode = "float" | "side" | "full";
type Ui = { open: boolean; mode: Mode; x: number; y: number; w: number; h: number; chatId: string | null };

const UI_KEY = "ki-chat-ui";

// Only show sources the answer actually uses ([1], or a link to the page)
function citedIn(turn: Turn): Source[] {
  return (turn.sources ?? []).filter((s) => turn.content.includes(`[${s.n}]`) || turn.content.includes(`/wiki/${s.path})`));
}
const SIDE_WIDTH = 440;

export const OPEN_CHAT_EVENT = "ki-chat:open";

function loadUi(): Ui {
  const w = 420;
  const h = 600;
  const fallback: Ui = {
    open: false,
    mode: "side",
    x: Math.max(16, window.innerWidth - w - 24),
    y: Math.max(16, window.innerHeight - h - 24),
    w,
    h,
    chatId: null,
  };
  try {
    return { ...fallback, ...JSON.parse(localStorage.getItem(UI_KEY) ?? "{}") };
  } catch {
    return fallback;
  }
}

export function ChatWidget({ t, locale }: { t: Messages["chat"]; locale: "de" | "en" }) {
  const [ui, setUi] = useState<Ui | null>(null); // null until loaded in the browser
  const [view, setView] = useState<"chat" | "list">("chat");
  const [chats, setChats] = useState<ChatItem[]>([]);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [renaming, setRenaming] = useState<{ id: string; title: string } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [small, setSmall] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const endRef = useRef<HTMLDivElement>(null);

  // ---------- window state (remembered in this browser) ----------
  useEffect(() => {
    setUi(loadUi());
    const onResize = () => setSmall(window.innerWidth < 768);
    onResize();
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);
  useEffect(() => {
    if (!ui) return;
    try {
      localStorage.setItem(UI_KEY, JSON.stringify(ui));
    } catch {
      /* ignore */
    }
    // Docked on the side: make room so the page stays readable next to the chat
    const docked = ui.open && ui.mode === "side" && !small;
    document.documentElement.style.setProperty("--chat-side", docked ? `${SIDE_WIDTH}px` : "0px");
  }, [ui, small]);

  const patch = useCallback((p: Partial<Ui>) => setUi((u) => (u ? { ...u, ...p } : u)), []);

  // "KI-Chat" in the navigation opens the window
  useEffect(() => {
    const open = () => patch({ open: true });
    window.addEventListener(OPEN_CHAT_EVENT, open);
    return () => window.removeEventListener(OPEN_CHAT_EVENT, open);
  }, [patch]);

  // ---------- data ----------
  const loadChats = useCallback(async () => {
    const supabase = createClient();
    const { data } = await supabase.from("ai_chats").select("id, title, updated_at").order("updated_at", { ascending: false }).limit(200);
    setChats((data ?? []) as ChatItem[]);
  }, []);

  const chatId = ui?.chatId ?? null;
  const isOpen = ui?.open ?? false;
  useEffect(() => {
    if (!isOpen) return;
    loadChats();
  }, [isOpen, loadChats]);

  // Open chat: load its messages (only when switching, not while an answer is streaming in)
  const loadedFor = useRef<string | null>(null);
  useEffect(() => {
    if (!isOpen || busy) return;
    if (!chatId) {
      loadedFor.current = null;
      setTurns([]);
      return;
    }
    if (loadedFor.current === chatId) return;
    loadedFor.current = chatId;
    (async () => {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("ai_messages")
        .select("role, content, sources")
        .eq("chat_id", chatId)
        .order("id")
        .limit(500);
      if (error || !data) {
        patch({ chatId: null }); // deleted or not ours
        return;
      }
      setTurns(data as Turn[]);
    })();
  }, [chatId, isOpen, busy, patch]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [turns, view]);

  // ---------- asking ----------
  function update(fn: (last: Turn) => Turn) {
    setTurns((all) => [...all.slice(0, -1), fn(all[all.length - 1])]);
  }

  async function ask(question: string) {
    const q = question.trim();
    if (!q || busy || !ui) return;
    setView("chat");
    setTurns((all) => [...all.filter((x) => !x.error), { role: "user", content: q }, { role: "assistant", content: "", pending: true }]);
    setInput("");
    setBusy(true);
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chatId: ui.chatId, message: q, locale }),
      });
      if (!res.body) throw new Error("no body");
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        let nl: number;
        while ((nl = buffer.indexOf("\n")) >= 0) {
          const line = buffer.slice(0, nl);
          buffer = buffer.slice(nl + 1);
          if (!line.trim()) continue;
          const ev = JSON.parse(line);
          if (ev.type === "chat") {
            loadedFor.current = ev.id;
            patch({ chatId: ev.id });
          } else if (ev.type === "sources") {
            update((a) => ({ ...a, sources: ev.sources }));
          } else if (ev.type === "delta") {
            update((a) => ({ ...a, content: a.content + ev.text }));
          } else if (ev.type === "error") {
            const key = (ev.error in t.errors ? ev.error : "ai") as keyof typeof t.errors;
            update((a) => ({ ...a, error: t.errors[key], pending: false }));
          }
        }
      }
    } catch {
      update((a) => ({ ...a, error: t.errors.ai }));
    } finally {
      update((a) => ({ ...a, pending: false }));
      setBusy(false);
      loadChats();
    }
  }

  // ---------- chat list actions ----------
  async function rename(id: string, title: string) {
    const clean = title.trim().slice(0, 120);
    setRenaming(null);
    if (!clean) return;
    await createClient().from("ai_chats").update({ title: clean }).eq("id", id);
    loadChats();
  }
  async function remove(id: string) {
    setConfirmDelete(null);
    await createClient().from("ai_chats").delete().eq("id", id);
    if (ui?.chatId === id) patch({ chatId: null });
    loadChats();
  }

  // ---------- moving the floating window ----------
  function startDrag(e: ReactPointerEvent) {
    if (!ui || ui.mode !== "float" || small) return;
    if ((e.target as HTMLElement).closest("button, input, a")) return;
    const startX = e.clientX - ui.x;
    const startY = e.clientY - ui.y;
    const move = (ev: PointerEvent) => {
      const x = Math.min(Math.max(0, ev.clientX - startX), window.innerWidth - 120);
      const y = Math.min(Math.max(0, ev.clientY - startY), window.innerHeight - 48);
      patch({ x, y });
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  }

  // Remember the size after resizing the floating window (corner handle)
  useEffect(() => {
    const el = panelRef.current;
    if (!el || !ui || ui.mode !== "float" || small || !ui.open) return;
    const ro = new ResizeObserver(() => {
      const w = Math.round(el.offsetWidth);
      const h = Math.round(el.offsetHeight);
      setUi((u) => (u && (u.w !== w || u.h !== h) ? { ...u, w, h } : u));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [ui?.mode, ui?.open, small]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!ui) return null;

  // ---------- closed: round button ----------
  if (!ui.open) {
    return (
      <button
        type="button"
        onClick={() => patch({ open: true })}
        className="fixed bottom-5 right-5 z-40 flex items-center gap-2 rounded-full bg-neutral-900 px-4 py-3 text-sm font-medium text-white shadow-lg hover:bg-neutral-700"
      >
        💬 {t.title}
      </button>
    );
  }

  const mode: Mode = small ? "full" : ui.mode;
  const frame =
    mode === "full"
      ? "fixed inset-0 z-40"
      : mode === "side"
        ? "fixed right-0 top-0 z-40 h-dvh border-l"
        : "fixed z-40 rounded-xl border shadow-2xl";
  const style =
    mode === "float"
      ? { left: ui.x, top: ui.y, width: ui.w, height: ui.h, resize: "both" as const, minWidth: 320, minHeight: 360, maxWidth: "100vw", maxHeight: "100dvh" }
      : mode === "side"
        ? { width: SIDE_WIDTH, maxWidth: "100vw" }
        : undefined;
  const current = chats.find((c) => c.id === ui.chatId);
  const iconBtn = "rounded p-1.5 text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900 disabled:opacity-40";

  return (
    <div ref={panelRef} className={`${frame} flex flex-col overflow-hidden border-neutral-200 bg-white`} style={style} role="dialog" aria-label={t.title}>
      {/* Title bar: drag here to move the floating window */}
      <div
        onPointerDown={startDrag}
        className={"flex items-center gap-1 border-b border-neutral-200 px-2 py-1.5 " + (mode === "float" ? "cursor-move select-none" : "")}
      >
        <button type="button" onClick={() => setView(view === "list" ? "chat" : "list")} className={iconBtn} title={t.chats} aria-label={t.chats}>
          ☰
        </button>
        <span className="min-w-0 flex-1 truncate px-1 text-sm font-semibold">
          {view === "list" ? t.chats : current?.title ?? t.newChat}
        </span>
        <button
          type="button"
          onClick={() => {
            patch({ chatId: null });
            setView("chat");
          }}
          disabled={busy}
          className={iconBtn}
          title={t.newChat}
          aria-label={t.newChat}
        >
          ＋
        </button>
        {!small && (
          <>
            <button type="button" onClick={() => patch({ mode: "float" })} className={iconBtn + (mode === "float" ? " bg-neutral-100" : "")} title={t.modeFloat} aria-label={t.modeFloat}>
              ▭
            </button>
            <button type="button" onClick={() => patch({ mode: "side" })} className={iconBtn + (mode === "side" ? " bg-neutral-100" : "")} title={t.modeSide} aria-label={t.modeSide}>
              ◨
            </button>
            <button type="button" onClick={() => patch({ mode: "full" })} className={iconBtn + (mode === "full" ? " bg-neutral-100" : "")} title={t.modeFull} aria-label={t.modeFull}>
              ⤢
            </button>
          </>
        )}
        <button type="button" onClick={() => patch({ open: false })} className={iconBtn} title={t.close} aria-label={t.close}>
          ✕
        </button>
      </div>

      {view === "list" ? (
        // ---------- saved chats ----------
        <div className="flex-1 overflow-y-auto p-2">
          {chats.length === 0 && <p className="p-4 text-sm text-neutral-500">{t.noChats}</p>}
          <ul className="space-y-0.5">
            {chats.map((c) => (
              <li key={c.id} className={"group flex items-center gap-1 rounded px-2 py-1.5 " + (c.id === ui.chatId ? "bg-neutral-100" : "hover:bg-neutral-50")}>
                {renaming?.id === c.id ? (
                  <form
                    className="flex flex-1 gap-1"
                    onSubmit={(e) => {
                      e.preventDefault();
                      rename(c.id, renaming.title);
                    }}
                  >
                    <input
                      autoFocus
                      value={renaming.title}
                      onChange={(e) => setRenaming({ id: c.id, title: e.target.value })}
                      onBlur={() => rename(c.id, renaming.title)}
                      maxLength={120}
                      className="w-full rounded border border-neutral-300 px-2 py-0.5 text-sm"
                    />
                  </form>
                ) : confirmDelete === c.id ? (
                  <div className="flex flex-1 items-center gap-2 text-sm">
                    <span className="flex-1 truncate text-red-800">{t.deleteConfirm}</span>
                    <button type="button" onClick={() => remove(c.id)} className="rounded bg-red-600 px-2 py-0.5 text-white">
                      {t.yes}
                    </button>
                    <button type="button" onClick={() => setConfirmDelete(null)} className="rounded border border-neutral-300 px-2 py-0.5">
                      {t.no}
                    </button>
                  </div>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        patch({ chatId: c.id });
                        setView("chat");
                      }}
                      className="min-w-0 flex-1 truncate text-left text-sm"
                    >
                      {c.title}
                      <span className="block text-xs text-neutral-400">
                        {new Date(c.updated_at).toLocaleDateString(locale === "de" ? "de-DE" : "en-GB")}
                      </span>
                    </button>
                    <button type="button" onClick={() => setRenaming({ id: c.id, title: c.title })} className={iconBtn} title={t.rename} aria-label={t.rename}>
                      ✎
                    </button>
                    <button type="button" onClick={() => setConfirmDelete(c.id)} className={iconBtn} title={t.delete} aria-label={t.delete}>
                      🗑
                    </button>
                  </>
                )}
              </li>
            ))}
          </ul>
          <p className="px-2 pt-4 text-xs text-neutral-400">{t.keepHint}</p>
        </div>
      ) : (
        // ---------- conversation ----------
        <div
          className="flex-1 space-y-5 overflow-y-auto px-3 py-4"
          // On phones the chat covers the page → minimise it when a link is opened
          onClickCapture={(e) => {
            if (small && (e.target as HTMLElement).closest("a[href^='/']")) patch({ open: false });
          }}
        >
          {turns.length === 0 && (
            <div className="text-center text-sm text-neutral-600">
              <p>{t.welcome}</p>
              <div className="mt-3 flex flex-col gap-2">
                {t.examples.map((ex) => (
                  <button key={ex} type="button" onClick={() => ask(ex)} className="rounded-lg border border-neutral-300 px-3 py-1.5 hover:bg-neutral-100">
                    {ex}
                  </button>
                ))}
              </div>
            </div>
          )}
          {turns.map((turn, i) =>
            turn.role === "user" ? (
              <div key={i} className="flex justify-end">
                <div className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-sm bg-neutral-900 px-3 py-2 text-sm text-white">{turn.content}</div>
              </div>
            ) : (
              <div key={i} className="text-sm [&_.prose]:text-sm">
                {turn.content ? (
                  <MarkdownContent markdown={turn.content} />
                ) : turn.pending ? (
                  <p className="animate-pulse text-neutral-500">{t.thinking}</p>
                ) : null}
                {turn.error && <p className="mt-2 rounded-md bg-red-50 px-3 py-2 text-red-800">{turn.error}</p>}
                {!turn.pending && citedIn(turn).length > 0 && (
                  <div className="mt-2 border-t border-neutral-100 pt-2 text-xs">
                    <span className="text-neutral-500">{t.sources}: </span>
                    {citedIn(turn).map((s) => (
                      <Link key={s.n} href={`/wiki/${s.path}`} className="mr-2 inline-block text-neutral-800 underline hover:text-neutral-950">
                        [{s.n}] {s.title}
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            ),
          )}
          <div ref={endRef} />
        </div>
      )}

      {/* Input */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          ask(input);
        }}
        className="border-t border-neutral-200 p-2"
      >
        <div className="flex items-end gap-2">
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                ask(input);
              }
            }}
            rows={2}
            maxLength={4000}
            placeholder={t.placeholder}
            className="min-h-[2.5rem] w-full resize-none rounded-md border border-neutral-300 px-2 py-1.5 text-sm outline-none focus:border-neutral-900"
          />
          <button type="submit" disabled={busy || !input.trim()} className="rounded-md bg-neutral-900 px-3 py-2 text-sm font-medium text-white hover:bg-neutral-700 disabled:opacity-50">
            {busy ? "…" : t.send}
          </button>
        </div>
        <p className="mt-1 text-[11px] leading-snug text-neutral-500">{t.disclaimer}</p>
      </form>
    </div>
  );
}

// "KI-Chat" in the top navigation: opens the chat window (no page change)
export function OpenChatButton({ label }: { label: string }) {
  return (
    <button type="button" onClick={() => window.dispatchEvent(new Event(OPEN_CHAT_EVENT))} className="hover:text-neutral-900">
      {label}
    </button>
  );
}
