import { assignTicketOwner, assignmentForTicket } from "./assignment";
import { escalationDestination, idempotencyKey, type EscalationType } from "./constants";
import { getCaseByOrderId } from "./cases";
import { classifyIssue, type FollowUpStatus } from "./classification";
import { getCustomerByOrderId } from "./customer-profiles";
import { actionLabel, ensureActionLog } from "./desk";
import { bumpPriority, normalizeFollowUpStatus } from "./desk-status";
import { isIsolatedTestStore, readJson, withStoreLock, writeJson } from "./persist";
import { decideCase } from "./rules";
import { syncProfileIncident, syncProfileIncidents } from "./profile-incidents";
import { buildSampleDeskTickets, SAMPLE_DESK_VERSION } from "./sample-desk";
import { evaluateTicketSla, isResolved } from "./sla";
import { SLA_CONFIG } from "./sla-config";
import { canonicalTeamName, managerForTeam, memberByName, memberOnDuty } from "./teams";
import type { CallbackAttempt, MockTicket, TicketAction } from "./types";

const FILE = "tickets.json";

export const RESOLUTION_REASONS = [
  "refund_processed",
  "pickup_rebooked",
  "replacement_sent",
  "no_action_needed",
  "other",
] as const;

export type ResolutionReason = (typeof RESOLUTION_REASONS)[number];

export class TicketError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TicketError";
  }
}

export function hydrateTicket(ticket: MockTicket, peers: MockTicket[] = []): MockTicket {
  const record = getCaseByOrderId(ticket.order_id);
  if (!record) return canonicalizeTicket(ticket);
  const customer = getCustomerByOrderId(ticket.order_id);
  const classification = classifyIssue({
    record,
    customer,
    ticketId: ticket.ticket_id,
    ticketType: ticket.type,
    humanRequested: ticket.human_requested,
  });
  const team = ticket.human_requested
    ? "Exceptions"
    : canonicalTeamName(ticket.assigned_team || classification.assignedTeam);
  const manager = managerForTeam(team);
  const followUp = isResolved(ticket) ? "resolved" : normalizeFollowUpStatus(ticket.follow_up_status);
  const classified: MockTicket = {
    ...ticket,
    destination: team || ticket.destination || escalationDestination(ticket.type),
    customer_id: ticket.customer_id ?? customer?.customerId ?? record.customerId,
    assigned_team: team,
    assigned_queue: ticket.human_requested ? "exceptions" : classification.assignedQueue,
    handler: ticket.human_requested ? "human_support" : classification.handler,
    priority: ticket.reopen_count ? ticket.priority || `${classification.priority.level} ${classification.priority.label}` : ticket.priority || `${classification.priority.level} ${classification.priority.label}`,
    problem_class: ticket.problem_class || classification.problemClass,
    problem_label: ticket.problem_label || classification.problemLabel,
    intent: ticket.intent || classification.intent,
    escalation: ticket.escalation || classification.escalation.label,
    summary: ticket.summary || classification.humanSummary,
    follow_up_action: ticket.follow_up_action || classification.followUpAction,
    follow_up_status: followUp,
    follow_up_at: ticket.follow_up_at ?? null,
    follow_up_note: ticket.follow_up_note ?? null,
    manager_name: manager.name,
    manager_role: manager.role,
    handoff_reason: ticket.handoff_reason || classification.escalation.reasons[0] || classification.problemLabel,
    handoff_note: ticket.handoff_note || classification.humanSummary,
    policy_rule: ticket.policy_rule || decideCase(record).reason,
    customer_sentiment: ticket.customer_sentiment || classification.customerExperience.sentiment,
    status: followUp === "resolved" ? "resolved" : ticket.status === "resolved" ? "resolved" : ticket.status || "open",
  };
  const assignment = assignmentForTicket(classified, peers);
  const hydrated: MockTicket = {
    ...classified,
    ...assignment,
  };
  return { ...hydrated, action_log: refreshActionLog(hydrated) };
}

function canonicalizeTicket(ticket: MockTicket): MockTicket {
  const team = canonicalTeamName(ticket.assigned_team || ticket.destination);
  return {
    ...ticket,
    destination: team,
    assigned_team: team,
    follow_up_status: isResolved(ticket) ? "resolved" : normalizeFollowUpStatus(ticket.follow_up_status),
  };
}

