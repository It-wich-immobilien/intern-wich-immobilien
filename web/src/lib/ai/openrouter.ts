// Connection to the AI via OpenRouter – ONLY through the EU endpoint (eu.openrouter.ai):
// prompts and answers are processed in Europe; if no EU provider is available the call fails
// instead of leaving the EU. Our OpenRouter account additionally allows only providers without
// data storage (zero data retention).
//
// web/.env (server only – never with NEXT_PUBLIC_, keep in the password manager):
//   OPENROUTER_API_KEY=sk-or-…
//   OPENROUTER_MODEL=anthropic/claude-haiku-5.5   (optional; check the exact name on openrouter.ai)
const BASE = "https://eu.openrouter.ai/api/v1/chat/completions";

export type ChatMessage = { role: "system" | "user" | "assistant"; content: string };

export function aiConfig() {
  return {
    key: process.env.OPENROUTER_API_KEY ?? "",
    model: process.env.OPENROUTER_MODEL || "anthropic/claude-haiku-5.5",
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
export async function complete(messages: ChatMessage[], maxTokens = 80) {
  const { key, model } = aiConfig();
  const res = await fetch(BASE, {
    method: "POST",
    headers: headers(key),
    body: JSON.stringify({ model, messages, max_tokens: maxTokens, temperature: 0, provider: PROVIDER }),
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) throw new Error(`OpenRouter ${res.status}: ${await res.text()}`);
  const data = await res.json();
  return {
    text: String(data?.choices?.[0]?.message?.content ?? ""),
    tokensIn: Number(data?.usage?.prompt_tokens ?? 0),
    tokensOut: Number(data?.usage?.completion_tokens ?? 0),
  };
}

// Streaming answer: calls onText for every piece of text, returns the token counts at the end
export async function stream(
  messages: ChatMessage[],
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
