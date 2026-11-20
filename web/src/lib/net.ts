// Is this error "the internet/connection failed" (and not "you are not allowed")?
// Used to keep people logged in and show "Verbindung schwach" instead of logging them out.
export function isNetworkError(e: unknown): boolean {
  if (!e || typeof e !== "object") return false;
  const err = e as { name?: string; message?: string; cause?: unknown };
  if (err.name === "AuthRetryableFetchError" || err.name === "AbortError" || err.name === "TimeoutError") return true;
  const text = `${err.message ?? ""} ${String((err.cause as { code?: string })?.code ?? "")}`;
  return /fetch failed|failed to fetch|networkerror|load failed|network request failed|econnreset|econnrefused|etimedout|enotfound|eai_again|und_err|socket hang up|timeout/i.test(text);
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
