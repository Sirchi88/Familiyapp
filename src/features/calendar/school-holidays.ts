import "server-only";

import { z } from "zod";

/**
 * Schulferien über die OpenHolidays API (https://openholidaysapi.org) –
 * offene Daten, kein API-Schlüssel nötig. Bei Nichterreichbarkeit wird
 * nichts angezeigt (keine erfundenen Daten).
 */

const responseSchema = z.array(
  z.object({
    startDate: z.string(),
    endDate: z.string(),
    name: z.array(z.object({ language: z.string(), text: z.string() })),
  }),
);

export interface SchoolHoliday {
  startDate: string;
  endDate: string;
  name: string;
}

export function parseSchoolHolidays(json: unknown): SchoolHoliday[] {
  return responseSchema.parse(json).map((h) => ({
    startDate: h.startDate,
    endDate: h.endDate,
    name: (h.name.find((n) => n.language === "DE") ?? h.name[0])?.text ?? "Ferien",
  }));
}

export async function fetchSchoolHolidays(stateCode: string, from: string, to: string): Promise<SchoolHoliday[] | null> {
  const params = new URLSearchParams({
    countryIsoCode: "DE",
    subdivisionCode: `DE-${stateCode}`,
    languageIsoCode: "DE",
    validFrom: from,
    validTo: to,
  });
  try {
    const res = await fetch(`https://openholidaysapi.org/SchoolHolidays?${params}`, {
      headers: { accept: "application/json" },
      next: { revalidate: 86400 },
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return null;
    return parseSchoolHolidays(await res.json());
  } catch {
    return null;
  }
}
