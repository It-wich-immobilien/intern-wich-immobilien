// /marketing/anzeigenkarten/<adId> – the cards of a carousel ad (picture name, headline, text), stored by the nightly
// Meta fetch (0088). The pictures themselves come through /marketing/anzeigenbild/<name>. Admins with authenticator
// code only (getViewer + row security on meta_ads).
import { NextResponse } from "next/server";
import { getViewer } from "@/lib/shell/viewer";
import { createClient } from "@/lib/supabase/server";

const AD_ID = /^\d{5,25}$/;
const NAME = /^\d+-[0-9a-f]{8}\.(jpg|png|webp)$/;

export async function GET(_request: Request, { params }: { params: Promise<{ adId: string }> }) {
  const { adId } = await params;
  if (!AD_ID.test(adId)) return NextResponse.json([], { status: 404 });
  const viewer = await getViewer();
  if (!viewer?.isAdmin) return NextResponse.json([], { status: 401 });
  const supabase = await createClient();
  const { data } = await supabase.from("meta_ads").select("karten").eq("ad_id", adId).maybeSingle();
  const karten = Array.isArray(data?.karten) ? (data.karten as { pfad?: string | null; titel?: string; text?: string }[]) : [];
  return NextResponse.json(
    karten.map((k) => ({ pfad: k.pfad && NAME.test(k.pfad) ? k.pfad : null, titel: String(k.titel ?? ""), text: String(k.text ?? "") })),
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
