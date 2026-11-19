// POST /api/voice/speak – reads an answer aloud with the natural voice (Voxtral TTS via OpenRouter EU).
// Body: {"text": "..."}. Returns MP3. The voice follows the language of the text (German or English). If the natural voice is not set up or not available in the EU,
// answers 503 {"error":"ttsUnavailable"} and the browser uses the device voice instead.
import { createClient } from "@/lib/supabase/server";
import { aiConfig, speak } from "@/lib/ai/openrouter";
import { detectLang } from "@/lib/voice/lang";

const MAX_CHARS = 3000;

// Markdown → plain spoken text: no [1], no links, no code, no symbols
function toSpeech(md: string) {
  return md
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`([^`]*)`/g, "$1")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/\[\d+\]/g, "")
    .replace(/^\s{0,3}#{1,6}\s*/gm, "")
    .replace(/^\s*[-*+]\s+/gm, "")
    .replace(/[*_~>|]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_CHARS);
}

export async function POST(request: Request) {
  const json = (obj: unknown, status = 200) => Response.json(obj, { status });
  if (!aiConfig().key) return json({ error: "ttsUnavailable" }, 503);

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims || auth.claims.aal !== "aal2") return json({ error: "unauthorized" }, 401);

  let text = "";
  try {
    const body = await request.json();
    text = toSpeech(typeof body?.text === "string" ? body.text : "");
  } catch {
    return json({ error: "badRequest" }, 400);
  }
  if (!text) return json({ error: "badRequest" }, 400);

  // Read German answers with the German voice, English ones with the English voice
  const lang = detectLang(text);
  const res = await speak(text, lang);
  if (!res) return json({ error: "ttsUnavailable", text, lang }, 503);
  await supabase.rpc("ai_add_voice", { p_seconds: 0, p_chars: text.length });
  return new Response(res.body, { headers: { "Content-Type": "audio/mpeg", "Cache-Control": "no-store" } });
}
