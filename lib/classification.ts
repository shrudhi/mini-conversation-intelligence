import type { EscalationType } from "./constants";
import { formatInr } from "./cases";
import { getCustomerByOrderId } from "./customer-profiles";
import { assessPriority, type CustomerProfile, type PriorityAssessment } from "./priority";
import { decideCase } from "./rules";
import type { CaseRecord } from "./types";

export type Handler = "agent" | "payment_team" | "support" | "human_support";
export type EscalationBand = "none" | "watch" | "escalated" | "critical";
export type FollowUpStatus =
  | "queued"
  | "waiting_pickup"
  | "callback_scheduled"
  | "in_progress"
  | "customer_updated"
  | "resolved"
  | "unreachable"
  | "reopened";

export type IssueClassification = {
  problemClass: string;
  problemLabel: string;
  intent: string;
  customerExperience: {
    sentiment: string;
    behavior: string;
    priorContacts: number;
    escalationLevel: number;
    summary: string;
  };
  escalation: {
    level: EscalationBand;
    label: string;
    reasons: string[];
  };
  priority: PriorityAssessment;
  handler: Handler;
  handlerLabel: string;
  assignedTeam: string;
  assignedQueue: string;
  ticketNeeded: boolean;
  ticketType: EscalationType | null;
  followUpAction: string;
  humanSummary: string;
};

export function classifyIssue(input: {
  record: CaseRecord;
  customer?: CustomerProfile | null;
  liveSentiment?: string | null;
  liveIssueFocus?: string | null;
  liveBoost?: number;
  ticketId?: string | null;
  ticketType?: EscalationType | null;
  humanRequested?: boolean;
}): IssueClassification {
  const customer = input.customer ?? getCustomerByOrderId(input.record.orderId);
  const decision = decideCase(input.record);
  const priority = customer
    ? assessPriority({
        record: input.record,
        customer,
        liveSentiment: input.liveSentiment ?? undefined,
        liveIssueFocus: input.liveIssueFocus ?? undefined,
        liveBoost: input.liveBoost,
      })
    : fallbackPriority(input.record);

  const ticketType = input.ticketType ?? decision.escalationType;
  const ticketNeeded = Boolean(input.ticketId) || Boolean(decision.eligible && decision.offer && decision.escalationType);
  const handler = handlerFor(ticketType, ticketNeeded);
  const assigned = assignmentFor(handler, Boolean(input.humanRequested) && ticketNeeded);
  const problem = problemFor(input.record);
  const intent = intentFor(input.record, input.liveIssueFocus);
  const sentiment = input.liveSentiment || customer?.behavior || "calm";
  const escalation = escalationFor(input.record, priority, sentiment, Boolean(input.ticketId));
  const followUpAction = followUpFor(
    handler,
    ticketNeeded,
    Boolean(input.ticketId),
    input.ticketId ?? null,
    Boolean(input.humanRequested) && ticketNeeded,
  );

  const customerExperience = {
    sentiment,
    behavior: customer?.behavior ?? "uncertain",
    priorContacts: input.record.priorContacts,
    escalationLevel: customer?.escalationLevel ?? 0,
    summary: experienceSummary(customer, sentiment, input.record.priorContacts),
  };

  const classification: IssueClassification = {
    problemClass: problem.id,
    problemLabel: problem.label,
    intent,
    customerExperience,
    escalation,
    priority,
    handler,
    handlerLabel: assigned.handlerLabel,
    assignedTeam: assigned.team,
    assignedQueue: assigned.queue,
    ticketNeeded,
    ticketType: ticketNeeded ? ticketType : null,
    followUpAction,
    humanSummary: "",
  };
  classification.humanSummary = buildHumanSummary({
    record: input.record,
    customer,
    classification,
    ticketId: input.ticketId ?? null,
  });
  return classification;
}

export function customerCallbackLine(team: string, language: "en" | "hi" | "hinglish" = "en"): string {
  if (team === "Exceptions" || team === "Care specialist") {
    if (language === "hi") return "Exceptions से एक व्यक्ति कुछ समय में इस समस्या के बारे में आपको कॉल करेगा।";
    if (language === "hinglish") return "Exceptions se ek person kuch time mein is issue ke baare mein aapko call karega.";
    return "A person from Exceptions will call you in some time regarding this issue.";
  }
  if (team === "Care agent") {
    if (language === "hi") return "एक केयर एजेंट कुछ समय में इस समस्या के बारे में आपको कॉल करेगा।";
    if (language === "hinglish") return "Ek Care agent kuch time mein is issue ke baare mein aapko call karega.";
    return "A Care agent will call you in some time regarding this issue.";
  }
  if (language === "hi") {
    return `${team} से एक व्यक्ति कुछ समय में इस समस्या के बारे में आपको कॉल करेगा।`;
  }
  if (language === "hinglish") {
    return `${team} se ek person kuch time mein is issue ke baare mein aapko call karega.`;
  }
  return `A person from ${team} will call you in some time regarding this issue.`;
}

export function assignedTeamForTicket(type: EscalationType | null | undefined): string {
  return assignmentFor(handlerFor(type ?? null, Boolean(type))).team;
}

function handlerFor(ticketType: EscalationType | null, ticketNeeded: boolean): Handler {
  if (!ticketNeeded || !ticketType) return "agent";
  if (ticketType === "payment_support") return "payment_team";
  if (ticketType === "logistics") return "support";
  return "human_support";
}

