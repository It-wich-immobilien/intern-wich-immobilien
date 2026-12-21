"use server";
// "Vorschläge aus den Zahlen" (WICH-7.8, migration 0073): start one suggestion, hide it for now, or show hidden ones.
// The suggestion is looked up again in the database (by its id) – nothing from the form is trusted except the id.
// Tasks are written in German (they are read by the team); admins only, the database checks again.
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

const BACK = "/marketing?tab=kennzahlen";
// clicked on "Heute" (hidden field zurueck=heute): come back there, otherwise to the KPIs tab
const backOf = (formData: FormData) => (formData.get("zurueck") === "heute" ? "/marketing?tab=heute" : BACK);
type Vorschlag = { id: string; regel: string; z: Record<string, string | number | null> };

const de = (n: unknown, d = 1) => Number(n ?? 0).toLocaleString("de-DE", { maximumFractionDigits: d });
const SCHRITT: Record<string, [string, string]> = {
  lead_termin: ["Lead", "Termin"],
  termin_auftrag: ["Termin", "Auftrag"],
  lead_auftrag: ["Lead", "Auftrag"],
};
const FEED: Record<string, string> = { meta: "Meta-Abruf (04:20)", vibetrack: "VibeTrack-Abruf (04:35)", onoffice: "onOffice-Aufträge (04:50)" };

// title and description of the task a suggestion creates (German, for the team)
function aufgabe(v: Vorschlag): { title: string; description: string } | null {
  const z = v.z;
  const quelle = "Quelle: Wich Intern › Marketing › Kennzahlen › Vorschläge aus den Zahlen.";
  switch (v.regel) {
    case "engpass": {
      const [a, b] = SCHRITT[String(z.schritt)] ?? ["?", "?"];
      return {
        title: `Engpass ${a} → ${b}: ${de(z.ist)} % statt mindestens ${de(z.ziel)} %`,
        description: `Dieses Jahr wurden aus ${de(z.von, 0)} ${a === "Lead" ? "Leads" : "Terminen"} nur ${de(z.nach, 0)} ${b === "Termin" ? "Termine" : "Aufträge"} (${de(z.ist)} %). Ziel: mindestens ${de(z.ziel)} %.\n\nBitte prüfen: Woran scheitert dieser Schritt am häufigsten, und was ändern wir zuerst?\n\n${quelle}`,
      };
    }
    case "engpass_meta":
      return {
        title: `Meta-Leads: nur ${de(z.ist)} % bekommen einen Termin`,
        description: `Dieses Jahr kamen ${de(z.leads, 0)} Leads aus Meta-Anzeigen (Meta-Ausgaben ${de(z.ausgaben, 0)} €). Nur ${de(z.termin, 0)} davon bekamen einen Termin (${de(z.ist)} %, Ziel mindestens ${de(z.ziel)} %).\n\nBitte prüfen (Rolle Terminierung): Wie schnell rufen wir an, wie oft erreichen wir niemanden, was sagen die Leads am Telefon?\n\n${quelle}`,
      };
    case "quelle_schwach":
      return {
        title: `Kampagne „${z.quelle}“: viele Leads, wenige Aufträge – Entscheidung vorbereiten`,
        description: `„${z.quelle}“: ${de(z.leads, 0)} Leads, ${de(z.termin, 0)} Termine, ${de(z.auftrag, 0)} Aufträge dieses Jahr (${de(z.rate)} %, Ziel mindestens ${de(z.ziel)} %).\nZum Vergleich „${z.b_quelle}“: ${de(z.b_auftrag, 0)} Aufträge aus ${de(z.b_leads, 0)} Leads (${de(z.b_rate)} %).\n\nFrage: Soll die Kampagne so weiterlaufen, geändert oder Budget umgeschichtet werden? Entscheidung trifft Niclas.\n\n${quelle}`,
      };
    case "cpm_haus":
      return {
        title: `Haus-Werbung „${z.kampagne}“: CPM ${de(z.cpm, 2)} € über der Grenze von 20 €`,
        description: `In den letzten 30 Tagen: ${de(z.ausgaben, 0)} € Ausgaben, CPM ${de(z.cpm, 2)} € (Grenze laut Niclas: höchstens 20 €).\n\nBitte prüfen: Zielgruppe, Platzierungen und Motiv – oder Budget in eine günstigere Haus-Anzeige.\n\n${quelle}`,
      };
    case "chance":
      return {
        title: "Tippgeber und Empfehlungen ausbauen",
        description: `${z.quellen}: ${de(z.auftrag, 0)} Aufträge aus ${de(z.leads, 0)} Leads dieses Jahr (${de(z.rate)} %) – über alle Quellen sind es ${de(z.schnitt)} %. Ganz ohne Werbekosten.\n\nVorschlag: Tippgeber-Programm sichtbarer machen (Beitrag, Dankeschön, Erinnerung an bisherige Tippgeber). Was davon passt zu Wich?\n\n${quelle}`,
      };
    case "luecke":
      return {
        title: `Daten fehlen: ${FEED[String(z.feed)] ?? z.feed}`,
        description: `Der nächtliche Abruf „${FEED[String(z.feed)] ?? z.feed}“ hat seit ${z.stand ? new Date(String(z.stand)).toLocaleDateString("de-DE") : "nie"} keine neuen Daten geliefert.\n\nBitte prüfen (IT): crontab -l, Log in /opt/wich-intern-dev/shared/, Schlüssel gültig?\n\n${quelle}`,
      };
    default:
      return null;
  }
}