function refreshActionLog(ticket: MockTicket): MockTicket["action_log"] {
  const log = ensureActionLog(ticket);
  return log.map((entry) => {
    if (entry.action !== "Assigned" || !ticket.assignment_reason) return entry;
    if (ticket.assignee_name && entry.note.includes(ticket.assignee_name) && entry.note.includes(ticket.assigned_team || "")) {
      return entry;
    }
    if (ticket.sample) return entry;
    return { ...entry, note: ticket.assignment_reason };
  });
}

function hydrateAll(tickets: MockTicket[]): MockTicket[] {
  const hydrated: MockTicket[] = [];
  for (const ticket of tickets) {
    hydrated.push(hydrateTicket(ticket, hydrated));
  }
  return applyDeskAutomation(hydrated);
}

function applyDeskAutomation(tickets: MockTicket[], now = Date.now()): MockTicket[] {
  const next: MockTicket[] = tickets.map((ticket) => ({ ...ticket, action_log: [...(ticket.action_log ?? [])] }));
  for (let index = 0; index < next.length; index += 1) {
    let ticket: MockTicket = next[index]!;
    if (isResolved(ticket)) continue;
    if (ticket.assignee_name && !memberOnDuty(ticket.assigned_team, ticket.assignee_name)) {
      ticket = reassignOffDuty(ticket, next, now);
    }
    const sla = evaluateTicketSla(ticket, now);
    if (sla.status === "overdue" && !ticket.escalated_to_manager) {
      const manager = managerForTeam(ticket.assigned_team);
      const at = new Date(now).toISOString();
      ticket = {
        ...ticket,
        escalated_to_manager: true,
        action_log: [
          ...(ticket.action_log ?? []),
          {
            at,
            actor: manager.name,
            action: "Escalated to manager",
            note: `${ticket.assigned_team} ${sla.kind === "callback" ? "callback" : "resolve"} SLA missed. Escalated to manager ${manager.name}.`,
          },
        ],
      };
    }
    next[index] = ticket;
  }
  return next;
}

function reassignOffDuty(ticket: MockTicket, peers: MockTicket[], now: number): MockTicket {
  const previous = ticket.assignee_name;
  const assignment = assignTicketOwner({
    team: ticket.assigned_team || ticket.destination,
    problemClass: ticket.problem_class,
    problemLabel: ticket.problem_label,
    priority: ticket.priority,
    escalation: ticket.escalation,
    peers,
    ticketId: ticket.ticket_id,
    excludeName: previous,
    reassignmentNote: `${previous} is off duty, so the ticket was reassigned`,
  });
  const at = new Date(now).toISOString();
  const manager = managerForTeam(ticket.assigned_team);
  return {
    ...ticket,
    ...assignment,
    action_log: [
      ...(ticket.action_log ?? ensureActionLog(ticket)),
      {
        at,
        actor: manager.name,
        action: "Reassigned",
        note: `${previous} is off duty. Reassigned to ${assignment.assignee_name}. ${assignment.assignment_reason}`,
      },
    ],
  };
}

function needsWrite(original: MockTicket[], next: MockTicket[]): boolean {
  return JSON.stringify(original) !== JSON.stringify(next);
}

async function loadTicketsUnlocked(): Promise<MockTicket[]> {
  let tickets = await readJson<MockTicket[]>(FILE, []);
  if (!isIsolatedTestStore() && shouldSeed(tickets)) {
    tickets = buildSampleDeskTickets();
    await writeJson(FILE, tickets);
  }
  const hydrated = hydrateAll(tickets);
  if (needsWrite(tickets, hydrated)) {
    await writeJson(FILE, hydrated);
  }
  return hydrated;
}

function shouldSeed(tickets: MockTicket[]): boolean {
  return !tickets.some((ticket) => ticket.sample_version === SAMPLE_DESK_VERSION);
}

export function listTickets(): Promise<MockTicket[]> {
  return withStoreLock(loadTicketsUnlocked).then(async (hydrated) => {
    await syncProfileIncidents(hydrated);
    return hydrated;
  });
}

