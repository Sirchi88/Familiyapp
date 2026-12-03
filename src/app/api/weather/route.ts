import { NextResponse } from "next/server";
import { getFamilyContext } from "@/lib/family/context";
import { fetchForecast } from "@/lib/weather/open-meteo";

/** Wetter für den hinterlegten Wohnort der aktiven Familie. */
export async function GET() {
  const { family } = await getFamilyContext();
  if (family.latitude === null || family.longitude === null) {
    return NextResponse.json({ status: "no-location" });
  }
  try {
    const forecast = await fetchForecast(family.latitude, family.longitude, family.timezone);
    return NextResponse.json({ status: "ok", location: family.location_name, forecast });
  } catch (error) {
    console.error("[weather]", error);
    return NextResponse.json(
      { status: "error", message: "Wetterdaten sind gerade nicht erreichbar." },
      { status: 502 },
    );
  }
}
