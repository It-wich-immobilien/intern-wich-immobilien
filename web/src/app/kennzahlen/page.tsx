// /kennzahlen – old address of the KPI page (04.12.2026). The KPIs now live in the marketing dashboard,
// tab "Kennzahlen" (wish Caleb). Old links and bookmarks land there.
import { redirect } from "next/navigation";

export default function KennzahlenRedirect() {
  redirect("/marketing?tab=kennzahlen");
}
