import "server-only";

import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

/**
 * Abruf externer, von Nutzern angegebener Adressen (Rezept-Links, iCal-Abos).
 * Schutz vor Server-Side Request Forgery:
 *  - nur https, keine IP-Adressen oder internen Hostnamen
 *  - alle aufgelösten Adressen müssen öffentlich sein
 *  - Weiterleitungen werden einzeln geprüft (max. 3)
 *  - Zeit- und Größenlimit
 */

export class SafeFetchError extends Error {}

export function isPublicHostname(host: string) {
  const h = host.toLowerCase().replace(/\.$/, "");
  if (!h || isIP(h) || h.includes(":")) return false;
  if (h === "localhost" || !h.includes(".")) return false;
  return !/\.(local|localhost|internal|intranet|lan|home|corp|test|invalid)$/.test(h);
}

export function isPrivateAddress(ip: string) {
  if (ip.startsWith("::ffff:")) return isPrivateAddress(ip.slice(7));
  if (isIP(ip) === 4) {
    const [a, b] = ip.split(".").map(Number);
    return (
      a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 192 && b === 0) ||
      (a === 198 && (b === 18 || b === 19)) || a >= 224
    );
  }
  const v6 = ip.toLowerCase();
  return v6 === "::" || v6 === "::1" || v6.startsWith("fc") || v6.startsWith("fd") || v6.startsWith("fe8") || v6.startsWith("fe9") || v6.startsWith("fea") || v6.startsWith("feb") || v6.startsWith("ff");
}

/** Prüft eine Adresse; webcal:// wird zu https:// umgeschrieben. */
export function parsePublicUrl(raw: string): URL | null {
  try {
    const url = new URL(raw.trim().replace(/^webcal:\/\//i, "https://"));
    if (url.protocol !== "https:" || url.username || url.password) return null;
    if (url.port && url.port !== "443") return null;
    return isPublicHostname(url.hostname) ? url : null;
  } catch {
    return null;
  }
}

async function assertResolvesPublic(host: string) {
  let addresses: { address: string }[];
  try {
    addresses = await lookup(host, { all: true });
  } catch {
    throw new SafeFetchError("Die Adresse konnte nicht gefunden werden.");
  }
  if (addresses.length === 0 || addresses.some((a) => isPrivateAddress(a.address))) {
    throw new SafeFetchError("Diese Adresse ist nicht erlaubt.");
  }
}

export async function safeFetchText(
  raw: string,
  { accept = "*/*", maxBytes = 2_000_000, timeoutMs = 10_000 }: { accept?: string; maxBytes?: number; timeoutMs?: number } = {},
): Promise<{ text: string; url: string; contentType: string }> {
  const first = parsePublicUrl(raw);
  if (!first) throw new SafeFetchError("Bitte eine öffentliche https-Adresse angeben.");
  let url: URL = first;
  const signal = AbortSignal.timeout(timeoutMs);

  for (let hop = 0; hop < 4; hop++) {
    await assertResolvesPublic(url.hostname);
    let res: Response;
    try {
      res = await fetch(url, {
        redirect: "manual",
        signal,
        headers: { accept, "user-agent": "FamilyHub/1.0 (+Rezept- und Kalenderimport)" },
      });
    } catch {
      throw new SafeFetchError("Die Seite konnte nicht geladen werden.");
    }

    if (res.status >= 300 && res.status < 400) {
      const next = res.headers.get("location");
      const target: URL | null = next ? parsePublicUrl(new URL(next, url).toString()) : null;
      if (!target) throw new SafeFetchError("Die Seite leitet auf eine nicht erlaubte Adresse weiter.");
      url = target;
      continue;
    }
    if (!res.ok) throw new SafeFetchError(`Die Seite antwortet mit Status ${res.status}.`);

    const reader = res.body?.getReader();
    if (!reader) return { text: "", url: url.toString(), contentType: res.headers.get("content-type") ?? "" };
    const chunks: Uint8Array[] = [];
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        await reader.cancel();
        throw new SafeFetchError("Die Seite ist zu groß.");
      }
      chunks.push(value);
    }
    const text = new TextDecoder().decode(Buffer.concat(chunks));
    return { text, url: url.toString(), contentType: res.headers.get("content-type") ?? "" };
  }
  throw new SafeFetchError("Zu viele Weiterleitungen.");
}
