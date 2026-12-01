// /ki-team/marketing ohne Namen (BUG-4): zur Übersicht mit den sieben Karten (Abschnitt „KI-Team Marketing“).
import { redirect } from "next/navigation";

export default function MarketingIndex() {
  redirect("/ki-team#marketing");
}