export async function findOpenTicketForOrder(orderId: string): Promise<MockTicket | null> {
  const tickets = await listTickets();
  const open = tickets
    .filter((ticket) => ticket.order_id === orderId.trim().toUpperCase() && !isResolved(ticket))
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  return open[0] ?? null;
}

export function createApprovedTicket(input: {
  orderId: string;
  type: EscalationType;
  approved: boolean;
  humanRequested?: boolean;
  sessionId?: string | null;
}): Promise<{ ticket: MockTicket; created: boolean; reopened: boolean }> {
  if (!input.approved) {
    return Promise.reject(new TicketError("Not created. Support escalation requires explicit approval."));
  }
  const record = getCaseByOrderId(input.orderId);
  if (!record) {
    return Promise.reject(new TicketError("Not created. The order was not found."));
  }
  const decision = decideCase(record);
  if (!input.humanRequested && (!decision.eligible || decision.escalationType !== input.type)) {
    return Promise.reject(new TicketError(`Not created. ${decision.reason}`));
  }
  const type = input.humanRequested ? input.type || decision.escalationType || "human_review" : input.type;
  const key = idempotencyKey(record.orderId, type);
  return withStoreLock(async () => {
    const tickets = hydrateAll(await loadTicketsUnlocked());
    const open = tickets.find((ticket) => ticket.order_id === record.orderId && !isResolved(ticket));
    if (open) {
      if (input.humanRequested && !open.human_requested) {
        const moved = routeHumanRequest(open, tickets);
        await writeJson(FILE, tickets.map((ticket) => (ticket.ticket_id === moved.ticket_id ? moved : ticket)));
        return { ticket: moved, created: false, reopened: false };
      }
      return { ticket: open, created: false, reopened: false };
    }
    const resolved = [...tickets]
      .filter((ticket) => ticket.order_id === record.orderId && isResolved(ticket) && ticket.resolved_at)
      .sort((a, b) => (b.resolved_at || "").localeCompare(a.resolved_at || ""))[0];
    if (resolved && withinReopenWindow(resolved.resolved_at!)) {
      const reopened = reopenTicket(resolved, tickets, Boolean(input.humanRequested), input.sessionId);
      await writeJson(
        FILE,
        tickets.map((ticket) => (ticket.ticket_id === reopened.ticket_id ? reopened : ticket)),
      );
      return { ticket: reopened, created: false, reopened: true };
    }
    const ticketId = nextTicketId(tickets);
    const customer = getCustomerByOrderId(record.orderId);
    const classification = classifyIssue({
      record,
      customer,
      ticketId,
      ticketType: type,
      humanRequested: input.humanRequested,
    });
    const createdAt = new Date().toISOString();
    const team = canonicalTeamName(classification.assignedTeam);
    const manager = managerForTeam(team);
    const draft: MockTicket = {
      ticket_id: ticketId,
      order_id: record.orderId,
      case_alias: record.alias,
      type,
      destination: team,
      status: "open",
      idempotency_key: key,
      created_at: createdAt,
      customer_id: customer?.customerId ?? record.customerId,
      assigned_team: team,
      assigned_queue: classification.assignedQueue,
      handler: classification.handler,
      priority: `${classification.priority.level} ${classification.priority.label}`,
      problem_class: input.humanRequested ? "human_request" : classification.problemClass,
      problem_label: input.humanRequested ? "Customer asked for a human" : classification.problemLabel,
      intent: classification.intent,
      escalation: classification.escalation.label,
      summary: classification.humanSummary,
      follow_up_action: classification.followUpAction,
      follow_up_status: "waiting_pickup",
      follow_up_at: null,
      follow_up_note: null,
      manager_name: manager.name,
      manager_role: manager.role,
      human_requested: Boolean(input.humanRequested),
      handoff_reason: input.humanRequested
        ? "Customer explicitly asked to speak with a person."
        : classification.escalation.reasons[0] || decision.reason,
      handoff_note: classification.humanSummary,
      policy_rule: decision.reason,
      customer_sentiment: classification.customerExperience.sentiment,
      session_id: input.sessionId ?? null,
      callback_attempts: [],
      reopen_count: 0,
    };
    const assignment = assignmentForTicket(draft, tickets);
    const ticket: MockTicket = {
      ...draft,
      ...assignment,
      action_log: [
        {
          at: createdAt,
          actor: "Care agent",
          action: "Ticket raised",
          note: `${ticketId} opened for order ${record.orderId}.`,
        },
        {
          at: createdAt,
          actor: manager.name,
          action: "Assigned",
          note: assignment.assignment_reason,
        },
      ],
    };
    await writeJson(FILE, [...tickets, ticket]);
    return { ticket, created: true, reopened: false };
  }).then(async (result) => {
    await syncProfileIncident(result.ticket);
    return result;
  });
}

