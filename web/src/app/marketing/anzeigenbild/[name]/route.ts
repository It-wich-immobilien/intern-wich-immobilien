// /marketing/anzeigenbild/<adId>-<key>.<ext> – delivers a Meta ad picture from the private bucket "meta-anzeigen" (0063).
// Read with the visitor's own login, so Supabase checks: admin AND logged in with authenticator code.
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

const NAME = /^\d+-[0-9a-f]{8}\.(jpg|png|webp)$/;
const TYPES: Record<string, string> = { jpg: "image/jpeg", png: "image/png", webp: "image/webp" };

export async function GET(_request: Request, { params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  if (!NAME.test(name)) return new NextResponse("Not found", { status: 404 });

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims || auth.claims.aal !== "aal2") return new NextResponse("Unauthorized", { status: 401 });

  const { data, error } = await supabase.storage.from("meta-anzeigen").download(name);
  if (error || !data) return new NextResponse("Not found", { status: 404 });

  const ext = name.slice(name.lastIndexOf(".") + 1);
  return new NextResponse(data, {
    headers: {
      "Content-Type": TYPES[ext],
      // a changed picture gets a new name (key in the file name) → the browser may keep it, but only privately
      "Cache-Control": "private, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; img-src 'self'; sandbox",
    },
  });
}
