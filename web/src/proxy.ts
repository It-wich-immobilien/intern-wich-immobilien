// Next.js 16 runs this file before every request (it was called middleware.ts before v16).
// All the logic lives in lib/supabase/proxy.ts.
import { type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/proxy";

export async function proxy(request: NextRequest) {
  return await updateSession(request);
}

export const config = {
  // Every path except static files, images, the app manifest (the browser loads it without login cookies), the service worker,
  // /api/cron and /api/github (both bring their own secret).
  matcher: ["/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|sw.js|api/cron|api/github|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
