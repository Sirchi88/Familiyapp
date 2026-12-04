import "server-only";

import Anthropic from "@anthropic-ai/sdk";

/**
 * 🔌 Externe Integration: Anthropic (Claude).
 * Der Schlüssel liegt ausschließlich serverseitig in ANTHROPIC_API_KEY –
 * er wird nie an den Browser gegeben.
 */
export const AI_MODEL = "claude-opus-5-5";
export const AI_FALLBACK_BETA = "server-side-fallback-2026-07-01";

export function isAiConfigured() {
  return Boolean(process.env.ANTHROPIC_API_KEY?.trim());
}

let client: Anthropic | null = null;
export function getAnthropic() {
  client ??= new Anthropic({ maxRetries: 2, timeout: 90_000 });
  return client;
}