function routeHumanRequest(ticket: MockTicket, peers: MockTicket[]): MockTicket {
  const manager = managerForTeam("Exceptions");
  const moved: MockTicket = {
    ...ticket,
    human_requested: true,
    assigned_team: "Exceptions",
    destination: "Exceptions",
    assigned_queue: "exceptions",
    handler: "human_support",
    manager_name: manager.name,
    manager_role: manager.role,
    problem_class: "human_request",
    handoff_reason: "Customer explicitly asked to speak with a person.",
  };
  const assignment = assignTicketOwner({
    team: "Exceptions",
    problemClass: "human_request",
    problemLabel: "Customer asked for a human",
    priority: moved.priority,
    escalation: moved.escalation,
    peers,
    ticketId: moved.ticket_id,
  });
  const at = new Date().toISOString();
  return {
    ...moved,
    ...assignment,
    action_log: [
      ...(ticket.action_log ?? ensureActionLog(ticket)),
      {
        at,
        actor: manager.name,
        action: "Reassigned",
        note: `Customer asked for a human. Moved to Exceptions. ${assignment.assignment_reason}`,
      },
    ],
  };
}

function reopenTicket(
  ticket: MockTicket,
  peers: MockTicket[],
  humanRequested: boolean,
  sessionId?: string | null,
): MockTicket {
  const at = new Date().toISOString();
  const nextPriority = bumpPriority(ticket.priority);
  const team = humanRequested ? "Exceptions" : canonicalTeamName(ticket.assigned_team || ticket.destination);
  const manager = managerForTeam(team);
  const draft: MockTicket = {
    ...ticket,
    status: "open",
    assigned_team: team,
    destination: team,
    manager_name: manager.name,
    manager_role: manager.role,
    priority: nextPriority,
    follow_up_status: "reopened",
    follow_up_at: at,
    follow_up_note: `Reopened after the customer contacted again about ${ticket.order_id}.`,
    resolved_at: null,
    resolution_reason: null,
    reopened_at: at,
    reopen_count: (ticket.reopen_count ?? 0) + 1,
    escalated_to_manager: false,
    human_requested: humanRequested || ticket.human_requested,
    session_id: sessionId ?? ticket.session_id ?? null,
    callback_attempts: [],
    picked_up_at: null,
    first_callback_at: null,
  };
  const assignment = assignmentForTicket({ ...draft, assignee_name: undefined, assignment_reason: undefined }, peers);
  return {
    ...draft,
    ...assignment,
    action_log: [
      ...(ticket.action_log ?? ensureActionLog(ticket)),
      {
        at,
        actor: "Care agent",
        action: "Reopened",
        note: `Same customer contacted again about ${ticket.order_id} within 7 days. Priority raised from ${ticket.priority} to ${nextPriority}.`,
      },
      {
        at,
        actor: manager.name,
        action: "Assigned",
        note: assignment.assignment_reason,
      },
    ],
  };
}

function withinReopenWindow(resolvedAt: string): boolean {
  const resolved = Date.parse(resolvedAt);
  if (!Number.isFinite(resolved)) return false;
  return Date.now() - resolved <= SLA_CONFIG.reopenWindowDays * 24 * 60 * 60_000;
}

function nextTicketId(tickets: MockTicket[]): string {
  const max = tickets.reduce((current, ticket) => {
    const match = ticket.ticket_id.match(/(\d+)$/);
    return Math.max(current, match ? Number(match[1]) : 0);
  }, 0);
  return `CARE-TICKET-${String(max + 1).padStart(3, "0")}`;
}

