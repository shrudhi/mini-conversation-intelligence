import { z } from "zod";
import { assignedTeamForTicket } from "./classification";
import { flowModuleLabel, type FlowModuleId } from "./conversation-flow";
import { asksForHuman } from "./language";
import type { ConversationState, PersistedSession } from "./types";

export const CALL_OUTCOMES = [
  "resolved_by_agent",
  "ticket_created",
  "human_requested",
  "opted_out",
  "dropped_mid_flow",
  "out_of_scope",
] as const;

export type CallOutcome = (typeof CALL_OUTCOMES)[number];

export const CALL_OUTCOME_LABELS: Record<CallOutcome, string> = {
  resolved_by_agent: "Resolved by agent",
  ticket_created: "Ticket created",
  human_requested: "Human requested",
  opted_out: "Opted out",
  dropped_mid_flow: "Dropped mid-flow",
  out_of_scope: "Out of scope",
};

export const WritebackSchema = z.object({
  orderId: z.string().min(1),
  issueType: z.string().min(1),
  policyRules: z.array(z.string().min(1)).min(1),
  actionTaken: z.string().min(1),
  ticketType: z.string().nullable(),
  customerSentiment: z.string().min(1),
  outcome: z.enum(CALL_OUTCOMES),
  handoffNote: z.string().min(20),
});

export type TicketWriteback = z.infer<typeof WritebackSchema>;

export type WritebackResult = {
  record: Partial<TicketWriteback> | null;
  status: "success" | "failed";
  missing: string[];
  label: string;
};

const OPT_OUT =
  /\b((please )?stop( (the )?(call|chat|conversation|this))?|don'?t contact( me)?|do not contact( me)?|don'?t call( me)?|do not call( me)?|opt[- ]?out|unsubscribe|don'?t record|do not record|stop recording|i (do not|don'?t) (want to be |consent to )record|refuse recording)\b/i;

const OPT_OUT_HI = /बंद करो|रिकॉर्ड मत|संपर्क मत|कॉल मत|मुझे कॉल न|रिकॉर्डिंग बंद/u;

export function isOptOutRequest(text: string): boolean {
  return OPT_OUT.test(text) || OPT_OUT_HI.test(text);
}

export function hasDisclosure(text: string): boolean {
  const ai = /\bAI\b|artificial intelligence|एआई|AI assistant|AI सहायक/i.test(text);
  const recording = /record/i.test(text) || /रिकॉर्ड/u.test(text);
  return ai && recording;
}

export function classifyCallOutcome(state: ConversationState): {
  outcome: CallOutcome;
  droppedAtModule: FlowModuleId | null;
} {
  if (state.optedOut || state.turns.some((turn) => isOptOutRequest(turn.customerText))) {
    return { outcome: "opted_out", droppedAtModule: null };
  }
  if (state.ticketId) {
    return { outcome: "ticket_created", droppedAtModule: null };
  }
  const human = state.turns.some(
    (turn) => asksForHuman(turn.customerText) || turn.proposedAction === "human_review" || turn.ticket?.type === "human_review",
  );
  if (human) {
    return { outcome: "human_requested", droppedAtModule: null };
  }
  const customerText = state.turns.map((turn) => turn.customerText).join(" ");
  const careAsk =
    Boolean(state.selectedOrderId || state.verifiedOrderId) ||
    /refund|return|pickup|order|ticket|delivery|quality|vw-\d+|hello|hi\b|help|रिफंड|रिटर्न|ऑर्डर|पिकअप/i.test(customerText);
  if (state.turns.length > 0 && !careAsk) {
    return { outcome: "out_of_scope", droppedAtModule: null };
  }
  const last = state.turns.at(-1);
  const answered =
    Boolean(last?.disclosed) ||
    Boolean(state.ticketId) ||
    /ticket|Shall I create|human|person/i.test(last?.responseText ?? "");
  const moduleId = state.flowModule && state.flowModule !== "greeting_disclosure" ? state.flowModule : inferModule(state);
  if (!answered && (moduleId === "greeting_disclosure" || moduleId === "identify_order" || moduleId === "diagnose_issue")) {
    return { outcome: "dropped_mid_flow", droppedAtModule: moduleId };
  }
  return { outcome: "resolved_by_agent", droppedAtModule: null };
}

