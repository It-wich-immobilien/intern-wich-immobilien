// /bei-mir/nachweis/<aufgabe>/<datei> – pictures and video of „Fertig melden“ (WICH-26.2, Baustein 5).
// Only the two people of the task see it: the row is read with the visitor's own login (RLS), then a short-lived
// signed address of the private bucket "aufgaben-nachweis" (videos stream from there, also on the iPhone).
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { serviceClient } from "@/lib/supabase/service";

const NAME = /^([0-9a-f-]{36})\/[0-9a-f-]{36}\.(jpg|jpeg|png|webp|heic|heif|mp4|mov|webm)$/;

export async function GET(_request: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params;
  const name = path.join("/");
  const m = name.match(NAME);
  if (!m) return new NextResponse("Not found", { status: 404 });

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims || auth.claims.aal !== "aal2") return new NextResponse("Unauthorized", { status: 401 });
  const { data: q } = await supabase.from("ticket_questions").select("show_files").eq("id", m[1]).maybeSingle();
  if (!q || !((q.show_files ?? []) as string[]).includes(name)) return new NextResponse("Not found", { status: 404 });

  const { data, error } = await serviceClient().storage.from("aufgaben-nachweis").createSignedUrl(name, 600);
  if (error || !data) return new NextResponse("Not found", { status: 404 });
  return NextResponse.redirect(data.signedUrl, { headers: { "Cache-Control": "private, no-store" } });
}
