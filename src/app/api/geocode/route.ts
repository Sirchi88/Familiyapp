import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/family/context";
import { searchPlaces } from "@/lib/weather/open-meteo";

export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Nicht angemeldet" }, { status: 401 });

  const q = request.nextUrl.searchParams.get("q")?.trim() ?? "";
  if (q.length < 2 || q.length > 80) return NextResponse.json({ results: [] });

  try {
    return NextResponse.json({ results: await searchPlaces(q) });
  } catch (error) {
    console.error("[geocode]", error);
    return NextResponse.json({ error: "Ortssuche ist gerade nicht erreichbar." }, { status: 502 });
  }
}
