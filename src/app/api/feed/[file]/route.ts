import { createAnonClient } from "@/lib/supabase/anon";
import { buildIcs, type FeedEvent } from "@/features/connections/ics";
import { isShareTokenShape } from "@/features/connections/tokens";

/**
 * Geheimer Kalender-Feed (iCal) zum Abonnieren in Google, Apple oder Outlook –
 * und darüber auch für Alexa. Zugriff nur mit gültigem, nicht widerrufenem Token.
 */
export async function GET(_request: Request, ctx: RouteContext<"/api/feed/[file]">) {
  const { file } = await ctx.params;
  const token = file.replace(/\.ics$/i, "");
  if (!isShareTokenShape(token)) return new Response("Nicht gefunden", { status: 404 });

  const supabase = createAnonClient();
  const { data, error } = await supabase.rpc("calendar_feed_data", { p_token: token });
  if (error) {
    console.error("[feed]", error.message);
    return new Response("Kalender gerade nicht verfügbar", { status: 503 });
  }
  if (!data) return new Response("Nicht gefunden", { status: 404 });

  const payload = data as unknown as { family: { name: string; timezone: string }; events: FeedEvent[] };
  const body = buildIcs({ name: payload.family.name, timezone: payload.family.timezone, events: payload.events });
  return new Response(body, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'inline; filename="family-hub.ics"',
      "Cache-Control": "private, max-age=900",
      "X-Robots-Tag": "noindex",
    },
  });
}
