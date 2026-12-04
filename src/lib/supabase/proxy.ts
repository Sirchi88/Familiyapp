import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import type { Database } from "@/types/database";
import { getSupabaseEnv } from "./env";

const PUBLIC_PATHS = ["/login", "/registrieren", "/auth", "/passwort-vergessen", "/offline"];
// Per geheimem Token bzw. CRON_SECRET geschützt – ohne Anmeldung erreichbar
const TOKEN_PATHS = ["/api/feed", "/wand", "/api/cron"];

function isPublic(pathname: string) {
  return PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

/**
 * Aktualisiert die Supabase-Session bei jedem Request und leitet nicht
 * angemeldete Nutzer zur Anmeldung um. Die eigentliche Autorisierung
 * erfolgt zusätzlich serverseitig und per Row Level Security.
 */
export async function updateSession(request: NextRequest) {
  if (TOKEN_PATHS.some((p) => request.nextUrl.pathname.startsWith(`${p}/`))) {
    // Keine Session nötig; Cookies werden nicht angefasst
    return NextResponse.next({ request });
  }
  let response = NextResponse.next({ request });
  const { url, key } = getSupabaseEnv();

  const supabase = createServerClient<Database>(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  const { data } = await supabase.auth.getClaims();
  const isAuthenticated = Boolean(data?.claims?.sub);
  const { pathname, search } = request.nextUrl;

  if (!isAuthenticated && !isPublic(pathname)) {
    const target = request.nextUrl.clone();
    target.pathname = "/login";
    target.search = pathname === "/" ? "" : `?next=${encodeURIComponent(pathname + search)}`;
    return NextResponse.redirect(target);
  }

  if (isAuthenticated && (pathname === "/login" || pathname === "/registrieren")) {
    const target = request.nextUrl.clone();
    target.pathname = "/";
    target.search = "";
    return NextResponse.redirect(target);
  }

  return response;
}
