// /aufgaben/darstellung?v=board&zurueck=/aufgaben?ansicht=von-mir – remembers "Liste" or "Board" and goes back.
// Saved per person in the database (user_prefs, 0034) – same on phone and computer, stays after a refresh.
// The cookie is kept as a fallback (e.g. before migration 0034 is applied).
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { VIEW_COOKIE } from "@/lib/tickets/cards";

export async function GET(request: NextRequest) {
  const v = request.nextUrl.searchParams.get("v") === "board" ? "board" : "liste";
  const back = request.nextUrl.searchParams.get("zurueck") ?? "/aufgaben";
  const safe = back.startsWith("/") && !back.startsWith("//") ? back : "/aufgaben";
  const supabase = await createClient();
  const { error } = await supabase
    .from("user_prefs")
    .upsert({ tasks_view: v, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
  if (error) console.error("[einstellungen]", error.message);
  // relative address: works the same on localhost and behind the tunnel (no http/https mix-up)
  const res = new NextResponse(null, { status: 303, headers: { Location: safe } });
  res.cookies.set(VIEW_COOKIE, v, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax", httpOnly: true });
  return res;
}
