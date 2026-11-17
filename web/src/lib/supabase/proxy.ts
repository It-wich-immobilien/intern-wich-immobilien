// The gatekeeper. Runs before every page request (called from src/proxy.ts).
// 1. Refreshes the login session (cookies) so people stay logged in.
// 2. Checks the session is genuine (getClaims verifies the signature).
// 3. Sends visitors to the right place:
//    - not logged in + protected page  → /anmelden
//    - logged in + login/register page → / (dashboard)
import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

// Pages anyone may open without being logged in.
const PUBLIC_PATHS = ["/anmelden", "/registrieren", "/passwort-vergessen", "/auth"];
// Pages that make no sense once someone is logged in.
const GUEST_ONLY_PATHS = ["/anmelden", "/registrieren"];

function matches(path: string, list: string[]) {
  return list.some((p) => path === p || path.startsWith(p + "/"));
}

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  // IMPORTANT: no code between createServerClient and getClaims.
  // getClaims refreshes the session if needed and verifies it is genuine.
  const { data } = await supabase.auth.getClaims();
  const loggedIn = Boolean(data?.claims);
  const path = request.nextUrl.pathname;

  if (!loggedIn && !matches(path, PUBLIC_PATHS)) {
    return redirectKeepingCookies(request, supabaseResponse, "/anmelden");
  }
  if (loggedIn && matches(path, GUEST_ONLY_PATHS)) {
    return redirectKeepingCookies(request, supabaseResponse, "/");
  }

  return supabaseResponse;
}

// A redirect must carry the refreshed session cookies, or the user gets logged out.
function redirectKeepingCookies(request: NextRequest, from: NextResponse, pathname: string) {
  const url = request.nextUrl.clone();
  url.pathname = pathname;
  url.search = "";
  const redirect = NextResponse.redirect(url);
  from.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
  return redirect;
}
