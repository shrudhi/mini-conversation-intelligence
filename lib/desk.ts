import { getCaseByOrderId } from "./cases";
import { getCustomer, getCustomerByOrderId } from "./customer-profiles";
import { actionLabel, isPendingFollowUp, pendingLabelFor } from "./desk-status";
import { businessHoursBetween, evaluateTicketSla, isResolved, type SlaStatus } from "./sla";
import { SLA_CONFIG } from "./sla-config";
import { formatHoursMinutes } from "./conversation-metrics";
import { listTeamRosters, managerForTeam } from "./teams";
import type { MockTicket, TicketAction } from "./types";

export { actionLabel, isPendingFollowUp, pendingLabelFor } from "./desk-status";
export { managerForTeam } from "./teams";

export type DeskManager = {
  team: string;
  name: string;
  role: string;
};

export type DeskMember = {
  id: string;
  name: string;
  role: string;
  seniority: "senior" | "specialist";
  onDuty: boolean;
  open: number;
  pending: number;
};

export type DeskTeam = {
  team: string;
  managerName: string;
  managerRole: string;
  open: number;
  pending: number;
  overdue: number;
  updated: number;
  members: DeskMember[];
};

export type DeskTicket = MockTicket & {
  customerName: string;
  product: string;
  pending: boolean;
  pendingLabel: string;
  lastAction: string;
  ageHours: number;
  waitLabel: string;
  slaStatus: SlaStatus;
  slaLabel: string;
  slaDueAt: string;
  slaKind: "callback" | "resolve";
};

export type DeskMetrics = {
  medianPickupMs: number | null;
  medianPickupLabel: string;
  slaResolveRate: number | null;
  reopenRate: number | null;
  overdue: number;
  resolvedToday: number;
};

export type DeskSnapshot = {
  sampleData: boolean;
  managers: Array<DeskManager & { open: number; pending: number; overdue: number; updated: number }>;
  teams: DeskTeam[];
  tickets: DeskTicket[];
  filters: {
    teams: string[];
    assignees: string[];
    statuses: string[];
    priorities: string[];
    slaStatuses: string[];
  };
  counts: {
    open: number;
    pending: number;
    overdue: number;
    queued: number;
    callbackScheduled: number;
    inProgress: number;
    customerUpdated: number;
    actionTaken: number;
    resolvedToday: number;
    medianPickupLabel: string;
    waitingPickup: number;
    callbacksDue: number;
  };
  metrics: DeskMetrics;
};

export function listDeskManagers(): DeskManager[] {
  return listTeamRosters().map((roster) => ({
    team: roster.team,
    name: roster.managerName,
    role: roster.managerRole,
  }));
}

export function ensureActionLog(ticket: MockTicket): TicketAction[] {
  if (ticket.action_log?.length) return ticket.action_log;
  const manager = managerForTeam(ticket.assigned_team || ticket.destination);
  const assignee = ticket.assignee_name || manager.name;
  const log: TicketAction[] = [
    {
      at: ticket.created_at,
      actor: "Care agent",
      action: "Ticket raised",
      note: `${ticket.ticket_id} opened for order ${ticket.order_id}.`,
    },
    {
      at: ticket.created_at,
      actor: manager.name,
      action: "Assigned",
      note:
        ticket.assignment_reason ||
        `Assigned to ${assignee} on ${manager.team}. Manager: ${manager.name}, ${manager.role}.`,
    },
  ];
  if (ticket.follow_up_status && ticket.follow_up_status !== "queued" && ticket.follow_up_status !== "waiting_pickup" && ticket.follow_up_at) {
    log.push({
      at: ticket.follow_up_at,
      actor: ticket.assignee_name || manager.name,
      action: actionLabel(ticket.follow_up_status),
      note: ticket.follow_up_note || pendingLabelFor(ticket.follow_up_status),
    });
  }
  return log;
}