const FOLLOW_UP_NOTES: Partial<Record<FollowUpStatus, string>> = {
  queued: "Ticket is waiting for pickup.",
  waiting_pickup: "Ticket is waiting for pickup.",
  callback_scheduled: "A person from the assigned team will call the customer about this issue.",
  in_progress: "The assigned specialist picked up the ticket.",
  customer_updated: "The customer has been updated. The ticket stays open.",
  resolved: "The ticket is resolved.",
  unreachable: "Three unanswered callback attempts. SMS sent. Ticket stays open.",
  reopened: "The ticket was reopened.",
};

export function recordTicketFollowUp(input: {
  ticketId: string;
  status: FollowUpStatus;
  note?: string | null;
}): Promise<MockTicket> {
  const status = input.status === "queued" ? "waiting_pickup" : input.status === "in_progress" ? "in_progress" : input.status;
  if (status === "in_progress") return applyDeskAction({ ticketId: input.ticketId, action: "pickup", note: input.note });
  if (status === "callback_scheduled") {
    return applyDeskAction({ ticketId: input.ticketId, action: "schedule_callback", note: input.note });
  }
  if (status === "customer_updated") {
    return applyDeskAction({ ticketId: input.ticketId, action: "customer_updated", note: input.note });
  }
  if (status === "resolved") {
    return applyDeskAction({
      ticketId: input.ticketId,
      action: "resolve",
      note: input.note,
      resolutionReason: "other",
    });
  }
  return applyDeskAction({ ticketId: input.ticketId, action: "note", note: input.note || FOLLOW_UP_NOTES[status] });
}

export type DeskAction =
  | "pickup"
  | "callback_attempt"
  | "schedule_callback"
  | "customer_updated"
  | "resolve"
  | "reassign"
  | "note";

export function applyDeskAction(input: {
  ticketId: string;
  action: DeskAction;
  note?: string | null;
  outcome?: "answered" | "no_answer";
  callbackAt?: string | null;
  resolutionReason?: string | null;
  assigneeName?: string | null;
  reason?: string | null;
}): Promise<MockTicket> {
  return withStoreLock(async () => {
    const tickets = hydrateAll(await loadTicketsUnlocked());
    const index = tickets.findIndex((ticket) => ticket.ticket_id === input.ticketId);
    if (index < 0) throw new TicketError("That ticket was not found.");
    const current = tickets[index]!;
    if (isResolved(current) && input.action !== "note") {
      throw new TicketError("That ticket is already resolved.");
    }
    const updated = mutateTicket(current, tickets, input);
    const next = [...tickets];
    next[index] = updated;
    await writeJson(FILE, next);
    return updated;
  }).then(async (updated) => {
    await syncProfileIncident(updated);
    return updated;
  });
}

