import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { getServiceKey } from "@/lib/supabase/admin";
import { isPushConfigured } from "@/features/notifications/push";
import { runNotifications } from "@/features/notifications/run";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

function authorized(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 16) return false;
  const given = request.headers.get("authorization") ?? "";
  const expected = `Bearer ${secret}`;
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * 🔌 Wird alle 15 Minuten von außen aufgerufen (z. B. cron-job.org oder
 * Supabase pg_cron) mit „Authorization: Bearer <CRON_SECRET>“.
 */
async function handle(request: Request) {
  if (!authorized(request)) return NextResponse.json({ error: "Nicht erlaubt" }, { status: 401 });
  if (!isPushConfigured() || !getServiceKey()) {
    return NextResponse.json({ error: "Mitteilungen sind nicht eingerichtet (VAPID-Schlüssel / SUPABASE_SECRET_KEY fehlen)." }, { status: 503 });
  }
  try {
    const result = await runNotifications();
    return NextResponse.json({ ok: true, ...result });
  } catch (e) {
    console.error("[cron/notifications]", e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "Fehler beim Versand" }, { status: 500 });
  }
}

export const GET = handle;
export const POST = handle;
