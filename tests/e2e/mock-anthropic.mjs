/**
 * Test-Attrappe der Anthropic-Messages-API für den End-to-End-Test.
 * Die App wird dafür mit ANTHROPIC_BASE_URL=http://127.0.0.1:4010 und einem
 * beliebigen ANTHROPIC_API_KEY gestartet. Es werden keine echten KI-Anfragen gestellt.
 * Die Antworten sind fest geskriptet – sie prüfen den Ablauf (Werkzeuge,
 * Vorschläge, Bestätigung), nicht die Qualität der KI.
 */
import { createServer } from "node:http";

const berlin = (offsetDays = 0) => new Date(Date.now() + offsetDays * 86_400_000).toLocaleDateString("sv-SE", { timeZone: "Europe/Berlin" });
let counter = 0;
const message = (content, stop_reason) => ({
  id: `msg_mock_${++counter}`,
  type: "message",
  role: "assistant",
  model: "claude-opus-5-5",
  content,
  stop_reason,
  stop_sequence: null,
  usage: { input_tokens: 100, output_tokens: 20 },
});
const toolUse = (name, input) => message([{ type: "tool_use", id: `toolu_mock_${++counter}`, name, input }], "tool_use");
const text = (t) => message([{ type: "text", text: t }], "end_turn");

export const requests = [];

function respond(body) {
  if (body.output_config?.format) {
    return text(
      JSON.stringify({
        title: "Rechnung Kinderarzt",
        kind: "invoice",
        issuer: "Praxis Dr. Huber",
        document_date: berlin(),
        due_date: berlin(14),
        due_note: "Zahlungsziel",
        amount: 45.5,
        member_name: "Mia",
      }),
    );
  }
  const last = body.messages.at(-1);
  if (Array.isArray(last.content) && last.content.some((b) => b.type === "tool_result")) {
    const result = last.content.find((b) => b.type === "tool_result");
    const raw = typeof result.content === "string" ? result.content : result.content.map((c) => c.text).join("");
    if (raw.startsWith("Vorschlag erstellt")) return text("Ich habe dir unten einen Vorschlag vorbereitet. Bitte mit „Übernehmen“ bestätigen.");
    try {
      const data = JSON.parse(raw);
      if (data.events) return text(`Morgen steht an: ${data.events.map((e) => `${e.title} (${e.time})`).join(", ") || "nichts"}.`);
    } catch {
      /* kein JSON */
    }
    return text(`Ergebnis: ${raw.slice(0, 200)}`);
  }
  const q = typeof last.content === "string" ? last.content : last.content.map((b) => b.text ?? "").join(" ");
  const tools = (body.tools ?? []).map((t) => t.name);
  if (/morgen an/i.test(q) && tools.includes("get_calendar")) return toolUse("get_calendar", { from: berlin(1), to: berlin(1) });
  if (/einkaufsliste/i.test(q) && tools.includes("propose_shopping_items"))
    return toolUse("propose_shopping_items", { items: [{ name: "Haferflocken", quantity: 2, unit: "Pck" }, { name: "Bananen" }] });
  if (/kinderarzt/i.test(q) && tools.includes("propose_event"))
    return toolUse("propose_event", { title: "Kinderarzt Mia", date: berlin(2), start_time: "15:00", member_names: ["Mia"] });
  return text(`Ich kann hier nur lesen. Verfügbare Werkzeuge: ${tools.join(", ")}`);
}

export function startMockAnthropic(port = 4010) {
  const server = createServer((req, res) => {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      if (req.method !== "POST" || !req.url.startsWith("/v1/messages")) {
        res.writeHead(404).end();
        return;
      }
      const body = JSON.parse(raw);
      requests.push({ headers: req.headers, body });
      res.writeHead(200, { "content-type": "application/json", "request-id": `req_mock_${counter}` });
      res.end(JSON.stringify(respond(body)));
    });
  });
  return new Promise((resolve) => server.listen(port, "127.0.0.1", () => resolve(server)));
}
