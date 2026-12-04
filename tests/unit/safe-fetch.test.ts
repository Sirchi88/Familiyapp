import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
const { isPrivateAddress, parsePublicUrl } = await import("@/lib/safe-fetch");

describe("SSRF-Schutz", () => {
  it("erlaubt nur öffentliche https-Adressen", () => {
    expect(parsePublicUrl("https://www.chefkoch.de/rezepte/1")?.hostname).toBe("www.chefkoch.de");
    expect(parsePublicUrl("webcal://abfall.example.de/kalender.ics")?.protocol).toBe("https:");
    for (const bad of ["http://example.com", "https://localhost/x", "https://127.0.0.1/", "https://[::1]/", "https://intranet/", "https://router.local/", "https://user:pw@example.com/", "https://example.com:8080/", "file:///etc/passwd", "kein link"]) {
      expect(parsePublicUrl(bad), bad).toBeNull();
    }
  });
  it("erkennt private Adressen", () => {
    for (const ip of ["10.0.0.1", "127.0.0.1", "169.254.169.254", "172.16.5.4", "192.168.1.1", "100.64.0.1", "::1", "fd00::1", "fe80::1", "::ffff:10.0.0.1", "0.0.0.0"]) {
      expect(isPrivateAddress(ip), ip).toBe(true);
    }
    for (const ip of ["8.8.8.8", "142.250.185.78", "2a00:1450:4001:80b::200e"]) expect(isPrivateAddress(ip), ip).toBe(false);
  });
});
