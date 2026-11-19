// POST /api/voice/transcribe – speech → text (Voxtral via OpenRouter EU).
// Body: WAV audio (16 kHz mono, max. 2 minutes). ?lang=de|en|… = the language spoken (from VOICE_LANGUAGES). The recording is passed through and never stored;
// only the duration is counted (costs).
import { createClient } from "@/lib/supabase/server";
import { aiConfig, transcribe } from "@/lib/ai/openrouter";

const MAX_BYTES = 16000 * 2 * 125; // 16 kHz × 16 bit × ~2 minutes

export async function POST(request: Request) {
  const json = (obj: unknown, status = 200) => Response.json(obj, { status });
  if (!aiConfig().key) return json({ error: "notConfigured" }, 503);

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims || auth.claims.aal !== "aal2") return json({ error: "unauthorized" }, 401);

  const allowed = aiConfig().voiceLanguages;
  const wanted = new URL(request.url).searchParams.get("lang") ?? "";
  const language = allowed.includes(wanted) ? wanted : allowed[0];

  const audio = Buffer.from(await request.arrayBuffer());
  if (audio.length < 1000) return json({ text: "" }); // nothing said
  if (audio.length > MAX_BYTES) return json({ error: "tooLong" }, 413);
  if (audio.toString("ascii", 0, 4) !== "RIFF" || audio.toString("ascii", 8, 12) !== "WAVE") return json({ error: "badRequest" }, 400);

  try {
    const result = await transcribe(audio.toString("base64"), language);
    const seconds = result.seconds || Math.round((audio.length - 44) / 32000);
    await supabase.rpc("ai_add_voice", { p_seconds: Math.ceil(seconds), p_chars: 0 });
    return json({ text: result.text });
  } catch (e) {
    console.error("[Sprache]", e);
    return json({ error: "failed" }, 502);
  }
}
