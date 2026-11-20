// Who is looking at the app right now?
// Normally: the logged-in person. Admins can switch to "Ansicht als …" another person (cookie view_as)
// to see exactly that person's menu and "Mein Tag". The database checks admin rights every time.
import { cache } from "react";
import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { isNetworkError, sleep } from "@/lib/net";

export const VIEW_AS_COOKIE = "view_as";

// Thrown when Supabase can't be reached (bad internet) – NOT the same as "logged out".
// The layout then keeps the menu + chat and shows "Verbindung schwach"; pages show "Erneut versuchen".
export class OfflineError extends Error {
  constructor() {
    super("offline");
    this.name = "OfflineError";
  }
}

export type Viewer = {
  realId: string;
  realName: string;
  isAdmin: boolean; // the logged-in person
  id: string; // whose view is shown
  name: string;
  roles: string[];
  viewAdmin: boolean; // does the shown person have the admin role?
  actingAs: { id: string; name: string; isTest: boolean; isPlaceholder: boolean } | null;
  actMode: "full" | "preview";
};

// cache(): computed once per page request, even though the layout and the page both ask (faster).
export const getViewer = cache(async (): Promise<Viewer | null> => {
  const supabase = await createClient();
  // Check the login; on a network problem try once more before giving up
  let result = await supabase.auth.getClaims();
  if (result.error && isNetworkError(result.error)) {
    await sleep(500);
    result = await supabase.auth.getClaims();
    if (result.error && isNetworkError(result.error)) throw new OfflineError();
  }
  const data = result.data;
  if (data?.claims?.aal !== "aal2" || typeof data.claims.sub !== "string") return null;
  const realId = data.claims.sub;

  const [{ data: admin, error: adminError }, { data: profile }, { data: roleRows }, { data: mode }] = await Promise.all([
    supabase.rpc("is_admin"),
    supabase.from("profiles").select("full_name, email").eq("id", realId).maybeSingle(),
    supabase.from("user_roles").select("role").eq("user_id", realId),
    supabase.from("app_settings").select("value").eq("key", "act_as_mode").maybeSingle(),
  ]);
  if (adminError && isNetworkError(adminError)) throw new OfflineError(); // don't show a wrong (empty) menu
  const isAdmin = admin === true;
  const realName = profile?.full_name || profile?.email || "";
  const ownRoles = ((roleRows ?? []) as { role: string }[]).map((r) => r.role);
  const actMode = mode?.value === "full" ? "full" : "preview";

  const base: Viewer = {
    realId,
    realName,
    isAdmin,
    id: realId,
    name: realName,
    roles: ownRoles,
    viewAdmin: isAdmin,
    actingAs: null,
    actMode,
  };

  const target = (await cookies()).get(VIEW_AS_COOKIE)?.value;
  if (!isAdmin || !target || target === realId) return base;

  const { data: other, error } = await supabase.rpc("admin_view_as", { p_user: target });
  if (error || !other) return base;
  const o = other as { id: string; name: string; is_test: boolean; is_placeholder?: boolean; roles: string[] };
  return {
    ...base,
    id: o.id,
    name: o.name,
    roles: o.roles,
    viewAdmin: o.roles.includes("admin"),
    actingAs: { id: o.id, name: o.name, isTest: o.is_test, isPlaceholder: !!o.is_placeholder },
  };
});
