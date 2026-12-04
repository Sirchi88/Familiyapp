import "server-only";

import { sendNotification, WebPushError } from "web-push";

export interface PushTarget {
  endpoint: string;
  p256dh: string;
  auth: string;
}

export interface PushPayload {
  title: string;
  body: string;
  url: string;
  tag: string;
}

/** 🔌 Web Push ist nur mit VAPID-Schlüsseln aktiv (siehe SETUP.md) */
export function isPushConfigured() {
  return Boolean(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);
}

function vapidSubject() {
  const site = process.env.NEXT_PUBLIC_SITE_URL;
  return process.env.VAPID_SUBJECT ?? (site?.startsWith("https://") ? site : "mailto:familyhub@example.invalid");
}

/** Sendet eine Mitteilung. Liefert "gone", wenn das Gerät abgemeldet ist. */
export async function sendPush(target: PushTarget, payload: PushPayload): Promise<"ok" | "gone" | "error"> {
  try {
    await sendNotification({ endpoint: target.endpoint, keys: { p256dh: target.p256dh, auth: target.auth } }, JSON.stringify(payload), {
      TTL: 60 * 60 * 6,
      urgency: "normal",
      topic: payload.tag.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 32) || undefined,
      vapidDetails: {
        subject: vapidSubject(),
        publicKey: process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!,
        privateKey: process.env.VAPID_PRIVATE_KEY!,
      },
    });
    return "ok";
  } catch (e) {
    if (e instanceof WebPushError && (e.statusCode === 404 || e.statusCode === 410)) return "gone";
    console.error("[push]", e instanceof Error ? e.message : e);
    return "error";
  }
}
