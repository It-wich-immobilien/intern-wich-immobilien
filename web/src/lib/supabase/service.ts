// Supabase mit dem Secret Key – umgeht den Zeilenschutz. NUR auf dem Server und NUR nach eigener Rechteprüfung
// (z. B. „Admin + Authenticator“) oder im Cron benutzen. Der Key steht in .env.production.local, nie in Git.
import { createClient } from "@supabase/supabase-js";

export function serviceClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error("SUPABASE_SECRET_KEY missing");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