function inferModule(state: ConversationState): FlowModuleId {
  if (state.optedOut || state.ticketId) return "closing";
  if (state.turns.at(-1)?.disclosed) return "resolve_action";
  if (state.verifiedOrderId || state.selectedOrderId) return "diagnose_issue";
  if (state.turns.length > 0) return "identify_order";
  return "greeting_disclosure";
}

export function nextFlowModule(state: ConversationState): FlowModuleId {
  if (state.optedOut) return "closing";
  if (state.turns.length === 0) return "greeting_disclosure";
  if (!state.verifiedOrderId && !state.selectedOrderId) return "identify_order";
  const last = state.turns.at(-1);
  if (state.ticketId || last?.ticket?.ticketId) return "closing";
  if (state.pendingAction) return "resolve_action";
  if (last?.disclosed) return "resolve_action";
  if (state.verifiedOrderId) return "diagnose_issue";
  return "identify_order";
}

export function extractWriteback(session: PersistedSession | ConversationState): WritebackResult {
  const classified = classifyCallOutcome(session);
  const orderId = session.verifiedOrderId ?? session.selectedOrderId ?? "";
  const citations = [...new Set(session.turns.flatMap((turn) => turn.citations.map((item) => item.policyId)))];
  const issueType = session.liveIssueFocus || session.turns.at(-1)?.customerText.slice(0, 80) || "";
  const actionTaken = session.ticketId
    ? `Created ${session.ticketType ?? "support"} ticket ${session.ticketId}`
    : classified.outcome === "opted_out"
      ? "Ended the chat after the customer opted out"
      : classified.outcome === "human_requested"
        ? "Handled a request for a human agent"
        : session.turns.at(-1)?.responseText
          ? "Explained status from the signed-in case"
          : "";
  const sentiment = session.liveSentiment || "neutral";
  const handoffNote = [
    `Outcome: ${CALL_OUTCOME_LABELS[classified.outcome]}${
      classified.droppedAtModule ? ` at ${flowModuleLabel(classified.droppedAtModule)}` : ""
    }.`,
    orderId ? `Order ${orderId}. Issue: ${issueType || "not stated"}.` : "No order id on the record.",
    session.ticketId
      ? `Ticket ${session.ticketId} (${session.ticketType ?? "support"}) assigned to ${assignedTeamForTicket(session.ticketType)}. Call the customer and update them. Sentiment: ${sentiment}.`
      : `No ticket. Sentiment: ${sentiment}. Last ask: ${session.turns.at(-1)?.customerText.slice(0, 120) || "n/a"}.`,
  ].join(" ");

  const candidate = {
    orderId,
    issueType: issueType || (classified.outcome === "opted_out" ? "opt_out" : ""),
    policyRules: citations.length ? citations : classified.outcome === "opted_out" ? ["DISCLOSURE"] : [],
    actionTaken,
    ticketType: session.ticketType,
    customerSentiment: sentiment,
    outcome: classified.outcome,
    handoffNote,
  };

  const parsed = WritebackSchema.safeParse(candidate);
  if (parsed.success) {
    return { record: parsed.data, status: "success", missing: [], label: "Writeback: success" };
  }
  const missing = [
    ...new Set(
      parsed.error.issues.map((issue) => {
        const path = issue.path[0];
        return typeof path === "string" ? path : "record";
      }),
    ),
  ];
  return {
    record: candidate,
    status: "failed",
    missing,
    label: `Failed validation (missing: ${missing.join(", ")})`,
  };
}

export function finalizeSessionPlatform(session: PersistedSession): PersistedSession {
  const classified = classifyCallOutcome(session);
  const writeback = extractWriteback(session);
  return {
    ...session,
    flowModule: session.optedOut ? "closing" : session.flowModule ?? nextFlowModule(session),
    callOutcome: classified.outcome,
    droppedAtModule: classified.droppedAtModule,
    writeback: writeback.record,
    writebackStatus: writeback.status,
    writebackMissing: writeback.missing,
  };
}