function assignmentFor(
  handler: Handler,
  humanRequested = false,
): { handlerLabel: string; team: string; queue: string } {
  if (humanRequested) {
    return { handlerLabel: "Exceptions", team: "Exceptions", queue: "exceptions" };
  }
  if (handler === "payment_team") {
    return { handlerLabel: "Payments", team: "Payments", queue: "payments" };
  }
  if (handler === "support") {
    return { handlerLabel: "Logistics", team: "Logistics", queue: "logistics" };
  }
  if (handler === "human_support") {
    return { handlerLabel: "Exceptions", team: "Exceptions", queue: "exceptions" };
  }
  return { handlerLabel: "Care agent", team: "Care agent", queue: "care-agent" };
}

function problemFor(record: CaseRecord): { id: string; label: string } {
  if (record.caseState === "refund_overdue" || (record.refund.workingDaysSinceInitiation ?? 0) > (record.paymentMethod === "cod" ? 10 : 7)) {
    return { id: "refund_overdue", label: "Overdue refund" };
  }
  if (record.issue === "pickup_delay") return { id: "pickup_delay", label: "Delayed return pickup" };
  if (record.issue === "qc_fail") return { id: "qc_fail", label: "Quality check failed" };
  if (record.issue === "wrong_item") return { id: "wrong_item", label: "Wrong item / final-sale exception" };
  if (record.issue === "unknown_status") return { id: "unknown_status", label: "Return status unavailable" };
  if (record.issue === "refund_unreceived") return { id: "refund_in_window", label: "Refund still inside the normal window" };
  return { id: record.issue || "order_status", label: "Order status" };
}

function intentFor(record: CaseRecord, liveIssueFocus?: string | null): string {
  if (liveIssueFocus && liveIssueFocus !== "general") return liveIssueFocus.replaceAll("_", " ");
  if (record.issue === "pickup_delay") return "pickup status";
  if (record.issue === "qc_fail") return "quality check outcome";
  if (record.issue === "wrong_item") return "wrong item exception";
  if (record.issue === "unknown_status") return "missing return status";
  return "refund status";
}

function escalationFor(
  record: CaseRecord,
  priority: PriorityAssessment,
  sentiment: string,
  hasTicket: boolean,
): IssueClassification["escalation"] {
  const reasons = [...priority.reasons];
  if (hasTicket) reasons.push("A support ticket is already open for this order.");
  if (priority.level === "P1" || record.caseState === "refund_overdue") {
    return { level: "critical", label: "Critical escalation", reasons };
  }
  if (priority.level === "P2" || hasTicket) {
    return { level: "escalated", label: "Escalated", reasons };
  }
  if (sentiment === "concerned" || sentiment === "frustrated" || record.priorContacts > 0) {
    return { level: "watch", label: "Watch closely", reasons };
  }
  return { level: "none", label: "Not escalated", reasons };
}

function followUpFor(
  handler: Handler,
  ticketNeeded: boolean,
  hasTicket: boolean,
  ticketId: string | null,
  humanRequested = false,
): string {
  if (handler === "agent" && !humanRequested) {
    return "Care agent can explain the verified status. No human ticket is due yet.";
  }
  const team = assignmentFor(handler, humanRequested).team;
  if (hasTicket && ticketId) {
    return `${team} should review ticket ${ticketId}, call the customer, and update them.`;
  }
  if (ticketNeeded) {
    return `If the customer approves, raise one ticket and assign it to ${team} for a callback.`;
  }
  return "Keep helping with the signed-in case.";
}

function experienceSummary(customer: CustomerProfile | null, sentiment: string, priorContacts: number): string {
  const name = customer?.name ?? "Customer";
  const behavior = customer?.behavior ?? "unknown";
  const history =
    priorContacts > 0 ? `${priorContacts} earlier contact${priorContacts === 1 ? "" : "s"}` : "first contact on this case";
  return `${name} is ${behavior}; live tone is ${sentiment}; ${history}.`;
}

function buildHumanSummary(input: {
  record: CaseRecord;
  customer: CustomerProfile | null;
  classification: IssueClassification;
  ticketId: string | null;
}): string {
  const { record, customer, classification, ticketId } = input;
  const facts = [
    `${customer?.name ?? "Customer"} (${customer?.customerId ?? record.customerId}) · order ${record.orderId} · ${record.product} ${formatInr(record.amountInr)}.`,
    `Problem: ${classification.problemLabel}. Intent: ${classification.intent}.`,
    `Customer experience: ${classification.customerExperience.summary}`,
    `Escalation: ${classification.escalation.label}. Priority: ${classification.priority.level} ${classification.priority.label}.`,
    record.refund.reference
      ? `Refund ${record.refund.reference}, ${record.refund.workingDaysSinceInitiation ?? "unknown"} working days, received: ${String(record.refund.received)}.`
      : record.returnRequest.pickupWorkingDaysElapsed !== null
        ? `Pickup ${record.returnRequest.pickupStatus}, ${record.returnRequest.pickupWorkingDaysElapsed} working days elapsed.`
        : record.returnRequest.inspectionStatus === "failed"
          ? `Inspection failed${record.returnRequest.inspectionReason ? ` because of ${record.returnRequest.inspectionReason}` : ""}.`
          : record.situation,
    ticketId
      ? `Ticket ${ticketId} is assigned to ${classification.assignedTeam}. ${classification.followUpAction}`
      : `Handler: ${classification.handlerLabel}. ${classification.followUpAction}`,
  ];
  return facts.join(" ");
}

function fallbackPriority(record: CaseRecord): PriorityAssessment {
  return {
    level: "P3",
    score: 20,
    label: "Standard priority",
    reasons: [record.situation],
    recommendedNextStep: "Explain the verified case timeline clearly.",
    decisionHint: "Explain and close without ticket",
  };
}
