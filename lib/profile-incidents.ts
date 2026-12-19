import { pendingLabelFor } from "./desk-status";
import { evaluateTicketSla, isResolved } from "./sla";
import { readJson, withStoreLock, writeJson } from "./persist";
import type { MockTicket } from "./types";

const FILE = "customer-incidents.json";

export type ProfileIncident = {
  customerId: string;
  orderId: string;
  ticketId: string;
  assignedTeam: string;
  ticketStatus: string;
  followUpStatus: string;
  followUpLabel: string;
  expectedCallbackAt: string | null;
  updatedAt: string;
};

export function incidentFromTicket(ticket: MockTicket): ProfileIncident | null {
  if (!ticket.customer_id || !ticket.assigned_team || isResolved(ticket)) return null;
  const followUpStatus = ticket.follow_up_status ?? "waiting_pickup";
  const sla = evaluateTicketSla(ticket);
  return {
    customerId: ticket.customer_id,
    orderId: ticket.order_id,
    ticketId: ticket.ticket_id,
    assignedTeam: ticket.assigned_team,
    ticketStatus: ticket.status,
    followUpStatus,
    followUpLabel: pendingLabelFor(followUpStatus),
    expectedCallbackAt: ticket.callback_at || sla.dueAt,
    updatedAt: ticket.follow_up_at || ticket.created_at,
  };
}

export function listProfileIncidents(): Promise<ProfileIncident[]> {
  return withStoreLock(() => readJson<ProfileIncident[]>(FILE, []));
}

export async function incidentForOrder(orderId: string): Promise<ProfileIncident | null> {
  const incidents = await listProfileIncidents();
  return incidents.find((item) => item.orderId === orderId.trim().toUpperCase()) ?? null;
}

export function syncProfileIncident(ticket: MockTicket): Promise<ProfileIncident | null> {
  const incident = incidentFromTicket(ticket);
  return withStoreLock(async () => {
    const incidents = await readJson<ProfileIncident[]>(FILE, []);
    const next = incidents.filter((item) => item.orderId !== ticket.order_id && item.ticketId !== ticket.ticket_id);
    if (incident) next.push(incident);
    await writeJson(FILE, next);
    return incident;
  });
}

export async function syncProfileIncidents(tickets: MockTicket[]): Promise<void> {
  const openByOrder = new Map<string, MockTicket>();
  for (const ticket of tickets) {
    if (isResolved(ticket) || !ticket.customer_id) continue;
    const current = openByOrder.get(ticket.order_id);
    if (!current || ticket.created_at > current.created_at) openByOrder.set(ticket.order_id, ticket);
  }
  await withStoreLock(async () => {
    const next = [...openByOrder.values()]
      .map((ticket) => incidentFromTicket(ticket))
      .filter((item): item is ProfileIncident => Boolean(item));
    await writeJson(FILE, next);
  });
}
