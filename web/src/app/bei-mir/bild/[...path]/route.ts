// /bei-mir/bild/fragen/<frage>/<bild>.jpg – the picture of "Bild dazu" (1-17).
// Only the two people of the question see it: the row is read with the visitor's own login (RLS), the file with the service key.
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { serviceClient } from "@/lib/supabase/service";

const NAME = /^fragen\/([0-9a-f-]{36})\/[0-9a-f-]{36}\.jpg$/;

export async function GET(_request: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params;
  const name = path.join("/");
  const m = name.match(NAME);
  if (!m) return new NextResponse("Not found", { status: 404 });

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims || auth.claims.aal !== "aal2") return new NextResponse("Unauthorized", { status: 401 });
  const { data: q } = await supabase.from("ticket_questions").select("images").eq("id", m[1]).maybeSingle();
  if (!q || !((q.images ?? []) as string[]).includes(name)) return new NextResponse("Not found", { status: 404 });

  const { data, error } = await serviceClient().storage.from("ticket-files").download(name);
  if (error || !data) return new NextResponse("Not found", { status: 404 });
  return new NextResponse(data, { headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, max-age=31536000, immutable" } });
}
