import { createHash, randomBytes } from "node:crypto";

/** Zufälliger, nicht erratbarer Token (256 Bit, URL-sicher) */
export function newShareToken() {
  return randomBytes(32).toString("base64url");
}

/** Muss zu public.share_token_hash() in der Datenbank passen */
export function hashShareToken(token: string) {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

export const isShareTokenShape = (token: string) => /^[A-Za-z0-9_-]{32,100}$/.test(token);
