"use client";
// KI-Chat as a window that stays open while you move through the app (it lives in the root layout).
//  • Three sizes: floating window (move by dragging the title bar, resize at the lower right corner),
//    docked on the right side (the page moves left), or full screen.
//  • Saved chats like ChatGPT/Claude: list, open, rename, delete, new chat. Only the owner sees them.
//  • Links in answers open the page behind the chat – the chat stays open (on phones it minimises).
//  • IT-Hilfe (WICH-6.2): Dateien/Screenshots anhängen; schlägt die KI ein IT-Ticket vor, erscheint eine Karte
//    zum Prüfen und „Ticket anlegen“ – angelegt wird erst mit diesem Klick, die Dateien kommen an das Ticket.
import { oneQuestion } from "@/lib/ai/oneQuestion";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import type { Messages } from "@/i18n/config";
import { createClient } from "@/lib/supabase/client";
import { MarkdownContent } from "@/components/wiki/MarkdownContent";
import { FilePicker } from "@/components/tickets/FilePicker";
import { agentOfTurn, brokenDraft, parseChoices, parseDraft, parseEditDraft, parseTaskDraft, parseWichDraft, visibleText, type TicketDraft } from "@/lib/ai/ticketDraft";
import { EditDraftCard, TaskDraftCard, WichDraftCard } from "@/components/chat/LenaCards";
import { createTaskFromChat, createWichFromChat, editTicketFromChat } from "@/lib/ai/lenaActions";
import { AGENTS, agentLabel, agentPath } from "@/lib/ai/agents";
import { AgentAvatar } from "@/components/agents/AgentAvatar";
import { createTicketFromChat } from "@/lib/ai/chatTicket";
import { uploadTicketFiles } from "@/lib/tickets/files";
import { imagesForAI, isImage } from "@/lib/ai/chatImages";
import { CATEGORIES, PRIORITIES, SEVERITIES } from "@/lib/tickets/types";
import { SpeechQueue, startRecording, transcribeBlob, type Recorder } from "@/lib/voice/recorder";
import { detectLang } from "@/lib/voice/lang";
import { CHAT_LANG_KEY } from "@/lib/ai/answerLang";
import { isNetworkError, sleep } from "@/lib/net";
import { AppWindow, AudioLines, Bug, LifeBuoy, Paperclip, Maximize2, Menu, Minimize2, MessageCircle, Mic, PanelRight, Pencil, Plus, RotateCw, SendHorizontal, Trash2, Volume2, WifiOff, X } from "lucide-react";

import { GermanHint } from "@/components/ui/GermanHint";
type Source = { n: number; title: string; path: string };
type Turn = {
  role: "user" | "assistant";
  content: string;
  sources?: Source[] | null;
  error?: string;
  pending?: boolean;
  retry?: string; // question to send again (connection failed)
  files?: string[]; // names of files attached with this question (only shown, not saved)
  note?: string; // e.g. "waiting for internet", "connection dropped – loading answer"
};
type ChatItem = { id: string; title: string; updated_at: string };
type Mode = "float" | "side" | "full";
type Ui = { open: boolean; mode: Mode; prev?: Mode; x: number; y: number; w: number; h: number; chatId: string | null };

const UI_KEY = "ki-chat-ui";

// Only show sources the answer actually uses ([1], or a link to the page)
function citedIn(turn: Turn): Source[] {
  return (turn.sources ?? []).filter((s) => turn.content.includes(`[${s.n}]`) || turn.content.includes(`/wiki/${s.path})`));
}
const SIDE_WIDTH = 480;

export const OPEN_CHAT_EVENT = "ki-chat:open";

function loadUi(): Ui {
  const w = 460;
  const h = 680;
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
    return fitToScreen({ ...fallback, ...JSON.parse(localStorage.getItem(UI_KEY) ?? "{}") });
  } catch {
    return fallback;
  }
}

// Keep the floating window inside the visible screen. Without this, a position remembered on a big
// screen (e.g. 1,900 px from the left) was off-screen on half a screen: the chat was "open" but invisible.
function fitToScreen(u: Ui): Ui {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const w = Math.max(320, Math.min(u.w, vw - 16));
  const h = Math.max(360, Math.min(u.h, vh - 16));
  const x = Math.min(Math.max(8, u.x), Math.max(8, vw - w - 8));
  const y = Math.min(Math.max(8, u.y), Math.max(8, vh - h - 8));
  return x === u.x && y === u.y && w === u.w && h === u.h ? u : { ...u, x, y, w, h };
}

// Names of speaking languages in their own language
const LANG_NAMES: Record<string, string> = {
  de: "Deutsch", en: "English", fr: "Français", es: "Español", it: "Italiano", pt: "Português", nl: "Nederlands",
  pl: "Polski", tr: "Türkçe", ru: "Русский", uk: "Українська", ar: "العربية", hi: "हिन्दी", zh: "中文", ja: "日本語", ko: "한국어",
};
const VOICE_LANG_KEY = CHAT_LANG_KEY; // also the answer language of every assistant (Caleb, 15.12.2026)

