// Connection to the AI via OpenRouter – ONLY through the EU endpoint (eu.openrouter.ai):
// prompts and answers are processed in Europe; if no EU provider is available the call fails
// instead of leaving the EU. Our OpenRouter account additionally allows only providers without
// data storage (zero data retention).
//
// web/.env (server only – never with NEXT_PUBLIC_, keep in the password manager):
//   OPENROUTER_API_KEY=sk-or-…
//   OPENROUTER_MODEL=anthropic/claude-haiku-5.5   (optional; check the exact name on openrouter.ai)
//   OPENROUTER_STT_MODEL=mistralai/voxtral-mini-transcribe-3-0   (optional; speech → text)
//   VOICE_LANGUAGES=de,en          (optional; languages you can choose for speaking, first = default; e.g. de,en,tr,pl)
//   OPENROUTER_TTS_MODEL=mistralai/voxtral-mini-tts-2603          (optional; text → speech)
//   OPENROUTER_TTS_VOICE_DE=<German voice>, OPENROUTER_TTS_VOICE_EN=<English voice>
//     (needed for the natural voice; OPENROUTER_TTS_VOICE is used for both if set; without any the device voice is used)
const BASE = "https://eu.openrouter.ai/api/v1/chat/completions";
const EU = "https://eu.openrouter.ai/api/v1";

export type ChatMessage = { role: "system" | "user" | "assistant"; content: string };
// Nachricht mit Bildern (WICH-6.5): Text + Screenshots als data-URL. Bilder gehen nur an die EU-Route ohne Speicherung.
export type ContentPart = { type: "text"; text: string } | { type: "image_url"; image_url: { url: string } };
export type AiMessage = ChatMessage | { role: "user"; content: ContentPart[] };

// Languages people can choose for speaking (ISO-639-1). Default: German and English.
export function voiceLanguages(): string[] {
  const list = (process.env.VOICE_LANGUAGES || "de,en")
    .split(",")
    .map((x) => x.trim().toLowerCase())
    .filter((x) => /^[a-z]{2}$/.test(x));
  return list.length ? Array.from(new Set<string>(list)) : ["de", "en"];
}

export function aiConfig() {
  return {
    key: process.env.OPENROUTER_API_KEY ?? "",
    model: process.env.OPENROUTER_MODEL || "anthropic/claude-haiku-5.5",
    sttModel: process.env.OPENROUTER_STT_MODEL || "mistralai/voxtral-mini-transcribe-3-0",
    voiceLanguages: voiceLanguages(),
    ttsModel: process.env.OPENROUTER_TTS_MODEL || "mistralai/voxtral-mini-tts-2603",
    ttsVoiceDe: process.env.OPENROUTER_TTS_VOICE_DE || process.env.OPENROUTER_TTS_VOICE || "",
    ttsVoiceEn: process.env.OPENROUTER_TTS_VOICE_EN || process.env.OPENROUTER_TTS_VOICE || "",
  };
}

function headers(key: string) {
  return {
    Authorization: `Bearer ${key}`,
    "Content-Type": "application/json",
    "HTTP-Referer": process.env.SITE_URL ?? "http://localhost:3000",
    "X-Title": "Wich Intern",
  };
}

// Only providers that store nothing (also enforced in the OpenRouter account settings)
const PROVIDER = { data_collection: "deny", zdr: true };