export function buildDeskMetrics(tickets: MockTicket[], now = Date.now()): DeskMetrics {
  const pickupHours = tickets
    .map((ticket) => pickupBusinessHours(ticket))
    .filter((value): value is number => value !== null);
  const slaClosed = tickets.filter((ticket) => slaClockClosed(ticket, now));
  const slaMet = slaClosed.filter((ticket) => ticketMetSla(ticket, now));
  const reopened = tickets.filter((ticket) => (ticket.reopen_count ?? 0) > 0).length;
  const overdue = tickets.filter((ticket) => !isResolved(ticket) && evaluateTicketSla(ticket, now).status === "overdue").length;
  const medianPickupHours = median(pickupHours);
  const medianPickupMs = medianPickupHours === null ? null : Math.round(medianPickupHours * 36e5);
  return {
    medianPickupMs,
    medianPickupLabel: formatHoursMinutes(medianPickupHours),
    slaResolveRate: slaClosed.length ? slaMet.length / slaClosed.length : null,
    reopenRate: tickets.length ? reopened / tickets.length : null,
    overdue,
    resolvedToday: tickets.filter((ticket) => isResolved(ticket) && isSameIstDay(ticket.resolved_at, now)).length,
  };
}

export function pickupBusinessHours(ticket: MockTicket): number | null {
  if (!ticket.picked_up_at) return null;
  const start = ticket.reopened_at || ticket.created_at;
  const hours = businessHoursBetween(start, ticket.picked_up_at);
  return Number.isFinite(hours) ? hours : null;
}

export function ticketMetSla(ticket: MockTicket, now = Date.now()): boolean {
  if (isResolved(ticket) && ticket.resolved_at) {
    return evaluateTicketSla(ticket, Date.parse(ticket.resolved_at)).status === "met";
  }
  const pickupHours = pickupBusinessHours(ticket);
  if (ticket.human_requested && pickupHours !== null) {
    return pickupHours <= SLA_CONFIG.humanRequestCallbackHours;
  }
  return evaluateTicketSla(ticket, now).status === "met";
}

function slaClockClosed(ticket: MockTicket, now: number): boolean {
  if (isResolved(ticket)) return true;
  const status = evaluateTicketSla(ticket, now).status;
  return status === "overdue" || status === "missed" || status === "met";
}

export function buildDeskSnapshot(tickets: MockTicket[], now = Date.now()): DeskSnapshot {
  const deskTickets = tickets
    .map((ticket) => toDeskTicket(ticket, now))
    .sort(compareUrgency);

  const openTickets = deskTickets.filter((ticket) => ticket.pending);
  const metrics = buildDeskMetrics(tickets, now);
  const counts = {
    open: deskTickets.length,
    pending: openTickets.length,
    overdue: metrics.overdue,
    queued: openTickets.filter((ticket) => ticket.follow_up_status === "waiting_pickup" || ticket.follow_up_status === "queued" || ticket.follow_up_status === "reopened").length,
    callbackScheduled: openTickets.filter((ticket) => ticket.follow_up_status === "callback_scheduled").length,
    inProgress: openTickets.filter((ticket) => ticket.follow_up_status === "in_progress").length,
    customerUpdated: openTickets.filter((ticket) => ticket.follow_up_status === "customer_updated").length,
    actionTaken: deskTickets.filter((ticket) => (ticket.follow_up_status ?? "waiting_pickup") !== "waiting_pickup").length,
    resolvedToday: metrics.resolvedToday,
    medianPickupLabel: metrics.medianPickupLabel,
    waitingPickup: openTickets.filter((ticket) =>
      ["waiting_pickup", "queued", "reopened"].includes(ticket.follow_up_status ?? "waiting_pickup"),
    ).length,
    callbacksDue: openTickets.filter(
      (ticket) => ticket.follow_up_status === "callback_scheduled" || ticket.slaKind === "callback",
    ).length,
  };

  const teams = listTeamRosters().map((roster) => {
    const owned = openTickets.filter((ticket) => ticket.assigned_team === roster.team);
    return {
      team: roster.team,
      managerName: roster.managerName,
      managerRole: roster.managerRole,
      open: owned.length,
      pending: owned.length,
      overdue: owned.filter((ticket) => ticket.slaStatus === "overdue").length,
      updated: owned.filter((ticket) => ticket.follow_up_status === "customer_updated").length,
      members: roster.members.map((member) => {
        const mine = owned.filter((ticket) => ticket.assignee_name === member.name);
        return {
          id: member.id,
          name: member.name,
          role: member.role,
          seniority: member.seniority,
          onDuty: member.onDuty,
          open: mine.length,
          pending: mine.length,
        };
      }),
    };
  });

  const managers = teams.map((team) => ({
    team: team.team,
    name: team.managerName,
    role: team.managerRole,
    open: team.open,
    pending: team.pending,
    overdue: team.overdue,
    updated: team.updated,
  }));

  return {
    sampleData: deskTickets.some((ticket) => ticket.sample),
    managers,
    teams,
    tickets: deskTickets,
    filters: {
      teams: teams.map((team) => team.team),
      assignees: [...new Set(deskTickets.map((ticket) => ticket.assignee_name).filter(Boolean) as string[])],
      statuses: [...new Set(deskTickets.map((ticket) => pendingLabelFor(ticket.follow_up_status)))],
      priorities: [...new Set(deskTickets.map((ticket) => ticket.priority).filter(Boolean) as string[])],
      slaStatuses: ["On track", "Due soon", "Overdue", "Met", "Missed"],
    },
    counts,
    metrics,
  };
}