// Texte aus dem Ticket-Bereich, die der Chat für Anhänge und die Ticket-Karte braucht
export type ChatTicketTexts = {
  files: Messages["tickets"]["files"];
  fileErrors: Messages["tickets"]["fileErrors"];
  errors: Messages["tickets"]["errors"];
  statuses: Messages["tickets"]["statuses"]; // Lena: Ticket ändern (WICH-8)
  priorities: Messages["tickets"]["priorities"];
  categories: Messages["tickets"]["categories"];
  severities: Messages["tickets"]["bug"]["severities"]; // Fehler-Ticket (BUG)
};

export function ChatWidget({
  t,
  tt,
  locale,
  voiceLanguages,
}: {
  t: Messages["chat"];
  tt: ChatTicketTexts;
  locale: "de" | "en";
  voiceLanguages: string[];
}) {
  const [ui, setUi] = useState<Ui | null>(null); // null until loaded in the browser
  // Niclas (E-Mail 7, S1): the button covers the answers on "Bei mir" on the phone → not on these pages
  const onInbox = (usePathname() ?? "").startsWith("/bei-mir");
  const [view, setView] = useState<"chat" | "list">("chat");
  const [chats, setChats] = useState<ChatItem[]>([]);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [files, setFiles] = useState<File[]>([]); // Anhänge für das nächste Ticket (bleiben im Browser)
  const [fileError, setFileError] = useState("");
  const [renaming, setRenaming] = useState<{ id: string; title: string } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [small, setSmall] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const endRef = useRef<HTMLDivElement>(null);

  // ---------- window state (remembered in this browser) ----------
  useEffect(() => {
    setUi(loadUi());
    const onResize = () => {
      setSmall(window.innerWidth < 768);
      setUi((u) => (u ? fitToScreen(u) : u)); // window got smaller → pull the chat back into view
    };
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
        chatIdRef.current = null;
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

  // Refs: the conversation loop runs across many renders and must see the current values
  const chatIdRef = useRef<string | null>(null);
  const busyRef = useRef(false);
  // Follow the open chat exactly – including "no chat" after ＋ (before: "??" kept the old chat,
  // so a new chat was written into the previous one)
  if (ui) chatIdRef.current = ui.chatId;

  // ---------- bad internet ----------
  const [online, setOnline] = useState(true);
  const queuedRef = useRef<string | null>(null); // question waiting for the internet to come back
  const askRef = useRef<(q: string) => Promise<string>>(async () => "");
  useEffect(() => {
    setOnline(navigator.onLine);
    const up = () => {
      setOnline(true);
      const q = queuedRef.current;
      if (q) {
        queuedRef.current = null;
        // remove the waiting question + placeholder; ask() adds the question again and sends it
        setTurns((all) => (all.length >= 2 && all[all.length - 1].note ? all.slice(0, -2) : all));
        askRef.current(q);
      }
    };
    const down = () => setOnline(false);
    window.addEventListener("online", up);
    window.addEventListener("offline", down);
    return () => {
      window.removeEventListener("online", up);
      window.removeEventListener("offline", down);
    };
  }, []);

  // The connection dropped while the answer was coming: the server finishes and saves it –
  // check the saved chat every few seconds (up to 2 minutes) and show the answer when it's there.
  async function recoverAnswer(id: string, question: string) {
    const supabase = createClient();
    for (let i = 0; i < 40; i++) {
      await sleep(3000);
      if (chatIdRef.current !== id) return; // another chat was opened
      const { data, error } = await supabase.from("ai_messages").select("role, content, sources").eq("chat_id", id).order("id").limit(500);
      if (error || !data) continue;
      const rows = data as Turn[];
      const last = rows[rows.length - 1];
      const before = rows[rows.length - 2];
      if (last?.role === "assistant" && before?.role === "user" && before.content === question) {
        if (!busyRef.current) setTurns(rows);
        return;
      }
    }
    update((a) => ({ ...a, note: undefined, error: t.errors.network, retry: question }));
  }

  // Nach „Anlegen“ (Felix oder Lena): angehängte Dateien an das neue Ticket, Bestätigung im Chat (WICH-6.2, WICH-8).
  // Gibt "" zurück, wenn alles geklappt hat, sonst die Fehlermeldung für die Karte.
  async function afterCreate(res: { ok: true; id: string; key: string; message: string } | { ok: false; error: string }, withFiles = true): Promise<string> {
    if (!res.ok) return tt.errors[res.error as keyof typeof tt.errors] ?? tt.errors.generic;
    let note = "";
    if (withFiles && files.length) {
      try {
        await uploadTicketFiles(res.id, files);
      } catch {
        note = `\n\n${t.ticket.filesFailed}`;
      }
    }
    if (withFiles) setFiles([]);
    setTurns((all) => [...all, { role: "assistant", content: res.message + note }]);
    loadChats();
    return "";
  }

  async function ask(question: string, onDelta?: (text: string) => void): Promise<string> {
    const q = question.trim();
    if (!q || busyRef.current) return "";
    setView("chat");
    // No internet at all: keep the question and send it as soon as the connection is back
    if (!navigator.onLine) {
      queuedRef.current = q;
      setTurns((all) => [...all.filter((x) => !x.error), { role: "user", content: q }, { role: "assistant", content: "", note: t.waitingOnline }]);
      setInput("");
      return "";
    }
    busyRef.current = true;
    let answer = "";
    let gotChat = false;
    const attached = files.map((f) => f.name || "Screenshot");
    setTurns((all) => [...all.filter((x) => !x.error), { role: "user", content: q, files: attached.length ? attached : undefined }, { role: "assistant", content: "", pending: true }]);
    setInput("");
    setBusy(true);
    // Screenshots liest die KI mit (WICH-6.5) – solange sie angehängt sind, bei jeder Frage (verkleinert, nicht gespeichert)
    const images = await imagesForAI(files).catch(() => [] as string[]);
    try {
      // Send – if the connection fails before an answer comes, try once more (the server saves the question only once)
      let res: Response | null = null;
      for (let attempt = 0; attempt < 2 && !res; attempt++) {
        try {
          res = await fetch("/api/chat", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ chatId: chatIdRef.current, message: q, locale, lang: voiceLangRef.current, attachments: attached, images }),
          });
        } catch (e) {
          if (attempt === 1 || !isNetworkError(e)) throw e;
          await sleep(1500);
        }
      }
      if (!res?.body) throw new Error("no body");
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      try {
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
              gotChat = true;
              loadedFor.current = ev.id;
              chatIdRef.current = ev.id;
              patch({ chatId: ev.id });
            } else if (ev.type === "sources") {
              update((a) => ({ ...a, sources: ev.sources }));
            } else if (ev.type === "delta") {
              // Vorlesen nur den sichtbaren Text – nie den Ticket-Vorschlag-Block
              const before = visibleText(answer);
              answer += ev.text;
              const spoken = visibleText(answer).slice(before.length);
              if (spoken) onDelta?.(spoken);
              update((a) => ({ ...a, content: a.content + ev.text }));
            } else if (ev.type === "error") {
              const key = (ev.error in t.errors ? ev.error : "ai") as keyof typeof t.errors;
              update((a) => ({ ...a, error: t.errors[key], pending: false, retry: key === "ai" ? q : undefined }));
            }
          }
        }
      } catch (e) {
        // Connection dropped in the middle of the answer → the server still finishes; fetch it afterwards
        if (gotChat && chatIdRef.current) {
          update((a) => ({ ...a, note: t.recovering }));
          recoverAnswer(chatIdRef.current, q);
          return answer;
        }
        throw e;
      }
    } catch (e) {
      // Nothing arrived: keep the question (box + "Erneut senden")
      const network = isNetworkError(e) || !navigator.onLine;
      update((a) => ({ ...a, error: network ? t.errors.network : t.errors.ai, retry: q }));
      setInput((cur) => cur || q);
    } finally {
      update((a) => ({ ...a, pending: false }));
      busyRef.current = false;
      setBusy(false);
      loadChats();
    }
    return answer;
  }
  askRef.current = (q: string) => ask(q);

  // ---------- voice: which language do I speak? (remembered in this browser) ----------
  const [voiceLang, setVoiceLangState] = useState<string>(() => (voiceLanguages.includes(locale) ? locale : voiceLanguages[0]));
  const voiceLangRef = useRef(voiceLang);
  useEffect(() => {
    try {
      const saved = localStorage.getItem(VOICE_LANG_KEY);
      if (saved && voiceLanguages.includes(saved)) {
        voiceLangRef.current = saved;
        setVoiceLangState(saved);
      }
    } catch {
      /* ignore */
    }
  }, [voiceLanguages]);
  const setVoiceLang = (l: string) => {
    voiceLangRef.current = l;
    setVoiceLangState(l);
    try {
      localStorage.setItem(VOICE_LANG_KEY, l);
    } catch {
      /* ignore */
    }
  };
  const langPicker =
    voiceLanguages.length > 1 ? (
      <select
        value={voiceLang}
        onChange={(e) => setVoiceLang(e.target.value)}
        title={t.voice.language}
        aria-label={t.voice.language}
        className="rounded-full border border-neutral-300 bg-white px-2 py-1.5 text-xs"
      >
        {voiceLanguages.map((l) => (
          <option key={l} value={l}>
            {l.toUpperCase()} – {LANG_NAMES[l] ?? l}
          </option>
        ))}
      </select>
    ) : null;

  // ---------- voice: dictate (hold Ctrl + Space, or 🎤) ----------
  const [dictation, setDictation] = useState<"idle" | "recording" | "transcribing">("idle");
  const [level, setLevel] = useState(0);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const dictRef = useRef<Recorder | null>(null);
  const keptWav = useRef<Blob | null>(null); // recording kept after a connection problem → "Aufnahme erneut senden"
  const [hasKept, setHasKept] = useState(false);
  const dictStateRef = useRef<"idle" | "recording" | "transcribing">("idle");
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const setDict = (s: "idle" | "recording" | "transcribing") => {
    dictStateRef.current = s;
    setDictation(s);
  };

  async function startDictation() {
    if (dictStateRef.current !== "idle" || convRef.current) return;
    setVoiceError(null);
    setDict("recording");
    try {
      dictRef.current = await startRecording({ onLevel: setLevel, onLimit: () => stopDictation() });
      if ((dictStateRef.current as string) !== "recording") dictRef.current.cancel(); // released before the mic was ready
    } catch {
      setDict("idle");
      setVoiceError(t.voice.micDenied);
    }
  }

  async function stopDictation() {
    if (dictStateRef.current !== "recording") return;
    const rec = dictRef.current;
    dictRef.current = null;
    if (!rec) return setDict("idle");
    setDict("transcribing");
    setLevel(0);
    await transcribeToInput(await rec.stop());
  }

  // Recording → text in the input box. On a connection problem the recording is kept for "erneut senden".
  async function transcribeToInput(wav: Blob) {
    setDict("transcribing");
    setVoiceError(null);
    const result = await transcribeBlob(wav, voiceLangRef.current);
    setDict("idle");
    if (result.error) {
      if (result.error === "network" || result.error === "failed") {
        keptWav.current = wav;
        setHasKept(true);
      }
      return setVoiceError(t.voice.errors[(result.error in t.voice.errors ? result.error : "failed") as keyof typeof t.voice.errors]);
    }
    keptWav.current = null;
    setHasKept(false);
    if (result.text) {
      setInput((cur) => (cur.trim() ? `${cur.trimEnd()} ${result.text}` : result.text!));
      setTimeout(() => inputRef.current?.focus(), 0);
    }
  }

  // Shortcut anywhere in the app: hold Ctrl + Space = talk, release = text in the chat
  const startRef = useRef(startDictation);
  const stopRef = useRef(stopDictation);
  startRef.current = startDictation;
  stopRef.current = stopDictation;
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.code === "Space" && e.ctrlKey && !e.altKey && !e.metaKey) {
        e.preventDefault();
        if (e.repeat) return;
        patch({ open: true });
        setView("chat");
        startRef.current();
      }
    };
    const up = (e: KeyboardEvent) => {
      if (dictStateRef.current === "recording" && (e.code === "Space" || e.key === "Control")) stopRef.current();
    };
    const blur = () => {
      if (dictStateRef.current === "recording") stopRef.current();
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
    };
  }, [patch]);

  // ---------- voice: conversation (🎙, hands-free, answers out loud) ----------
  const [conv, setConv] = useState<null | "listening" | "thinking" | "speaking">(null);
  const convRef = useRef(false);
  const convRec = useRef<Recorder | null>(null);
  const endListening = useRef<(() => void) | null>(null);
  const speaker = useRef<{ stop: () => void } | null>(null);

  async function startConversation() {
    if (convRef.current || dictStateRef.current !== "idle") return;
    convRef.current = true;
    setVoiceError(null);
    setView("chat");
    while (convRef.current) {
      // 1. listen until a pause (or "Fertig")
      setConv("listening");
      let rec: Recorder;
      const heard = new Promise<void>((resolve) => (endListening.current = resolve));
      try {
        rec = await startRecording({ onLevel: setLevel, onSilence: () => endListening.current?.(), onLimit: () => endListening.current?.(), maxSeconds: 90 });
      } catch {
        setVoiceError(t.voice.micDenied);
        break;
      }
      convRec.current = rec;
      await heard;
      convRec.current = null;
      const wav = await rec.stop();
      setLevel(0);
      if (!convRef.current) break;
      // 2. text → answer
      setConv("thinking");
      const result = await transcribeBlob(wav, voiceLangRef.current);
      if (!convRef.current) break;
      if (result.error) {
        if (result.error === "network" || result.error === "failed") {
          keptWav.current = wav; // keep what was said → "Aufnahme erneut senden" puts it into the box
          setHasKept(true);
        }
        setVoiceError(t.voice.errors[(result.error in t.voice.errors ? result.error : "failed") as keyof typeof t.voice.errors]);
        break;
      }
      if (!result.text) continue; // nothing understood → listen again
      // 3. answer: read aloud sentence by sentence WHILE it is still being written
      const spoken = voiceLangRef.current;
      const voice = new SpeechQueue(spoken === "de" || spoken === "en" ? spoken : detectLang(result.text, locale));
      speaker.current = voice;
      let started = false;
      const answer = await ask(result.text, (piece) => {
        voice.push(piece);
        if (!started) {
          started = true;
          setConv("speaking");
        }
      });
      voice.end();
      if (!convRef.current || !answer) {
        voice.stop();
        break;
      }
      setConv("speaking");
      await voice.done;
      speaker.current = null;
    }
    endConversation();
  }

  function endConversation() {
    convRef.current = false;
    endListening.current?.();
    convRec.current?.cancel();
    convRec.current = null;
    speaker.current?.stop();
    speaker.current = null;
    setLevel(0);
    setConv(null);
  }

  // Stop everything when the window is closed
  useEffect(() => {
    if (ui && !ui.open && convRef.current) endConversation();
  }, [ui?.open]); // eslint-disable-line react-hooks/exhaustive-deps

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
    if (ui?.chatId === id) {
      chatIdRef.current = null;
      patch({ chatId: null });
    }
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
  // S1 (Niclas): on "Bei mir" the button lies over the answers on the phone, so no chat there – open or closed
  if (onInbox) return null;

  // ---------- closed: round button ----------
  if (!ui.open) {
    return (
      <button
        type="button"
        onClick={() => patch({ open: true })}
        className="fixed bottom-5 right-5 z-40 flex items-center gap-2 rounded-full bg-neutral-900 px-4 py-3 text-sm font-medium text-white shadow-lg hover:bg-neutral-700"
      >
        <MessageCircle className="h-4 w-4" aria-hidden /> {t.title}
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
          <Menu className="h-4 w-4" aria-hidden />
        </button>
        <span className="min-w-0 flex-1 truncate px-1 text-sm font-semibold">
          {view === "list" ? t.chats : current?.title ?? t.newChat}
        </span>
        {!online && (
          <span className="rounded bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-900" title={t.offlineHint}>
            <WifiOff className="mr-1 inline h-3.5 w-3.5 align-[-2px]" aria-hidden />{t.offline}
          </span>
        )}
        <button
          type="button"
          onClick={() => {
            chatIdRef.current = null; // new chat: the next question creates it
            patch({ chatId: null });
            setView("chat");
          }}
          disabled={busy}
          className={iconBtn}
          title={t.newChat}
          aria-label={t.newChat}
        >
          <Plus className="h-4 w-4" aria-hidden />
        </button>
        {!small && (
          <>
            {/* only the views you can switch TO; in full screen just "leave full screen" (back to the view before) */}
            {mode === "full" ? (
              <button type="button" onClick={() => patch({ mode: ui.prev && ui.prev !== "full" ? ui.prev : "side" })} className={iconBtn} title={t.modeExitFull} aria-label={t.modeExitFull}>
                <Minimize2 className="h-4 w-4" aria-hidden />
              </button>
            ) : (
              <>
                {mode !== "float" && (
                  <button type="button" onClick={() => patch({ mode: "float" })} className={iconBtn} title={t.modeFloat} aria-label={t.modeFloat}>
                    <AppWindow className="h-4 w-4" aria-hidden />
                  </button>
                )}
                {mode !== "side" && (
                  <button type="button" onClick={() => patch({ mode: "side" })} className={iconBtn} title={t.modeSide} aria-label={t.modeSide}>
                    <PanelRight className="h-4 w-4" aria-hidden />
                  </button>
                )}
                <button type="button" onClick={() => patch({ mode: "full", prev: mode })} className={iconBtn} title={t.modeFull} aria-label={t.modeFull}>
                  <Maximize2 className="h-4 w-4" aria-hidden />
                </button>
              </>
            )}
          </>
        )}
        <button type="button" onClick={() => patch({ open: false })} className={iconBtn} title={t.close} aria-label={t.close}>
          <X className="h-4 w-4" aria-hidden />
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
                        chatIdRef.current = c.id;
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
                      <Pencil className="h-3.5 w-3.5" aria-hidden />
                    </button>
                    <button type="button" onClick={() => setConfirmDelete(c.id)} className={iconBtn} title={t.delete} aria-label={t.delete}>
                      <Trash2 className="h-3.5 w-3.5" aria-hidden />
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
              <div key={i} className="flex flex-col items-end gap-1">
                <div className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-sm bg-neutral-900 px-3 py-2 text-sm text-white">{turn.content}</div>
                {turn.files && (
                  <p className="max-w-[85%] truncate text-[11px] text-neutral-500">
                    <Paperclip className="mr-1 inline h-3 w-3 align-[-2px]" aria-hidden />
                    {turn.files.join(", ")}
                  </p>
                )}
              </div>
            ) : (
              <div key={i} className="text-sm [&_.prose]:text-sm">
                {/* Antwortet ein KI-Agent (z. B. Felix bei IT-Problemen), steht er mit Bild und Name darüber (WICH-6.7) */}
                {agentOfTurn(turn.content) && (
                  <Link
                    href={agentPath(agentOfTurn(turn.content)!)}
                    className="mb-1.5 flex w-fit items-center gap-2 text-xs font-semibold text-neutral-800 hover:text-brand"
                  >
                    <AgentAvatar agent={AGENTS[agentOfTurn(turn.content)!]} size="sm" />
                    <span>
                      {agentLabel(AGENTS[agentOfTurn(turn.content)!])}
                      <span className="ml-1 font-normal text-neutral-500">· {t.agentRoles[agentOfTurn(turn.content)!]}</span>
                    </span>
                  </Link>
                )}
                {visibleText(turn.content) ? (
                  <MarkdownContent markdown={oneQuestion(visibleText(turn.content))} />
                ) : turn.pending ? (
                  // Wartetext je nach Schritt: erst „Einen Moment …“, nach der Suche „Liest 3 Wiki-Seiten …“ bzw. „Schreibt …“
                  <p className="animate-pulse text-neutral-500">
                    {!turn.sources ? t.thinking : turn.sources.length === 1 ? t.readingPage : turn.sources.length ? t.readingPages.replace("{n}", String(turn.sources.length)) : t.writing}
                  </p>
                ) : null}
                {!turn.pending && parseDraft(turn.content) && (
                  <TicketDraftCard
                    key={`${i}:${turn.content.length}`}
                    draft={parseDraft(turn.content)!}
                    active={i === turns.length - 1 && !busy}
                    files={files}
                    t={t.ticket}
                    tt={tt}
                    onCreate={async (d) => {
                      const res = await createTicketFromChat({
                        chatId: chatIdRef.current,
                        kind: d.kind,
                        title: d.title,
                        description: d.description,
                        category: d.category,
                        priority: d.priority,
                        answers: Object.fromEntries(
                          Object.entries(
                            d.kind === "bug"
                              ? {
                                  ...d.answers,
                                  page: d.answers.page || window.location.pathname,
                                  browser: navigator.userAgent.slice(0, 300),
                                  screen: `${window.innerWidth} × ${window.innerHeight}`,
                                  language: locale,
                                }
                              : d.answers,
                          ).filter(([, v]) => v),
                        ) as Record<string, string>,
                        locale,
                      });
                      return afterCreate(res);
                    }}
                  />
                )}
                {/* Lena (WICH-8): Aufgabe (AUF) oder WICH-Ticket – nur in ihren Antworten */}
                {!turn.pending && agentOfTurn(turn.content) === "lena" && parseTaskDraft(turn.content) && (
                  <TaskDraftCard
                    key={`t${i}:${turn.content.length}`}
                    draft={parseTaskDraft(turn.content)!}
                    active={i === turns.length - 1 && !busy}
                    files={files}
                    t={t.lena}
                    priorities={tt.priorities}
                    onCreate={async (d) => afterCreate(await createTaskFromChat({ chatId: chatIdRef.current, ...d, locale }))}
                  />
                )}
                {!turn.pending && agentOfTurn(turn.content) === "lena" && parseEditDraft(turn.content) && (
                  <EditDraftCard
                    key={`e${i}:${turn.content.length}`}
                    draft={parseEditDraft(turn.content)!}
                    active={i === turns.length - 1 && !busy}
                    t={t.lena}
                    statuses={tt.statuses}
                    priorities={tt.priorities}
                    onApply={async (d) => afterCreate(await editTicketFromChat({ chatId: chatIdRef.current, ...d, locale }), false)}
                  />
                )}
                {!turn.pending && agentOfTurn(turn.content) === "lena" && !parseTaskDraft(turn.content) && parseWichDraft(turn.content) && (
                  <WichDraftCard
                    key={`w${i}:${turn.content.length}`}
                    draft={parseWichDraft(turn.content)!}
                    active={i === turns.length - 1 && !busy}
                    files={files}
                    t={t.lena}
                    priorities={tt.priorities}
                    onCreate={async (d) => afterCreate(await createWichFromChat({ chatId: chatIdRef.current, ...d, locale }))}
                  />
                )}
                {/* Antwort-Knöpfe unter der letzten Rückfrage (<auswahl>) – Klick schickt den Text; frei antworten geht weiter */}
                {!turn.pending && turn.role === "assistant" && i === turns.length - 1 && !busy && parseChoices(turn.content).length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {parseChoices(turn.content).map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => ask(c)}
                        className="rounded-full border border-brand/40 bg-white px-3 py-1 text-xs font-medium text-brand hover:bg-brand/10"
                      >
                        {c}
                      </button>
                    ))}
                  </div>
                )}
                {/* Block begonnen, aber abgeschnitten oder unlesbar: sagen statt still nichts zeigen (Bug 30.11.2026) */}
                {!turn.pending && brokenDraft(turn.content) && (
                  <div className="mt-2 flex flex-wrap items-center gap-2 rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-900">
                    <span className="flex-1">{t.lena.brokenDraft}</span>
                    {i === turns.length - 1 && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => ask(t.lena.resendText)}
                        className="rounded-md border border-amber-300 bg-white px-3 py-1 font-medium hover:bg-amber-100 disabled:opacity-50"
                      >
                        <RotateCw className="mr-1 inline h-3 w-3 align-[-1px]" aria-hidden />
                        {t.lena.resend}
                      </button>
                    )}
                  </div>
                )}
                {turn.note && <p className="mt-2 animate-pulse rounded-md bg-amber-50 px-3 py-2 text-amber-900"><WifiOff className="mr-1 inline h-3.5 w-3.5 align-[-2px]" aria-hidden />{turn.note}</p>}
                {turn.error && (
                  <div className="mt-2 flex flex-wrap items-center gap-2 rounded-md bg-red-50 px-3 py-2 text-red-800">
                    <span className="flex-1">{turn.error}</span>
                    {turn.retry && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          const q = turn.retry!;
                          setTurns((all) => all.slice(0, -2)); // remove the failed question + error, ask again
                          setInput("");
                          ask(q);
                        }}
                        className="rounded-md border border-red-300 bg-white px-3 py-1 text-xs font-medium hover:bg-red-100 disabled:opacity-50"
                      >
                        <RotateCw className="mr-1 inline h-3 w-3 align-[-1px]" aria-hidden />{t.retry}
                      </button>
                    )}
                  </div>
                )}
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

      {/* Conversation mode: status instead of the input */}
      {conv ? (
        <div className="border-t border-neutral-200 p-3">
          <div className="flex items-center gap-3">
            <span
              aria-hidden
              className={
                "flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-xl transition-transform " +
                (conv === "listening" ? "bg-red-100" : conv === "speaking" ? "bg-blue-100" : "bg-neutral-100 animate-pulse")
              }
              style={conv === "listening" ? { transform: `scale(${1 + level * 0.6})` } : undefined}
            >
              {conv === "listening" ? <Mic className="h-5 w-5" aria-hidden /> : conv === "speaking" ? <Volume2 className="h-5 w-5" aria-hidden /> : "…"}
            </span>
            <p className="flex-1 text-sm font-medium">
              {conv === "listening" ? t.voice.listening : conv === "speaking" ? t.voice.speaking : t.voice.thinking}
            </p>
            {conv === "listening" && langPicker}
            {conv === "listening" && (
              <button type="button" onClick={() => endListening.current?.()} className="rounded-md border border-neutral-300 px-3 py-1.5 text-sm hover:bg-neutral-100">
                {t.voice.done}
              </button>
            )}
            {conv === "speaking" && (
              <button type="button" onClick={() => speaker.current?.stop()} className="rounded-md border border-neutral-300 px-3 py-1.5 text-sm hover:bg-neutral-100">
                {t.voice.interrupt}
              </button>
            )}
            <button type="button" onClick={endConversation} className="rounded-md bg-red-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-red-700">
              {t.voice.end}
            </button>
          </div>
          {voiceError && <p className="mt-2 text-xs text-red-700">{voiceError}</p>}
        </div>
      ) : (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          ask(input);
        }}
        className="space-y-2 border-t border-neutral-200 bg-neutral-50 p-3"
      >
        <textarea
          ref={inputRef}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              ask(input);
            }
          }}
          rows={3}
          maxLength={4000}
          placeholder={dictation === "recording" ? t.voice.listening : dictation === "transcribing" ? t.voice.transcribing : t.placeholder}
          className={
            "block min-h-[5.5rem] w-full resize-y rounded-lg border bg-white px-3 py-2 text-sm outline-none focus:border-neutral-900 " +
            (dictation === "recording" ? "border-red-400" : "border-neutral-300")
          }
        />
        <GermanHint />
        {/* Screenshots/Dateien: klicken, in das Chatfenster ziehen oder mit Strg + V einfügen – sie kommen an das Ticket */}
        <FilePicker
          files={files}
          onChange={(f) => {
            setFiles(f);
            setFileError("");
          }}
          onError={(c) => setFileError(tt.fileErrors[c as keyof typeof tt.fileErrors] ?? tt.fileErrors.failed)}
          t={tt.files}
        />
        {fileError && <p className="text-xs text-red-700">{fileError}</p>}
        {files.some(isImage) && <p className="text-[11px] text-neutral-500">{t.imageHint}</p>}
        <div className="flex flex-wrap items-center gap-2">
          {/* Voice conversation – clearly visible */}
          <button
            type="button"
            onClick={startConversation}
            disabled={busy || dictation !== "idle"}
            className="inline-flex items-center gap-1.5 rounded-full bg-blue-600 px-3 py-1.5 text-sm font-medium text-white shadow-sm hover:bg-blue-700 disabled:opacity-50"
          >
            <AudioLines className="h-4 w-4" aria-hidden /> {t.voice.startConversation}
          </button>
          {/* Dictate */}
          <button
            type="button"
            onClick={() => (dictation === "recording" ? stopDictation() : startDictation())}
            disabled={dictation === "transcribing"}
            title={`${t.voice.dictate} (${t.voice.shortcut})`}
            className={
              "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm disabled:opacity-50 " +
              (dictation === "recording" ? "border-red-400 bg-red-50 text-red-700" : "border-neutral-300 bg-white hover:bg-neutral-100")
            }
            style={dictation === "recording" ? { boxShadow: `0 0 0 ${2 + level * 6}px rgba(220,38,38,0.25)` } : undefined}
          >
            <Mic className="h-4 w-4" aria-hidden /> {dictation === "recording" ? t.voice.stopDictate : dictation === "transcribing" ? "…" : t.voice.dictate}
          </button>
          {langPicker}
          <button
            type="submit"
            disabled={busy || !input.trim()}
            className="ml-auto rounded-lg bg-neutral-900 px-4 py-1.5 text-sm font-medium text-white hover:bg-neutral-700 disabled:opacity-40"
          >
            {busy ? "…" : (<span className="inline-flex items-center gap-1.5">{t.send} <SendHorizontal className="h-4 w-4" aria-hidden /></span>)}
          </button>
        </div>
        {voiceError && (
          <p className="flex flex-wrap items-center gap-2 text-xs text-red-700">
            {voiceError}
            {hasKept && dictation === "idle" && (
              <button
                type="button"
                onClick={() => keptWav.current && transcribeToInput(keptWav.current)}
                className="rounded-md border border-red-300 bg-white px-2 py-0.5 font-medium hover:bg-red-50"
              >
                <RotateCw className="mr-1 inline h-3 w-3 align-[-1px]" aria-hidden />{t.voice.resend}
              </button>
            )}
          </p>
        )}
        <p className="text-[11px] text-neutral-500">{t.voice.hint}</p>
        <p className="text-[11px] leading-snug text-neutral-400">{t.disclaimer}</p>
      </form>
      )}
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

