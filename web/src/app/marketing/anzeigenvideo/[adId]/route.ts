// /marketing/anzeigenvideo/<adId> – plays a Meta video ad in Meta's own preview player (Caleb 08.12.2026).
// Our Meta key may read the ad account but not the page's video files (error #10, probe 08.12.2026), so we cannot
// copy the video yet. Meta's ad preview is allowed: this route asks Meta for a fresh preview link (they expire)
// and redirects the iframe there. Admins with authenticator code only; the Meta key stays on the server.
import { NextResponse } from "next/server";
import { getViewer } from "@/lib/shell/viewer";

const AD_ID = /^\d{5,25}$/;
const PREVIEW = /^https:\/\/www\.facebook\.com\/ads\/api\/preview_iframe\.php\?/;

export async function GET(_request: Request, { params }: { params: Promise<{ adId: string }> }) {
  const { adId } = await params;
  if (!AD_ID.test(adId)) return new NextResponse("Not found", { status: 404 });

  const viewer = await getViewer(); // null unless logged in with authenticator code (aal2)
  if (!viewer?.isAdmin) return new NextResponse("Unauthorized", { status: 401 });

  const token = process.env.META_ACCESS_TOKEN;
  if (!token) return new NextResponse("Meta not configured", { status: 503 });
  const version = process.env.META_API_VERSION || "v26.0";
  const url = `https://graph.facebook.com/${version}/${adId}/previews?ad_format=MOBILE_FEED_STANDARD&access_token=${encodeURIComponent(token)}`;

  let body = "";
  try {
    const res = await fetch(url, { headers: { "User-Agent": "WichIntern-Anzeigenvideo/1.0" }, cache: "no-store" });
    const json = (await res.json()) as { data?: { body?: string }[] };
    body = json.data?.[0]?.body ?? "";
  } catch {
    return new NextResponse("Meta not reachable", { status: 502 });
  }
  // the answer is an <iframe src="…"> snippet; take only the src and only if it is Meta's preview player
  const src = /src="([^"]+)"/.exec(body)?.[1]?.replace(/&amp;/g, "&") ?? "";
  if (!PREVIEW.test(src)) return new NextResponse("No preview", { status: 404 });
  return NextResponse.redirect(src, { status: 302, headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
}