function mutateTicket(
  current: MockTicket,
  peers: MockTicket[],
  input: {
    action: DeskAction;
    note?: string | null;
    outcome?: "answered" | "no_answer";
    callbackAt?: string | null;
    resolutionReason?: string | null;
    assigneeName?: string | null;
    reason?: string | null;
  },
): MockTicket {
  const at = new Date().toISOString();
  const manager = managerForTeam(current.assigned_team);
  const actor = current.assignee_name || manager.name;
  const log = [...(current.action_log ?? ensureActionLog(current))];

  if (input.action === "pickup") {
    return withLog(current, log, at, actor, "Picked up", input.note?.trim() || `${actor} picked up the ticket.`, {
      follow_up_status: "in_progress",
      picked_up_at: current.picked_up_at || at,
      first_callback_at: current.first_callback_at || at,
    });
  }

  if (input.action === "schedule_callback") {
    const callbackAt = input.callbackAt || current.callback_at || at;
    return withLog(
      current,
      log,
      at,
      actor,
      "Callback scheduled",
      input.note?.trim() || FOLLOW_UP_NOTES.callback_scheduled!,
      {
        follow_up_status: "callback_scheduled",
        callback_at: callbackAt,
        first_callback_at: current.first_callback_at || at,
      },
    );
  }

  if (input.action === "callback_attempt") {
    const outcome = input.outcome === "answered" ? "answered" : "no_answer";
    const attempts: CallbackAttempt[] = [...(current.callback_attempts ?? []), { at, actor, outcome }];
    const unanswered = unansweredStreak(attempts);
    log.push({
      at,
      actor,
      action: "Callback attempt",
      note: outcome === "answered" ? "Answered." : "No answer.",
    });
    if (outcome === "no_answer" && unanswered >= SLA_CONFIG.unansweredAttemptsBeforeSms) {
      log.push({
        at,
        actor,
        action: "Unreachable – SMS sent",
        note: "Three unanswered callback attempts. SMS sent. Ticket stays open.",
      });
      return {
        ...current,
        callback_attempts: attempts,
        follow_up_status: "unreachable",
        follow_up_at: at,
        follow_up_note: FOLLOW_UP_NOTES.unreachable,
        first_callback_at: current.first_callback_at || at,
        action_log: log,
      };
    }
    return {
      ...current,
      callback_attempts: attempts,
      follow_up_status: current.follow_up_status === "waiting_pickup" ? "in_progress" : current.follow_up_status,
      follow_up_at: at,
      follow_up_note: outcome === "answered" ? "Customer answered the callback." : "Callback was not answered.",
      picked_up_at: current.picked_up_at || at,
      first_callback_at: current.first_callback_at || at,
      action_log: log,
    };
  }

  if (input.action === "customer_updated") {
    return withLog(
      current,
      log,
      at,
      actor,
      "Customer updated",
      input.note?.trim() || FOLLOW_UP_NOTES.customer_updated!,
      { follow_up_status: "customer_updated" },
    );
  }

  if (input.action === "resolve") {
    const reason = RESOLUTION_REASONS.includes(input.resolutionReason as ResolutionReason)
      ? (input.resolutionReason as ResolutionReason)
      : null;
    if (!reason) throw new TicketError("Pick a resolution reason before resolving the ticket.");
    return withLog(current, log, at, actor, "Resolved", `Resolution: ${reason.replaceAll("_", " ")}.`, {
      follow_up_status: "resolved",
      status: "resolved",
      resolved_at: at,
      resolution_reason: reason,
    });
  }

  if (input.action === "reassign") {
    const reason = input.reason?.trim();
    if (!reason) throw new TicketError("A reassignment reason is required.");
    const assignment = input.assigneeName
      ? forceAssignee(current, input.assigneeName, reason, peers)
      : assignTicketOwner({
          team: current.assigned_team || current.destination,
          problemClass: current.problem_class,
          problemLabel: current.problem_label,
          priority: current.priority,
          escalation: current.escalation,
          peers,
          ticketId: current.ticket_id,
          excludeName: current.assignee_name,
          reassignmentNote: reason,
        });
    log.push({
      at,
      actor: manager.name,
      action: "Reassigned",
      note: `Reassigned to ${assignment.assignee_name}. ${reason}`,
    });
    return {
      ...current,
      ...assignment,
      follow_up_at: at,
      action_log: log,
    };
  }

  const note = input.note?.trim();
  if (!note) throw new TicketError("Write an internal note before saving.");
  log.push({ at, actor, action: "Internal note", note });
  return { ...current, follow_up_at: at, action_log: log };
}

function forceAssignee(current: MockTicket, name: string, reason: string, peers: MockTicket[]) {
  const member = memberByName(current.assigned_team, name);
  if (!member) {
    return assignTicketOwner({
      team: current.assigned_team || current.destination,
      problemClass: current.problem_class,
      problemLabel: current.problem_label,
      priority: current.priority,
      escalation: current.escalation,
      peers,
      ticketId: current.ticket_id,
      reassignmentNote: reason,
    });
  }
  if (!member.onDuty) throw new TicketError(`${member.name} is off duty.`);
  return {
    assignee_id: member.id,
    assignee_name: member.name,
    assignee_role: member.role,
    assignee_seniority: member.seniority,
    assignment_reason: `${reason}. Assigned to ${member.name}.`,
  };
}

function withLog(
  current: MockTicket,
  log: TicketAction[],
  at: string,
  actor: string,
  action: string,
  note: string,
  patch: Partial<MockTicket>,
): MockTicket {
  return {
    ...current,
    ...patch,
    follow_up_at: at,
    follow_up_note: note,
    action_log: [...log, { at, actor, action, note }],
  };
}

function unansweredStreak(attempts: CallbackAttempt[]): number {
  let count = 0;
  for (let i = attempts.length - 1; i >= 0; i -= 1) {
    if (attempts[i]?.outcome !== "no_answer") break;
    count += 1;
  }
  return count;
}