// Karte „IT-Ticket anlegen?“ unter einer KI-Antwort mit Ticket-Vorschlag (WICH-6.2).
// Nur die neueste Karte ist aktiv; angelegt wird erst mit dem Klick – vorher kann man alles ändern.
function TicketDraftCard({
  draft,
  active,
  files,
  t,
  tt,
  onCreate,
}: {
  draft: TicketDraft;
  active: boolean;
  files: File[];
  t: Messages["chat"]["ticket"];
  tt: ChatTicketTexts;
  onCreate: (d: TicketDraft) => Promise<string>; // "" = ok, sonst Fehlermeldung
}) {
  const [d, setD] = useState<TicketDraft>(draft);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const field = "field mt-1 block w-full py-1.5 text-sm";

  if (!active) {
    return (
      <p className="mt-2 flex items-center gap-1.5 rounded-md border border-neutral-200 px-3 py-2 text-xs text-neutral-500">
        <LifeBuoy className="h-3.5 w-3.5 shrink-0" aria-hidden /> {t.proposal}: {draft.title}
      </p>
    );
  }
  return (
    <div className="mt-3 space-y-2 rounded-lg border border-brand/40 bg-brand/5 p-3">
      <p className="flex items-center gap-1.5 text-sm font-semibold text-neutral-900">
        {d.kind === "bug" ? <Bug className="h-4 w-4 text-brand" aria-hidden /> : <LifeBuoy className="h-4 w-4 text-brand" aria-hidden />}{" "}
        {d.kind === "bug" ? t.bugTitle : t.title}
      </p>
      {/* Art: IT-Problem oder Fehler in Wich Intern – die Person kann umstellen */}
      <label className="block text-xs font-medium text-neutral-700">
        {t.fieldKind}
        <select value={d.kind} onChange={(e) => setD({ ...d, kind: e.target.value as TicketDraft["kind"] })} className={field}>
          <option value="it">{t.kindIt}</option>
          <option value="bug">{t.kindBug}</option>
        </select>
      </label>
      <label className="block text-xs font-medium text-neutral-700">
        {t.fieldTitle}
        <input value={d.title} maxLength={200} onChange={(e) => setD({ ...d, title: e.target.value })} className={field} />
      </label>
      <label className="block text-xs font-medium text-neutral-700">
        {t.fieldDescription}
        <textarea value={d.description} rows={4} maxLength={10000} onChange={(e) => setD({ ...d, description: e.target.value })} className={field} />
      </label>
      {d.kind === "bug" ? (
        <label className="block text-xs font-medium text-neutral-700">
          {t.fieldSeverity}
          <select
            value={d.answers.severity ?? "stoert"}
            onChange={(e) => setD({ ...d, answers: { ...d.answers, severity: e.target.value as TicketDraft["answers"]["severity"] } })}
            className={field}
          >
            {SEVERITIES.map((sv) => (
              <option key={sv} value={sv}>
                {tt.severities[sv]}
              </option>
            ))}
          </select>
        </label>
      ) : (
      <div className="grid grid-cols-2 gap-2">
        <label className="block text-xs font-medium text-neutral-700">
          {t.fieldCategory}
          <select value={d.category} onChange={(e) => setD({ ...d, category: e.target.value as TicketDraft["category"] })} className={field}>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {tt.categories[c]}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-xs font-medium text-neutral-700">
          {t.fieldPriority}
          <select value={d.priority} onChange={(e) => setD({ ...d, priority: e.target.value as TicketDraft["priority"] })} className={field}>
            {PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {tt.priorities[p]}
              </option>
            ))}
          </select>
        </label>
      </div>
      )}
      <p className="text-xs text-neutral-600">
        <Paperclip className="mr-1 inline h-3 w-3 align-[-2px]" aria-hidden />
        {files.length ? `${t.withFiles}: ${files.map((f) => f.name || "Screenshot").join(", ")}` : t.noFiles}
      </p>
      {error && <p className="rounded-md bg-red-50 px-2 py-1 text-xs text-red-800">{error}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={busy || !d.title.trim()}
          onClick={async () => {
            setBusy(true);
            setError("");
            const err = await onCreate(d);
            if (err) {
              setError(err);
              setBusy(false);
            }
          }}
          className="btn btn-primary px-3 py-1.5 text-sm disabled:opacity-50"
        >
          {busy ? t.creating : t.create}
        </button>
        <span className="text-[11px] text-neutral-500">{t.changeHint}</span>
      </div>
    </div>
  );
}
