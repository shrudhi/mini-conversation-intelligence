import { isPendingFollowUp } from "./desk-status";
import { isResolved } from "./sla";
import { managerForTeam, memberByName, memberOnDuty, onDutyMembers, rosterForTeam, type TeamMember } from "./teams";
import type { MockTicket } from "./types";

export type TicketAssignment = {
  assignee_id: string;
  assignee_name: string;
  assignee_role: string;
  assignee_seniority: TeamMember["seniority"];
  assignment_reason: string;
};

export function assignTicketOwner(input: {
  team: string;
  problemClass?: string | null;
  problemLabel?: string | null;
  priority?: string | null;
  escalation?: string | null;
  peers?: MockTicket[];
  ticketId?: string | null;
  excludeName?: string | null;
  reassignmentNote?: string | null;
}): TicketAssignment {
  const roster = rosterForTeam(input.team);
  const manager = managerForTeam(input.team);
  const problemClass = input.problemClass || "order_status";
  const pendingByName = pendingLoad(input.peers ?? [], input.ticketId);
  const needsSenior = isSeniorWork(input.priority, input.escalation);
  const dutyPool = onDutyMembers(input.team).filter((member) => member.name !== input.excludeName);
  const available = dutyPool.length ? dutyPool : roster.members.filter((member) => member.name !== input.excludeName);

  const skilled = available.filter((member) => member.skills.includes(problemClass));
  let pool = skilled.length ? skilled : available;
  if (needsSenior) {
    const seniors = pool.filter((member) => member.seniority === "senior");
    if (seniors.length) pool = seniors;
  }

  const ranked = [...pool].sort((a, b) => {
    const load = (pendingByName.get(a.name) ?? 0) - (pendingByName.get(b.name) ?? 0);
    if (load !== 0) return load;
    if (!needsSenior && a.seniority !== b.seniority) {
      return a.seniority === "specialist" ? -1 : 1;
    }
    if (needsSenior && a.seniority !== b.seniority) {
      return a.seniority === "senior" ? -1 : 1;
    }
    return a.name.localeCompare(b.name);
  });

  const chosen = ranked[0] ?? available[0] ?? roster.members[0]!;
  const pending = pendingByName.get(chosen.name) ?? 0;
  const level = (input.priority || "P3").split(" ")[0] || "P3";
  const seniorityBit = needsSenior ? "senior specialist" : `${chosen.seniority} specialist`;
  const reason = [
    `${level} → ${seniorityBit}`,
    "lowest pending load",
    `${chosen.name} handles ${input.problemLabel || problemClass.replaceAll("_", " ")}`,
    `${pending} pending at assignment`,
    `on the ${roster.team}`,
    input.reassignmentNote,
  ]
    .filter(Boolean)
    .join("; ");

  return {
    assignee_id: chosen.id,
    assignee_name: chosen.name,
    assignee_role: chosen.role,
    assignee_seniority: chosen.seniority,
    assignment_reason: `${reason}. Manager: ${manager.name}, ${manager.role}.`,
  };
}

export function assignmentForTicket(ticket: MockTicket, peers: MockTicket[] = []): TicketAssignment {
  const team = ticket.assigned_team || ticket.destination;
  const existing = memberByName(team, ticket.assignee_name);
  const stillValid =
    Boolean(ticket.assignee_name && ticket.assignment_reason && existing && memberOnDuty(team, ticket.assignee_name));
  if (stillValid && existing) {
    return {
      assignee_id: ticket.assignee_id || existing.id,
      assignee_name: ticket.assignee_name!,
      assignee_role: ticket.assignee_role || existing.role,
      assignee_seniority: ticket.assignee_seniority || existing.seniority,
      assignment_reason: ticket.assignment_reason!,
    };
  }
  const offDuty = Boolean(ticket.assignee_name && existing && !existing.onDuty);
  return assignTicketOwner({
    team,
    problemClass: ticket.problem_class,
    problemLabel: ticket.problem_label,
    priority: ticket.priority,
    escalation: ticket.escalation,
    peers,
    ticketId: ticket.ticket_id,
    excludeName: offDuty ? ticket.assignee_name : null,
    reassignmentNote: offDuty ? `${ticket.assignee_name} is off duty, so the ticket was reassigned` : null,
  });
}

function pendingLoad(peers: MockTicket[], ticketId?: string | null): Map<string, number> {
  const load = new Map<string, number>();
  for (const ticket of peers) {
    if (ticket.ticket_id === ticketId) continue;
    if (!ticket.assignee_name) continue;
    if (isResolved(ticket) || !isPendingFollowUp(ticket.follow_up_status)) continue;
    load.set(ticket.assignee_name, (load.get(ticket.assignee_name) ?? 0) + 1);
  }
  return load;
}

function isSeniorWork(priority?: string | null, escalation?: string | null): boolean {
  return Boolean(priority?.startsWith("P1") || /critical/i.test(escalation ?? ""));
}