export async function startVorschlag(formData: FormData) {
  const id = String(formData.get("id") ?? "").slice(0, 200);
  const back = backOf(formData);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("kennzahlen_vorschlaege");
  if (error || !data) redirect(`${back}&fehler=generic#vorschlaege`);
  const v = ((data as { vorschlaege: Vorschlag[] }).vorschlaege ?? []).find((x) => x.id === id);
  if (!v) redirect(`${back}#vorschlaege`);

  // Anton reviews the running ads; the ticket is his
  if (v.regel === "anzeige_teuer") {
    const { data: t, error: e } = await supabase.rpc("anton_anzeigen_start", { p_umfang: "laufend" });
    if (e || !t?.key) redirect(`${back}&fehler=generic#vorschlaege`);
    await supabase.rpc("kennzahlen_vorschlag_merken", { p_id: id, p_status: "gestartet", p_ticket: t.key });
    redirect(`/tickets/${t.key}`);
  }
  // weak Meta source: Anton prepares the decision (task 14, 0074); the clicking admin approves, Niclas decides
  if (v.regel === "quelle_schwach") {
    const { data: t, error: e } = await supabase.rpc("anton_entscheidung_start", { p_vorschlag: id });
    if (e || !t?.key) redirect(`${back}&fehler=generic#vorschlaege`);
    await supabase.rpc("kennzahlen_vorschlag_merken", { p_id: id, p_status: "gestartet", p_ticket: t.key });
    redirect(`/tickets/${t.key}`);
  }
  // categories are assigned on the same page
  if (v.regel === "kategorie") redirect(`${BACK}&zuordnen=kat#kategorien`);
  if (v.regel === "landkreis") redirect(`${BACK}&zuordnen=lk#landkreise`);

  const a = aufgabe(v);
  if (!a) redirect(`${back}#vorschlaege`);
  const { data: t, error: e } = await supabase.rpc("it_task", {
    p_title: a.title.slice(0, 200),
    p_description: a.description.slice(0, 10000),
    p_priority: "normal",
    p_due: null,
    p_assignee: null, // the admin who clicked; can be handed over in the ticket
    p_participants: [],
    p_as: null,
    p_reviewer: null,
    p_confidential: false,
  });
  if (e || !t) redirect(`${back}&fehler=generic#vorschlaege`);
  const key = (t as { key: string }).key;
  await supabase.rpc("kennzahlen_vorschlag_merken", { p_id: id, p_status: "gestartet", p_ticket: key });
  revalidatePath("/", "layout");
  redirect(`/tickets/${key}?neu=1`);
}

export async function hideVorschlag(formData: FormData) {
  const id = String(formData.get("id") ?? "").slice(0, 200);
  const supabase = await createClient();
  await supabase.rpc("kennzahlen_vorschlag_merken", { p_id: id, p_status: "weg" });
  revalidatePath("/marketing");
  redirect(`${backOf(formData)}#vorschlaege`);
}

export async function showHiddenVorschlaege() {
  const supabase = await createClient();
  await supabase.rpc("kennzahlen_vorschlag_merken", { p_id: "-", p_status: "wieder" });
  revalidatePath("/marketing");
  redirect(`${BACK}#vorschlaege`);
}
