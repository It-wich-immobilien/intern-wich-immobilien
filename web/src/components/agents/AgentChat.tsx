"use client";
// Gespräch mit einem KI-Agenten (WICH-6.7) – auf seiner Profilseite, nur für Admins.
// Fragen tippen oder diktieren (Mikrofon), Antworten auf Wunsch vorlesen lassen.
// Der Agent antwortet nur aus Profil, Regeln, Protokoll und Stand-up (siehe app/api/agent-chat). Nichts wird gespeichert.
import { useEffect, useRef, useState } from "react";
import { Mic, Send, Square, Volume2, VolumeX } from "lucide-react";
import { MarkdownContent } from "@/components/wiki/MarkdownContent";
import { oneQuestion } from "@/lib/ai/oneQuestion";
import { CHAT_LANG_KEY } from "@/lib/ai/answerLang";
import { AgentAvatar } from "@/components/agents/AgentAvatar";
import { startRecording, transcribeBlob, speakText, type Recorder } from "@/lib/voice/recorder";
import { agentLabel, type Agent } from "@/lib/ai/agents";
import type { Messages } from "@/i18n/config";

import { GermanHint } from "@/components/ui/GermanHint";
type Turn = { role: "user" | "assistant"; content: string };

export function AgentChat({ agent, t, badge, locale }: { agent: Agent; t: Messages["agents"]["chat"]; badge: string; locale: "de" | "en" }) {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [rec, setRec] = useState<"idle" | "recording" | "transcribing">("idle");
  const [readAloud, setReadAloud] = useState(false);
  const recorder = useRef<Recorder | null>(null);
  const speaking = useRef<{ stop: () => void } | null>(null);
  // chat language = the picker next to "Diktieren" in the KI chat (one setting for text and dictation)
  const chatLangRef = useRef<string>(locale);
  useEffect(() => {
    try {
      const saved = localStorage.getItem(CHAT_LANG_KEY);
      if (saved && /^[a-z]{2}$/.test(saved)) chatLangRef.current = saved;
    } catch {
      /* ignore */
    }
  }, []);
  const speakLang = (): "de" | "en" => (chatLangRef.current === "en" ? "en" : chatLangRef.current === "de" ? "de" : locale);
  const fill = (s: string) => s.replaceAll("{name}", agentLabel(agent));

  async function ask(q: string) {
    const question = q.trim();
    if (!question || busy) return;
    speaking.current?.stop();
    setError("");
    setInput("");
    const history: Turn[] = [...turns, { role: "user", content: question }];
    setTurns([...history, { role: "assistant", content: "" }]);
    setBusy(true);
    let answer = "";
    try {
      const res = await fetch("/api/agent-chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ agent: agent.id, locale, lang: chatLangRef.current, messages: history }),
      });
      if (!res.ok || !res.body) throw new Error(String(res.status));
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        answer += decoder.decode(value, { stream: true });
        setTurns([...history, { role: "assistant", content: oneQuestion(answer) }]); // T1: one question per message
      }
      if (readAloud && answer.trim()) speaking.current = speakText(answer, speakLang());
    } catch {
      setError(t.error);
      setTurns(history);
    } finally {
      setBusy(false);
    }
  }

  async function toggleMic() {
    if (rec === "recording") {
      const r = recorder.current;
      recorder.current = null;
      if (!r) return setRec("idle");
      setRec("transcribing");
      const result = await transcribeBlob(await r.stop(), chatLangRef.current);
      setRec("idle");
      if (result.error) return setError(t.micError);
      if (result.text) await ask(result.text);
      return;
    }
    if (rec !== "idle") return;
    setError("");
    try {
      setRec("recording");
      recorder.current = await startRecording({ onLimit: () => toggleMic() });
    } catch {
      setRec("idle");
      setError(t.micError);
    }
  }

  return (
    <section className="card space-y-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">{fill(t.title)}</h2>
        <button
          type="button"
          onClick={() => {
            if (readAloud) speaking.current?.stop();
            setReadAloud(!readAloud);
          }}
          aria-pressed={readAloud}
          className={"inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-xs " + (readAloud ? "border-brand bg-brand/10 text-brand" : "border-neutral-300 text-neutral-600")}
        >
          {readAloud ? <Volume2 className="h-3.5 w-3.5" aria-hidden /> : <VolumeX className="h-3.5 w-3.5" aria-hidden />} {t.readAloud}
        </button>
      </div>
      <p className="text-xs text-neutral-500">{fill(t.intro)}</p>

      {turns.length === 0 ? (
        <div className="flex flex-wrap gap-2">
          {t.examples.map((q) => (
            <button key={q} type="button" onClick={() => ask(q)} className="rounded-full bg-neutral-100 px-3 py-1 text-sm text-neutral-700 hover:bg-neutral-200">
              {q}
            </button>
          ))}
        </div>
      ) : (
        <div className="max-h-[28rem] space-y-3 overflow-y-auto pr-1">
          {turns.map((turn, i) =>
            turn.role === "user" ? (
              <div key={i} className="flex justify-end">
                <div className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-sm bg-neutral-900 px-3 py-2 text-sm text-white">{turn.content}</div>
              </div>
            ) : (
              <div key={i} className="flex gap-2 text-sm [&_.prose]:text-sm">
                <AgentAvatar agent={agent} size="sm" label={badge} />
                <div className="min-w-0 flex-1">
                  {turn.content ? <MarkdownContent markdown={oneQuestion(turn.content)} /> : <p className="animate-pulse text-neutral-500">{t.thinking}</p>}
                </div>
              </div>
            ),
          )}
        </div>
      )}

      {error && <p className="text-xs text-red-700">{error}</p>}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          ask(input);
        }}
        className="flex items-end gap-2"
      >
        <textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              ask(input);
            }
          }}
          rows={1}
          maxLength={2000}
          placeholder={rec === "recording" ? t.listening : rec === "transcribing" ? t.transcribing : fill(t.placeholder)}
          className="field min-h-[2.5rem] flex-1 resize-y py-2 text-sm"
        />
        <GermanHint />
        <button
          type="button"
          onClick={toggleMic}
          disabled={busy || rec === "transcribing"}
          title={rec === "recording" ? t.stopMic : t.mic}
          aria-label={rec === "recording" ? t.stopMic : t.mic}
          className={"btn px-3 " + (rec === "recording" ? "border border-red-400 bg-red-50 text-red-700" : "btn-secondary")}
        >
          {rec === "recording" ? <Square className="h-4 w-4" aria-hidden /> : <Mic className="h-4 w-4" aria-hidden />}
        </button>
        <button type="submit" disabled={busy || !input.trim()} aria-label={t.send} className="btn btn-primary px-3 disabled:opacity-50">
          <Send className="h-4 w-4" aria-hidden />
        </button>
      </form>
    </section>
  );
}
