// The gatekeeper. Runs before every page request (called from src/proxy.ts).
// 1. Refreshes the login session (cookies) so people stay logged in.
// 2. Checks the session is genuine (getClaims verifies the signature).
// 3. Sends visitors to the right place:
//    - not logged in + protected page            → /anmelden
//    - logged in + login/register page           → /
//    - logged in, no authenticator set up yet    → /mfa/einrichten
//    - logged in, authenticator code not entered → /mfa/pruefen
//    - code already entered + /mfa page          → /
import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { isNetworkError } from "@/lib/net";

// Pages anyone may open without being logged in.
const PUBLIC_PATHS = ["/anmelden", "/registrieren", "/passwort-vergessen", "/auth"];
// Pages that make no sense once someone is logged in.
const GUEST_ONLY_PATHS = ["/anmelden", "/registrieren"];
const MFA_SETUP = "/mfa/einrichten";
const MFA_CHECK = "/mfa/pruefen";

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
  const { data, error } = await supabase.auth.getClaims();
  const loggedIn = Boolean(data?.claims);
  const path = request.nextUrl.pathname;
  const isPublic = matches(path, PUBLIC_PATHS);

  // Bad internet: Supabase not reachable. Do NOT send the person to the sign-in page (that felt like
  // being logged out). Let the page load – it shows "Verbindung schwach – erneut versuchen" and stays
  // protected, because without a working connection no data can be read anyway.
  if (!loggedIn && error && isNetworkError(error) && request.cookies.getAll().some((c) => c.name.startsWith("sb-"))) {
    return supabaseResponse;
  }

  if (!loggedIn) {
    return isPublic ? supabaseResponse : redirectTo(request, supabaseResponse, "/anmelden");
  }

  if (matches(path, GUEST_ONLY_PATHS)) {
    return redirectTo(request, supabaseResponse, "/");
  }
  if (isPublic) return supabaseResponse; // e.g. email links, forgot password

  // Authenticator check: "aal2" = password AND authenticator code done in this session.
  // The level comes from the verified token (getClaims above). Only when the code is still missing do we ask
  // Supabase whether an authenticator is set up. (Before: getAuthenticatorAssuranceLevel() on every request –
  // it reads the user from the cookie and caused the warning "Using the user object as returned from
  // supabase.auth.getSession() … could be insecure" in the terminal.)
  const codeEntered = data?.claims?.aal === "aal2";
  let hasAuthenticator = codeEntered;
  if (!codeEntered) {
    const { data: factors } = await supabase.auth.mfa.listFactors(); // checked with the Auth server
    hasAuthenticator = (factors?.totp ?? []).some((f) => f.status === "verified");
  }
  const onMfaPage = matches(path, ["/mfa"]);

  if (!codeEntered) {
    const target = hasAuthenticator ? MFA_CHECK : MFA_SETUP;
    if (path === target) return supabaseResponse;
    // Remember where the person wanted to go, so we can send them there afterwards.
    const next = onMfaPage ? null : path + request.nextUrl.search;
    return redirectTo(request, supabaseResponse, target, next);
  }

  if (onMfaPage) return redirectTo(request, supabaseResponse, "/");
  return supabaseResponse;
}

// A redirect must carry the refreshed session cookies, or the user gets logged out.
function redirectTo(request: NextRequest, from: NextResponse, pathname: string, next?: string | null) {
  const url = request.nextUrl.clone();
  url.pathname = pathname;
  url.search = "";
  if (next && next !== "/") url.searchParams.set("next", next);
  const redirect = NextResponse.redirect(url);
  from.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
  return redirect;
}