// Short answer, no streaming (used to turn the question into search words)
// noThinking: the model may "think" first, and those hidden tokens count against max_tokens.
// For short structured answers (Olivia) we switch that off, so the whole budget goes into the answer.
export async function complete(messages: AiMessage[], maxTokens = 80, opts: { noThinking?: boolean } = {}) {
  const { key, model } = aiConfig();
  const res = await fetch(BASE, {
    method: "POST",
    headers: headers(key),
    body: JSON.stringify({
      model, messages, max_tokens: maxTokens, temperature: 0, provider: PROVIDER,
      ...(opts.noThinking ? { reasoning: { enabled: false } } : {}),
    }),
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) throw new Error(`OpenRouter ${res.status}: ${await res.text()}`);
  const data = await res.json();
  return {
    text: String(data?.choices?.[0]?.message?.content ?? ""),
    tokensIn: Number(data?.usage?.prompt_tokens ?? 0),
    tokensOut: Number(data?.usage?.completion_tokens ?? 0),
    finishReason: String(data?.choices?.[0]?.finish_reason ?? ""),
    thinkingTokens: Number(data?.usage?.completion_tokens_details?.reasoning_tokens ?? 0),
  };
}

// Streaming answer: calls onText for every piece of text, returns the token counts at the end
export async function stream(
  messages: AiMessage[],
  onText: (text: string) => void,
  maxTokens = 1200,
): Promise<{ tokensIn: number; tokensOut: number }> {
  const { key, model } = aiConfig();
  const res = await fetch(BASE, {
    method: "POST",
    headers: headers(key),
    body: JSON.stringify({
      model,
      messages,
      max_tokens: maxTokens,
      temperature: 0.2,
      stream: true,
      usage: { include: true },
      provider: PROVIDER,
    }),
    signal: AbortSignal.timeout(90000),
  });
  if (!res.ok || !res.body) throw new Error(`OpenRouter ${res.status}: ${await res.text()}`);

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let tokensIn = 0;
  let tokensOut = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let nl: number;
    while ((nl = buffer.indexOf("\n")) >= 0) {
      const line = buffer.slice(0, nl).trim();
      buffer = buffer.slice(nl + 1);
      if (!line.startsWith("data:")) continue; // ": OPENROUTER PROCESSING" etc.
      const payload = line.slice(5).trim();
      if (payload === "[DONE]") continue;
      try {
        const json = JSON.parse(payload);
        if (json.error) throw new Error(json.error.message ?? "stream error");
        const text = json?.choices?.[0]?.delta?.content;
        if (text) onText(String(text));
        if (json.usage) {
          tokensIn = Number(json.usage.prompt_tokens ?? 0);
          tokensOut = Number(json.usage.completion_tokens ?? 0);
        }
      } catch (e) {
        if (e instanceof SyntaxError) continue;
        throw e;
      }
    }
  }
  return { tokensIn, tokensOut };
}

// Speech → text (Voxtral, EU). Audio is only passed through, never stored.
// The spoken language is always given (no guessing) – otherwise German was sometimes taken for another language.
export async function transcribe(wavBase64: string, language: string): Promise<{ text: string; seconds: number }> {
  const { key, sttModel } = aiConfig();
  const res = await fetch(`${EU}/audio/transcriptions`, {
    method: "POST",
    headers: headers(key),
    body: JSON.stringify({ model: sttModel, input_audio: { data: wavBase64, format: "wav" }, language }),
    signal: AbortSignal.timeout(60000),
  });
  if (!res.ok) throw new Error(`OpenRouter STT ${res.status}: ${await res.text()}`);
  const data = await res.json();
  return { text: String(data?.text ?? "").trim(), seconds: Number(data?.usage?.seconds ?? 0) };
}

// Text → speech (natural voice, EU). Returns the MP3 audio stream, or null if not set up / not available.
export async function speak(text: string, lang: "de" | "en"): Promise<Response | null> {
  const { key, ttsModel, ttsVoiceDe, ttsVoiceEn } = aiConfig();
  const ttsVoice = lang === "en" ? ttsVoiceEn : ttsVoiceDe;
  if (!ttsVoice) return null;
  const res = await fetch(`${EU}/audio/speech`, {
    method: "POST",
    headers: headers(key),
    body: JSON.stringify({ model: ttsModel, input: text, voice: ttsVoice, response_format: "mp3", speed: 1 }),
    signal: AbortSignal.timeout(60000),
  });
  if (!res.ok || !res.body) {
    console.error(`[Sprache] TTS ${res.status}: ${await res.text().catch(() => "")}`);
    return null;
  }
  return res;
}
