// /marketing/anzeigenvideo/<adId>/datei – plays the real video file of a Meta video ad (Caleb 09.12.2026, 0087).
// Since 09.12.2026 our Meta key may read the page: the page hands out a page key, and with it Meta gives a short-lived
// link to the video file. This route asks for that link and redirects the <video> player there. Nothing is stored,
// the keys stay on the server. Admins with authenticator code only. If anything fails → 404, the player falls back
// to Meta's preview (../route.ts).
import { NextResponse } from "next/server";
import { getViewer } from "@/lib/shell/viewer";
import { createClient } from "@/lib/supabase/server";

const AD_ID = /^\d{5,25}$/;
const ID = /^\d{5,25}$/;
const VIDEO_HOST = /^https:\/\/[a-z0-9.-]+\.(fbcdn\.net|facebook\.com)\//;

export async function GET(_request: Request, { params }: { params: Promise<{ adId: string }> }) {
  const { adId } = await params;
  if (!AD_ID.test(adId)) return new NextResponse("Not found", { status: 404 });
  const viewer = await getViewer(); // null unless logged in with authenticator code (aal2)
  if (!viewer?.isAdmin) return new NextResponse("Unauthorized", { status: 401 });

  const token = process.env.META_ACCESS_TOKEN;
  if (!token) return new NextResponse("Meta not configured", { status: 503 });
  const version = process.env.META_API_VERSION || "v26.0";

  // which video and which page (stored by the nightly Meta fetch)
  const supabase = await createClient();
  const { data: ad } = await supabase.from("meta_ads").select("video_id, video_seite").eq("ad_id", adId).maybeSingle();
  if (!ad?.video_id || !ad?.video_seite || !ID.test(ad.video_id) || !ID.test(ad.video_seite)) return new NextResponse("No video", { status: 404 });

  const get = async (path: string, key: string) => {
    const res = await fetch(`https://graph.facebook.com/${version}/${path}`, {
      headers: { Authorization: `Bearer ${key}`, "User-Agent": "WichIntern-Anzeigenvideo/1.1" },
      cache: "no-store",
    });
    return (await res.json()) as Record<string, unknown>;
  };
  try {
    const page = await get(`${ad.video_seite}?fields=access_token`, token);
    const pageKey = typeof page.access_token === "string" ? page.access_token : "";
    if (!pageKey) return new NextResponse("No page access", { status: 404 });
    const video = await get(`${ad.video_id}?fields=source`, pageKey);
    const src = typeof video.source === "string" ? video.source : "";
    if (!VIDEO_HOST.test(src)) return new NextResponse("No video", { status: 404 });
    return NextResponse.redirect(src, { status: 302, headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
  } catch {
    return new NextResponse("Meta not reachable", { status: 502 });
  }
}
