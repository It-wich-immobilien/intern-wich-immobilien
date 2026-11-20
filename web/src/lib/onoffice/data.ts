// Reading the onOffice copy for pages (with the visitor's own login – row-level security).
import { createClient } from "@/lib/supabase/server";
import { syncIfStale } from "./sync";

export type Appointment = {
  id: string;
  start_at: string;
  end_at: string | null;
  all_day: boolean;
  type_label: string | null;
  status: string | null;
  subject: string | null;
  location: string | null;
  private: boolean;
  user_ids: string[];
  estate_id: string | null;
};
export type Estate = {
  id: string; objektnr: string | null; title: string | null; objektart: string | null; vermarktungsart: string | null;
  status: string | null; street: string | null; house_no: string | null; zip: string | null; city: string | null;
  price: number | null; rent: number | null; user_id: string | null;
};
export type OnOfficeUser = { id: string; username: string | null; name: string | null; active: boolean };

export const APPOINTMENT_FIELDS = "id, start_at, end_at, all_day, type_label, status, subject, location, private, user_ids, estate_id";
export const ESTATE_FIELDS = "id, objektnr, title, objektart, vermarktungsart, status, street, house_no, zip, city, price, rent, user_id";
export const isNotary = (a: Pick<Appointment, "type_label">) => /notar/i.test(a.type_label ?? "");
export const ARCHIVED = "Archiviert";

// State of the copy + start a new copy in the background if it is older than 15 minutes
export async function onofficeState() {
  const supabase = await createClient();
  const { data } = await supabase.from("onoffice_sync").select("last_ok_at, last_run_at, last_error, estates, appointments").eq("id", 1).maybeSingle();
  const state = (data ?? null) as { last_ok_at: string | null; last_run_at: string | null; last_error: string | null; estates: number | null; appointments: number | null } | null;
  await syncIfStale(state?.last_ok_at);
  return state;
}

// The onOffice user of a person (Admin → Personen → onOffice-Benutzer)
export async function onofficeIdOf(userId: string): Promise<string | null> {
  const supabase = await createClient();
  const { data } = await supabase.from("profiles").select("onoffice_user_id").eq("id", userId).maybeSingle();
  return (data?.onoffice_user_id as string | null) ?? null;
}

export async function onofficeUsers(): Promise<OnOfficeUser[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("onoffice_users").select("id, username, name, active").order("name");
  return (data ?? []) as OnOfficeUser[];
}

export const address = (e: Pick<Estate, "street" | "house_no" | "zip" | "city">) =>
  [[e.street, e.house_no].filter(Boolean).join(" "), [e.zip, e.city].filter(Boolean).join(" ")].filter(Boolean).join(", ");
