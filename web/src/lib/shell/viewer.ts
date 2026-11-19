// Who is looking at the app right now?
// Normally: the logged-in person. Admins can switch to "Ansicht als …" another person (cookie view_as)
// to see exactly that person's menu and "Mein Tag". The database checks admin rights every time.
import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";

export const VIEW_AS_COOKIE = "view_as";

export type Viewer = {
  realId: string;
  realName: string;
  isAdmin: boolean; // the logged-in person
  id: string; // whose view is shown
  name: string;
  roles: string[];
  viewAdmin: boolean; // does the shown person have the admin role?
  actingAs: { id: string; name: string; isTest: boolean } | null;
  actMode: "full" | "preview";
};

export async function getViewer(): Promise<Viewer | null> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (data?.claims?.aal !== "aal2" || typeof data.claims.sub !== "string") return null;
  const realId = data.claims.sub;

  const [{ data: admin }, { data: profile }, { data: roleRows }, { data: mode }] = await Promise.all([
    supabase.rpc("is_admin"),
    supabase.from("profiles").select("full_name, email").eq("id", realId).maybeSingle(),
    supabase.from("user_roles").select("role").eq("user_id", realId),
    supabase.from("app_settings").select("value").eq("key", "act_as_mode").maybeSingle(),
  ]);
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
  const o = other as { id: string; name: string; is_test: boolean; roles: string[] };
  return {
    ...base,
    id: o.id,
    name: o.name,
    roles: o.roles,
    viewAdmin: o.roles.includes("admin"),
    actingAs: { id: o.id, name: o.name, isTest: o.is_test },
  };
}