function toDeskTicket(ticket: MockTicket, now: number): DeskTicket {
  const customer =
    (ticket.customer_id ? getCustomer(ticket.customer_id) : null) ?? getCustomerByOrderId(ticket.order_id);
  const record = getCaseByOrderId(ticket.order_id);
  const status = ticket.follow_up_status ?? "waiting_pickup";
  const created = Date.parse(ticket.reopened_at || ticket.created_at);
  const ageHours = Number.isFinite(created) ? Math.max(0, Math.round((now - created) / 36e5)) : 0;
  const log = ticket.action_log?.length ? ticket.action_log : ensureActionLog(ticket);
  const sla = evaluateTicketSla(ticket, now);
  return {
    ...ticket,
    action_log: log,
    customerName: customer?.name ?? ticket.customer_id ?? "Customer",
    product: record?.product ?? ticket.case_alias,
    pending: !isResolved(ticket) && isPendingFollowUp(status),
    pendingLabel: pendingLabelFor(status),
    lastAction: log.at(-1)?.action ?? "Ticket raised",
    ageHours,
    waitLabel: formatWait(now - created),
    slaStatus: sla.status,
    slaLabel: sla.label,
    slaDueAt: sla.dueAt,
    slaKind: sla.kind,
  };
}

function compareUrgency(a: DeskTicket, b: DeskTicket): number {
  const slaRank = (status: SlaStatus) => (status === "overdue" ? 0 : status === "due_soon" ? 1 : status === "on_track" ? 2 : 3);
  const sla = slaRank(a.slaStatus) - slaRank(b.slaStatus);
  if (sla !== 0) return sla;
  const priority = priorityRank(a.priority) - priorityRank(b.priority);
  if (priority !== 0) return priority;
  return b.ageHours - a.ageHours;
}

function priorityRank(priority?: string): number {
  if (priority?.startsWith("P1")) return 0;
  if (priority?.startsWith("P2")) return 1;
  return 2;
}

function formatWait(ms: number): string {
  if (!Number.isFinite(ms) || ms < 0) return "—";
  const hours = Math.floor(ms / 36e5);
  if (hours < 1) return `${Math.max(1, Math.round(ms / 60000))}m`;
  if (hours < 48) return `${hours}h`;
  return `${Math.round(hours / 24)}d`;
}

function median(values: number[]): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid]! : Math.round((sorted[mid - 1]! + sorted[mid]!) / 2);
}

function isSameIstDay(iso: string | null | undefined, now: number): boolean {
  if (!iso) return false;
  const stamp = Date.parse(iso);
  if (!Number.isFinite(stamp)) return false;
  const fmt = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" });
  return fmt.format(new Date(stamp)) === fmt.format(new Date(now));
}
