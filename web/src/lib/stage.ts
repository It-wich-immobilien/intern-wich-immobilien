// Live oder Test? Erkannt an der Datenbank, mit der die App verbunden ist (kein eigener Schalter nötig):
// wich-prod = live; alles andere (wich-dev auf dem Laptop oder auf intern-dev.wich-immobilien.de) = Testversion.
// Die Testversion zeigt oben eine gelbe Leiste und „TEST ·“ im Browser-Tab, damit niemand sie mit live verwechselt.
export const PROD_REF = "vjambrgvikpsfcamxnrc";

export function isTestStage(): boolean {
  return !(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").includes(PROD_REF);
}
