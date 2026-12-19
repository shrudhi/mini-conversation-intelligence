import { sessionCustomerId, sessionOrderId } from "./conversation-metrics";
import type { PersistedSession } from "./types";

/** Repeated calls on the same demo profile inside this window are internal tests. */
export const TEST_REPEAT_WINDOW_MS = 60 * 60 * 1000;

export type SessionAudience = "internal_test" | "customer";

export type AudienceTag = {
  sessionId: string;
  audience: SessionAudience;
  reasons: string[];
  profileKey: string | null;
  orderId: string | null;
  customerId: string | null;
  createdAt: string;
  turns: number;
  ended: boolean;
};

export function demoProfileKey(session: PersistedSession): string | null {
  return sessionCustomerId(session) || sessionOrderId(session);
}

/**
 * Tag live sessions as Internal test vs Customer.
 * Internal test when the chat was ended on the first turn, or when the same
 * demo profile already had a session within the short repeat window.
 */
export function tagSessionAudience(sessions: PersistedSession[]): Map<string, AudienceTag> {
  const tags = new Map<string, AudienceTag>();
  const live = sessions
    .filter((session) => session.source === "live" && session.turns.length > 0 && !session.id.startsWith("demo-"))
    .slice()
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));

  const lastByProfile = new Map<string, number>();

  for (const session of live) {
    const reasons: string[] = [];
    const profileKey = demoProfileKey(session);
    const created = Date.parse(session.createdAt);

    if (session.ended && session.turns.length <= 1) {
      reasons.push("Ended within the first turn");
    }

    if (profileKey && Number.isFinite(created)) {
      const previous = lastByProfile.get(profileKey);
      if (previous !== undefined && created - previous <= TEST_REPEAT_WINDOW_MS && created >= previous) {
        const gapMin = Math.max(0, Math.round((created - previous) / 60000));
        reasons.push(`Repeated session with the same demo profile within 60 minutes (${gapMin} min later)`);
      }
      lastByProfile.set(profileKey, created);
    }

    tags.set(session.id, {
      sessionId: session.id,
      audience: reasons.length ? "internal_test" : "customer",
      reasons,
      profileKey,
      orderId: sessionOrderId(session),
      customerId: sessionCustomerId(session),
      createdAt: session.createdAt,
      turns: session.turns.length,
      ended: session.ended,
    });
  }

  for (const session of sessions) {
    if (tags.has(session.id)) continue;
    tags.set(session.id, {
      sessionId: session.id,
      audience: "customer",
      reasons: [],
      profileKey: demoProfileKey(session),
      orderId: sessionOrderId(session),
      customerId: sessionCustomerId(session),
      createdAt: session.createdAt,
      turns: session.turns.length,
      ended: session.ended,
    });
  }

  return tags;
}

export function isCustomerSession(session: PersistedSession, tags: Map<string, AudienceTag>): boolean {
  return (tags.get(session.id)?.audience ?? "customer") === "customer";
}

export function filterSessionsByAudience(
  sessions: PersistedSession[],
  tags: Map<string, AudienceTag>,
  includeInternalTests: boolean,
): PersistedSession[] {
  if (includeInternalTests) return sessions;
  return sessions.filter((session) => isCustomerSession(session, tags));
}
