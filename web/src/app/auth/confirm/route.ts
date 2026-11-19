// Entry point for links from emails.
// - Supabase default format (?code=…): log the person in directly.
// - Our format (?token_hash=…): do NOT use the one-time token here. Forward to
//   /auth/bestaetigen, where the person confirms with a button click.
//   Reason: email security scanners (e.g. Microsoft Defender) open every link
//   automatically and would use up the token before the person clicks it.
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

function safeNext(value: string | null) {
  return value && value.startsWith("/") && !value.startsWith("//") ? value : "/";
}

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const next = safeNext(params.get("next"));
  const target = request.nextUrl.clone();
  target.search = "";

  const code = params.get("code");
  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      target.pathname = next;
      return NextResponse.redirect(target);
    }
  }

  const tokenHash = params.get("token_hash");
  const type = params.get("type");
  if (tokenHash && type) {
    target.pathname = "/auth/bestaetigen";
    target.searchParams.set("token_hash", tokenHash);
    target.searchParams.set("type", type);
    target.searchParams.set("next", next);
    return NextResponse.redirect(target);
  }

  target.pathname = "/anmelden";
  target.searchParams.set("fehler", "link");
  return NextResponse.redirect(target);
}
