// /aufgaben/darstellung?v=board&zurueck=/aufgaben?ansicht=von-mir – remembers "Liste" or "Board" and goes back.
import { NextResponse, type NextRequest } from "next/server";
import { VIEW_COOKIE } from "@/lib/tickets/cards";

export function GET(request: NextRequest) {
  const v = request.nextUrl.searchParams.get("v") === "board" ? "board" : "liste";
  const back = request.nextUrl.searchParams.get("zurueck") ?? "/aufgaben";
  const safe = back.startsWith("/") && !back.startsWith("//") ? back : "/aufgaben";
  // relative address: works the same on localhost and behind the tunnel (no http/https mix-up)
  const res = new NextResponse(null, { status: 303, headers: { Location: safe } });
  res.cookies.set(VIEW_COOKIE, v, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax", httpOnly: true });
  return res;
}
