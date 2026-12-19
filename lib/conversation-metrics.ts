import { asksForHuman } from "./language";
import { getCaseByOrderId } from "./cases";
import { getCustomerByOrderId } from "./customer-profiles";
import { COST_ESTIMATES, ISSUE_LABELS } from "./dashboard-config";
import type { PersistedSession } from "./types";
import type { EscalationType } from "./constants";

export type DashboardOutcome =
  | "resolved_by_ai"
  | "ticket_payments"
  | "ticket_logistics"
  | "ticket_exceptions"
  | "asked_for_human"
  | "dropped_mid_call";

export const DASHBOARD_OUTCOME_LABELS: Record<DashboardOutcome, string> = {
  resolved_by_ai: "Resolved by AI",
  ticket_payments: "Ticket raised (Payments)",
  ticket_logistics: "Ticket raised (Logistics)",
  ticket_exceptions: "Ticket raised (Exceptions)",
  asked_for_human: "Asked for a human",
  dropped_mid_call: "Dropped mid-call",
};

export function sessionCustomerId(session: PersistedSession): string | null {
  if (session.customerId) return session.customerId;
  const orderId = session.verifiedOrderId ?? session.selectedOrderId;
  return orderId ? getCustomerByOrderId(orderId)?.customerId ?? null : null;
}

export function sessionOrderId(session: PersistedSession): string | null {
  return session.verifiedOrderId ?? session.selectedOrderId ?? null;
}

export function customerIssueKey(session: PersistedSession): string | null {
  const orderId = sessionOrderId(session);
  const issue = orderId ? getCaseByOrderId(orderId)?.issue ?? null : null;
  if (issue && ISSUE_LABELS[issue]) return issue;
  return null;
}

export function customerIssueLabel(session: PersistedSession): string | null {
  const key = customerIssueKey(session);
  return key ? ISSUE_LABELS[key] ?? null : null;
}

function ticketTeam(type: EscalationType | null | undefined): DashboardOutcome | null {
  if (type === "payment_support") return "ticket_payments";
  if (type === "logistics") return "ticket_logistics";
  if (type === "human_review") return "ticket_exceptions";
  return null;
}

export function askedForHuman(session: PersistedSession): boolean {
  return (
    session.liveIssueFocus === "human" ||
    session.turns.some(
      (turn) =>
        asksForHuman(turn.customerText) ||
        turn.proposedAction === "human_review" ||
        turn.ticket?.type === "human_review",
    )
  );
}

export function classifyDashboardOutcome(session: PersistedSession): DashboardOutcome {
  if (askedForHuman(session)) return "asked_for_human";
  const ticketOutcome = ticketTeam(session.ticketType);
  if (session.ticketId && ticketOutcome) return ticketOutcome;
  if (!session.ended || session.optedOut || session.turns.length === 0) return "dropped_mid_call";
  if (session.callOutcome === "dropped_mid_flow" || session.callOutcome === "opted_out" || session.callOutcome === "out_of_scope") {
    return "dropped_mid_call";
  }
  return "resolved_by_ai";
}

export function conversationDurationMs(session: PersistedSession): number | null {
  const firstTurn = session.turns[0]?.at;
  const lastTurn = session.turns.at(-1)?.at;
  const start = Date.parse(firstTurn || session.createdAt);
  const end = Date.parse(lastTurn || session.updatedAt);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return null;
  return end - start;
}

export function conversationCostInr(session: PersistedSession): number {
  let sttSeconds = 0;
  let inputTokens = 0;
  let outputTokens = 0;
  let ttsChars = 0;
  for (const turn of session.turns) {
    sttSeconds += turn.usage.audioSeconds ?? turn.stt?.durationSeconds ?? 0;
    inputTokens += turn.usage.inputTokens ?? 0;
    outputTokens += turn.usage.outputTokens ?? 0;
    if (turn.speech.status === "generated") ttsChars += turn.responseText.length;
  }
  return (
    sttSeconds * COST_ESTIMATES.sttPerSecondInr +
    (inputTokens / 1000) * COST_ESTIMATES.llmInputPer1kTokensInr +
    (outputTokens / 1000) * COST_ESTIMATES.llmOutputPer1kTokensInr +
    (ttsChars / 1000) * COST_ESTIMATES.ttsPer1kCharsInr
  );
}

export function weekStartIso(iso: string): string {
  const stamp = Date.parse(iso);
  if (!Number.isFinite(stamp)) return iso.slice(0, 10);
  const date = new Date(stamp);
  const day = date.getUTCDay();
  const diff = day === 0 ? 6 : day - 1;
  date.setUTCDate(date.getUTCDate() - diff);
  return date.toISOString().slice(0, 10);
}

export function formatMmSs(ms: number | null): string {
  if (ms === null || !Number.isFinite(ms)) return "—";
  const totalSeconds = Math.max(0, Math.round(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

export function formatHoursMinutes(hours: number | null): string {
  if (hours === null || !Number.isFinite(hours)) return "—";
  const totalMinutes = Math.max(0, Math.round(hours * 60));
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return `${h}h ${m}m`;
}

export function formatInr(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return "—";
  return `₹${value.toFixed(2)}`;
}
