import "server-only";

import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

/**
 * Dienst-Client mit geheimem Schlüssel (umgeht RLS). NUR für serverseitige
 * Hintergrundaufgaben ohne angemeldete Person – aktuell ausschließlich den
 * Mitteilungsdienst (/api/cron/notifications). Niemals im Browser verwenden.
 */
export function getServiceKey() {
  return process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY ?? null;
}

export function createAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = getServiceKey();
  if (!url || !key) throw new Error("SUPABASE_SECRET_KEY fehlt (nur serverseitig setzen).");
  return createClient<Database>(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
