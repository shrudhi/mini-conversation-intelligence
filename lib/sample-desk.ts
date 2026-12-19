import { classifyIssue } from "./classification";
import { getCaseByOrderId } from "./cases";
import { decideCase } from "./rules";
import { idempotencyKey, type EscalationType } from "./constants";
import { getCustomerByOrderId } from "./customer-profiles";
import { addBusinessHours } from "./sla";
import { managerForTeam } from "./teams";
import type { CallbackAttempt, MockTicket, TicketAction } from "./types";

export const SAMPLE_DESK_VERSION = "ops-v3";

const SESSION_BY_ORDER: Record<string, string> = {
  "VW-1001": "demo-scn-good",
  "VW-1002": "demo-scn-bad",
  "VW-1003": "demo-scn-cod",
  "VW-1004": "demo-scn-pickup",
  "VW-1005": "demo-scn-qc",
  "VW-1006": "demo-scn-unknown",
  "VW-1007": "demo-scn-final",
  "VW-1008": "demo-scn-bound-3",
  "VW-1009": "demo-scn-bound-7",
  "VW-1010": "demo-scn-bound-10",
};

export function buildSampleDeskTickets(now = new Date()): MockTicket[] {
  const iso = (hoursAgoBusiness: number) => addBusinessHours(now.toISOString(), -hoursAgoBusiness);
  const wall = (hoursAgo: number) => new Date(now.getTime() - hoursAgo * 36e5).toISOString();

  return [
    ticket({
      id: "CARE-TICKET-001",
      orderId: "VW-1002",
      type: "payment_support",
      createdAt: iso(30),
      followUp: "waiting_pickup",
      assignee: senior("pay-rahul", "Rahul Verma", "Senior payments specialist"),
      reason: "P1 → senior specialist; lowest pending load; Rahul Verma handles Overdue refund; 0 pending at assignment; on the Payments. Manager: Aditi Rao, Payments manager.",
      history: [
        raised("CARE-TICKET-001", "VW-1002", iso(30)),
        assigned("Aditi Rao", iso(30), "P1 → senior specialist; lowest pending load."),
        {
          at: iso(4),
          actor: "Aditi Rao",
          action: "Escalated to manager",
          note: "Payments resolve SLA missed. Escalated to manager Aditi Rao.",
        },
      ],
      escalated: true,
    }),
    ticket({
      id: "CARE-TICKET-002",
      orderId: "VW-1004",
      type: "logistics",
      createdAt: iso(6),
      followUp: "in_progress",
      pickedUpAt: iso(4),
      assignee: specialist("cs-nisha", "Nisha Reddy", "Logistics specialist"),
      reason: "P2 → specialist; lowest pending load; Nisha Reddy handles Delayed return pickup; 0 pending at assignment; on the Logistics. Manager: Vikram Shah, Logistics manager.",
      history: [
        raised("CARE-TICKET-002", "VW-1004", iso(6)),
        assigned("Vikram Shah", iso(6), "P2 → specialist; lowest pending load."),
        { at: iso(4), actor: "Nisha Reddy", action: "Picked up", note: "Nisha Reddy picked up the ticket." },
      ],
    }),
    ticket({
      id: "CARE-TICKET-003",
      orderId: "VW-1005",
      type: "human_review",
      createdAt: iso(5),
      followUp: "in_progress",
      pickedUpAt: iso(3),
      assignee: specialist("care-imran", "Imran Qureshi", "Exceptions specialist"),
      reason: "P2 → specialist; lowest pending load; Imran Qureshi handles Quality check failed; 0 pending at assignment; on the Exceptions. Manager: Meenal Joshi, Exceptions manager.",
      history: [
        raised("CARE-TICKET-003", "VW-1005", iso(5)),
        assigned("Meenal Joshi", iso(5), "P2 → specialist; lowest pending load."),
        { at: iso(3), actor: "Imran Qureshi", action: "Picked up", note: "Imran Qureshi picked up the ticket." },
      ],
    }),
    ticket({
      id: "CARE-TICKET-004",
      orderId: "VW-1006",
      type: "human_review",
      createdAt: iso(28),
      followUp: "waiting_pickup",
      assignee: senior("care-kavya", "Kavya Menon", "Senior exceptions specialist"),
      reason: "P2 → specialist; lowest pending load; Kavya Menon handles Return status unavailable; 0 pending at assignment; on the Exceptions. Manager: Meenal Joshi, Exceptions manager.",
      history: [
        raised("CARE-TICKET-004", "VW-1006", iso(28)),
        assigned("Meenal Joshi", iso(28), "P2 → specialist; lowest pending load."),
      ],
    }),
    ticket({
      id: "CARE-TICKET-005",
      orderId: "VW-1007",
      type: "human_review",
      createdAt: iso(10),
      followUp: "unreachable",
      pickedUpAt: iso(8),
      firstCallbackAt: iso(8),
      assignee: specialist("care-imran", "Imran Qureshi", "Exceptions specialist"),
      reason: "P2 → specialist; lowest pending load; Imran Qureshi handles Wrong item / final-sale exception; 1 pending at assignment; on the Exceptions. Manager: Meenal Joshi, Exceptions manager.",
      attempts: [
        { at: iso(7), actor: "Imran Qureshi", outcome: "no_answer" },
        { at: iso(5), actor: "Imran Qureshi", outcome: "no_answer" },
        { at: iso(3), actor: "Imran Qureshi", outcome: "no_answer" },
      ],
      history: [
        raised("CARE-TICKET-005", "VW-1007", iso(10)),
        assigned("Meenal Joshi", iso(10), "P2 → specialist; lowest pending load."),
        { at: iso(8), actor: "Imran Qureshi", action: "Picked up", note: "Imran Qureshi picked up the ticket." },
        { at: iso(7), actor: "Imran Qureshi", action: "Callback attempt", note: "No answer." },
        { at: iso(5), actor: "Imran Qureshi", action: "Callback attempt", note: "No answer." },
        { at: iso(3), actor: "Imran Qureshi", action: "Callback attempt", note: "No answer." },
        {
          at: iso(3),
          actor: "Imran Qureshi",
          action: "Unreachable – SMS sent",
          note: "Three unanswered callback attempts. SMS sent. Ticket stays open.",
        },
      ],
    }),
    ticket({
      id: "CARE-TICKET-006",
      orderId: "VW-1003",
      type: "human_review",
      createdAt: iso(3.3),
      followUp: "waiting_pickup",
      humanRequested: true,
      team: "Exceptions",
      assignee: specialist("care-imran", "Imran Qureshi", "Exceptions specialist"),
      reason: "P2 → specialist; lowest pending load; Imran Qureshi handles Customer asked for a human; 2 pending at assignment; on the Exceptions. Manager: Meenal Joshi, Exceptions manager.",
      handoffReason: "Customer explicitly asked to speak with a person.",
      history: [
        raised("CARE-TICKET-006", "VW-1003", iso(3.3), "Customer asked for a human."),
        assigned("Meenal Joshi", iso(3.3), "P2 → specialist; lowest pending load."),
      ],
    }),
    ticket({
      id: "CARE-TICKET-007",
      orderId: "VW-1008",
      type: "logistics",
      createdAt: wall(80),
      followUp: "reopened",
      reopenedAt: iso(2),
      reopenCount: 1,
      priority: "P2 Medium priority",
      assignee: specialist("cs-nisha", "Nisha Reddy", "Logistics specialist"),
      reason: "P2 → specialist; lowest pending load; Nisha Reddy handles Delayed return pickup; 1 pending at assignment; on the Logistics. Manager: Vikram Shah, Logistics manager.",
      history: [
        raised("CARE-TICKET-007", "VW-1008", wall(80)),
        assigned("Vikram Shah", wall(80), "P3 → specialist; lowest pending load."),
        { at: wall(50), actor: "Nisha Reddy", action: "Picked up", note: "Nisha Reddy picked up the ticket." },
        {
          at: wall(46),
          actor: "Nisha Reddy",
          action: "Resolved",
          note: "Resolution: pickup rebooked.",
        },
        {
          at: iso(2),
          actor: "Care agent",
          action: "Reopened",
          note: "Same customer contacted again about VW-1008 within 7 days. Priority raised from P3 to P2.",
        },
      ],
    }),
    ticket({
      id: "CARE-TICKET-008",
      orderId: "VW-1001",
      type: "payment_support",
      createdAt: iso(8),
      followUp: "resolved",
      status: "resolved",
      pickedUpAt: iso(6),
      firstCallbackAt: iso(6),
      resolvedAt: wall(1),
      resolution: "no_action_needed",
      assignee: senior("pay-rahul", "Rahul Verma", "Senior payments specialist"),
      reason: "P3 → specialist; lowest pending load; originally Sneha Kapoor; reassigned because Sneha Kapoor is off duty. Manager: Aditi Rao, Payments manager.",
      history: [
        raised("CARE-TICKET-008", "VW-1001", iso(8)),
        assigned("Aditi Rao", iso(8), "P3 → specialist; lowest pending load; Sneha Kapoor."),
        {
          at: iso(7),
          actor: "Aditi Rao",
          action: "Reassigned",
          note: "Sneha Kapoor is off duty. Reassigned to Rahul Verma. P3 → senior specialist; lowest pending load.",
        },
        { at: iso(6), actor: "Rahul Verma", action: "Picked up", note: "Rahul Verma picked up the ticket." },
        { at: wall(1), actor: "Rahul Verma", action: "Resolved", note: "Resolution: no action needed." },
      ],
    }),
    ticket({
      id: "CARE-TICKET-009",
      orderId: "VW-1009",
      type: "payment_support",
      createdAt: iso(7),
      followUp: "resolved",
      status: "resolved",
      pickedUpAt: iso(5),
      firstCallbackAt: iso(5),
      resolvedAt: wall(2),
      resolution: "refund_processed",
      assignee: senior("pay-rahul", "Rahul Verma", "Senior payments specialist"),
      reason: "P3 → senior specialist; lowest pending load. Manager: Aditi Rao, Payments manager.",
      history: [
        raised("CARE-TICKET-009", "VW-1009", iso(7)),
        assigned("Aditi Rao", iso(7), "P3 → senior specialist; lowest pending load."),
        { at: iso(5), actor: "Rahul Verma", action: "Picked up", note: "Rahul Verma picked up the ticket." },
        { at: wall(2), actor: "Rahul Verma", action: "Resolved", note: "Resolution: refund processed." },
      ],
    }),
    ticket({
      id: "CARE-TICKET-010",
      orderId: "VW-1010",
      type: "payment_support",
      createdAt: iso(9),
      followUp: "resolved",
      status: "resolved",
      pickedUpAt: iso(6),
      firstCallbackAt: iso(6),
      resolvedAt: wall(3),
      resolution: "refund_processed",
      assignee: senior("pay-rahul", "Rahul Verma", "Senior payments specialist"),
      reason: "P3 → senior specialist; lowest pending load. Manager: Aditi Rao, Payments manager.",
      history: [
        raised("CARE-TICKET-010", "VW-1010", iso(9)),
        assigned("Aditi Rao", iso(9), "P3 → senior specialist; lowest pending load."),
        { at: iso(6), actor: "Rahul Verma", action: "Picked up", note: "Rahul Verma picked up the ticket." },
        { at: wall(3), actor: "Rahul Verma", action: "Resolved", note: "Resolution: refund processed." },
      ],
    }),
    ticket({
      id: "CARE-TICKET-011",
      orderId: "VW-1004",
      type: "logistics",
      createdAt: wall(240),
      followUp: "resolved",
      status: "resolved",
      pickedUpAt: wall(230),
      resolvedAt: wall(220),
      resolution: "pickup_rebooked",
      assignee: senior("cs-arjun", "Arjun Patel", "Senior logistics specialist"),
      reason: "P2 → senior specialist; lowest pending load. Manager: Vikram Shah, Logistics manager.",
      history: [
        raised("CARE-TICKET-011", "VW-1004", wall(240)),
        assigned("Vikram Shah", wall(240), "P2 → senior specialist; lowest pending load."),
        { at: wall(220), actor: "Arjun Patel", action: "Resolved", note: "Resolution: pickup rebooked." },
      ],
    }),
    ticket({
      id: "CARE-TICKET-012",
      orderId: "VW-1005",
      type: "human_review",
      createdAt: wall(260),
      followUp: "resolved",
      status: "resolved",
      resolvedAt: wall(240),
      resolution: "replacement_sent",
      assignee: senior("care-kavya", "Kavya Menon", "Senior exceptions specialist"),
      reason: "P2 → senior specialist; lowest pending load. Manager: Meenal Joshi, Exceptions manager.",
      history: [
        raised("CARE-TICKET-012", "VW-1005", wall(260)),
        assigned("Meenal Joshi", wall(260), "P2 → senior specialist; lowest pending load."),
        { at: wall(240), actor: "Kavya Menon", action: "Resolved", note: "Resolution: replacement sent." },
      ],
    }),
    ticket({
      id: "CARE-TICKET-013",
      orderId: "VW-1002",
      type: "payment_support",
      createdAt: wall(400),
      followUp: "resolved",
      status: "resolved",
      resolvedAt: wall(380),
      resolution: "refund_processed",
      assignee: senior("pay-rahul", "Rahul Verma", "Senior payments specialist"),
      reason: "P1 → senior specialist; lowest pending load. Manager: Aditi Rao, Payments manager.",
      history: [
        raised("CARE-TICKET-013", "VW-1002", wall(400)),
        assigned("Aditi Rao", wall(400), "P1 → senior specialist; lowest pending load."),
        { at: wall(380), actor: "Rahul Verma", action: "Resolved", note: "Resolution: refund processed." },
      ],
    }),
    ticket({
      id: "CARE-TICKET-014",
      orderId: "VW-1004",
      type: "logistics",
      createdAt: iso(4),
      followUp: "customer_updated",
      pickedUpAt: iso(3),
      firstCallbackAt: iso(2),
      callbackAt: addBusinessHours(now.toISOString(), 3),
      assignee: senior("cs-arjun", "Arjun Patel", "Senior logistics specialist"),
      reason: "P2 → senior specialist; lowest pending load; Arjun Patel handles Delayed return pickup. Manager: Vikram Shah, Logistics manager.",
      history: [
        raised("CARE-TICKET-014", "VW-1004", iso(4)),
        assigned("Vikram Shah", iso(4), "P2 → senior specialist; lowest pending load."),
        { at: iso(3), actor: "Arjun Patel", action: "Picked up", note: "Arjun Patel picked up the ticket." },
        { at: iso(2), actor: "Arjun Patel", action: "Callback attempt", note: "Answered." },
        { at: iso(1), actor: "Arjun Patel", action: "Customer updated", note: "Customer was updated and the ticket stays open." },
      ],
    }),
  ];
}

