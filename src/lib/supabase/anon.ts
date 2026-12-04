import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { getSupabaseEnv } from "./env";

/**
 * Client ohne Anmeldung (Rolle anon) für öffentliche, per geheimem Token
 * geschützte Endpunkte. Hat per RLS keinen Tabellenzugriff, sondern ruft nur
 * die dafür freigegebenen Funktionen auf (display_data, calendar_feed_data).
 */
export function createAnonClient() {
  const { url, key } = getSupabaseEnv();
  return createClient<Database>(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