type SeedInput = {
  id: string;
  orderId: string;
  type: EscalationType;
  createdAt: string;
  followUp: NonNullable<MockTicket["follow_up_status"]>;
  assignee: { id: string; name: string; role: string; seniority: "senior" | "specialist" };
  reason: string;
  history: TicketAction[];
  status?: MockTicket["status"];
  team?: string;
  humanRequested?: boolean;
  handoffReason?: string;
  pickedUpAt?: string;
  firstCallbackAt?: string;
  resolvedAt?: string;
  reopenedAt?: string;
  reopenCount?: number;
  callbackAt?: string;
  resolution?: string;
  attempts?: CallbackAttempt[];
  escalated?: boolean;
  priority?: string;
};

function ticket(input: SeedInput): MockTicket {
  const record = getCaseByOrderId(input.orderId)!;
  const customer = getCustomerByOrderId(input.orderId);
  const classification = classifyIssue({
    record,
    customer,
    ticketId: input.id,
    ticketType: input.type,
    humanRequested: input.humanRequested,
  });
  const team = input.team || classification.assignedTeam;
  const manager = managerForTeam(team);
  return {
    ticket_id: input.id,
    order_id: record.orderId,
    case_alias: record.alias,
    type: input.type,
    destination: team,
    status: input.status ?? "open",
    idempotency_key: `${idempotencyKey(record.orderId, input.type)}:${input.id}`,
    created_at: input.createdAt,
    customer_id: customer?.customerId ?? record.customerId,
    assigned_team: team,
    assigned_queue: classification.assignedQueue,
    handler: classification.handler,
    priority: input.priority ?? `${classification.priority.level} ${classification.priority.label}`,
    problem_class: input.humanRequested ? "human_request" : classification.problemClass,
    problem_label: input.humanRequested ? "Customer asked for a human" : classification.problemLabel,
    intent: classification.intent,
    escalation: classification.escalation.label,
    summary: classification.humanSummary,
    follow_up_action: classification.followUpAction,
    follow_up_status: input.followUp,
    follow_up_at: input.history.at(-1)?.at ?? input.createdAt,
    follow_up_note: input.history.at(-1)?.note ?? null,
    manager_name: manager.name,
    manager_role: manager.role,
    assignee_id: input.assignee.id,
    assignee_name: input.assignee.name,
    assignee_role: input.assignee.role,
    assignee_seniority: input.assignee.seniority,
    assignment_reason: input.reason,
    action_log: input.history,
    human_requested: Boolean(input.humanRequested),
    handoff_reason: input.handoffReason || classification.escalation.reasons[0] || classification.problemLabel,
    handoff_note: classification.humanSummary,
    policy_rule: decideCase(record).reason,
    customer_sentiment: classification.customerExperience.sentiment,
    session_id: SESSION_BY_ORDER[record.orderId] ?? null,
    picked_up_at: input.pickedUpAt ?? null,
    first_callback_at: input.firstCallbackAt ?? null,
    resolved_at: input.resolvedAt ?? null,
    reopened_at: input.reopenedAt ?? null,
    reopen_count: input.reopenCount ?? 0,
    callback_at: input.callbackAt ?? null,
    callback_attempts: input.attempts ?? [],
    resolution_reason: input.resolution ?? null,
    escalated_to_manager: Boolean(input.escalated),
    sample: true,
    sample_version: SAMPLE_DESK_VERSION,
  };
}

function senior(id: string, name: string, role: string) {
  return { id, name, role, seniority: "senior" as const };
}

function specialist(id: string, name: string, role: string) {
  return { id, name, role, seniority: "specialist" as const };
}

function raised(ticketId: string, orderId: string, at: string, extra?: string): TicketAction {
  return {
    at,
    actor: "Care agent",
    action: "Ticket raised",
    note: extra || `${ticketId} opened for order ${orderId}.`,
  };
}

function assigned(actor: string, at: string, note: string): TicketAction {
  return { at, actor, action: "Assigned", note };
}
