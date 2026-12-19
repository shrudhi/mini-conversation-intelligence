import { SLA_CONFIG, type DeskTeamName } from "./sla-config";
import type { MockTicket } from "./types";

export type SlaKind = "callback" | "resolve";
export type SlaStatus = "on_track" | "due_soon" | "overdue" | "met" | "missed";

export type TicketSla = {
  kind: SlaKind;
  hours: number;
  startedAt: string;
  dueAt: string;
  status: SlaStatus;
  remainingHours: number;
  label: string;
};

const OFFSET_MS = SLA_CONFIG.utcOffsetMinutes * 60_000;
const DAY_MS = 24 * 60 * 60_000;
const HOUR_MS = 60 * 60_000;

export function resolveHoursForTeam(team: string | null | undefined): number {
  if (team === "Logistics") return SLA_CONFIG.resolveHours.Logistics;
  if (team === "Exceptions") return SLA_CONFIG.resolveHours.Exceptions;
  return SLA_CONFIG.resolveHours.Payments;
}

export function addBusinessHours(startIso: string, hours: number): string {
  if (hours < 0) return subtractBusinessHours(startIso, -hours);
  let remaining = hours * HOUR_MS;
  let cursor = nextBusinessInstant(Date.parse(startIso));
  while (remaining > 0) {
    const window = businessWindow(cursor);
    const available = Math.max(0, window.end - cursor);
    if (remaining <= available) {
      return new Date(cursor + remaining).toISOString();
    }
    remaining -= available;
    cursor = nextBusinessInstant(window.end + 1);
  }
  return new Date(cursor).toISOString();
}

function subtractBusinessHours(startIso: string, hours: number): string {
  let remaining = hours * HOUR_MS;
  let cursor = previousBusinessInstant(Date.parse(startIso));
  while (remaining > 0) {
    const window = businessWindow(cursor);
    const available = Math.max(0, cursor - window.start);
    if (available <= 0) {
      cursor = previousBusinessInstant(window.start - 1);
      continue;
    }
    if (remaining <= available) {
      return new Date(cursor - remaining).toISOString();
    }
    remaining -= available;
    cursor = previousBusinessInstant(window.start - 1);
  }
  return new Date(cursor).toISOString();
}

export function businessHoursBetween(startIso: string, endIso: string): number {
  const start = Date.parse(startIso);
  const end = Date.parse(endIso);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return 0;
  let cursor = start;
  let total = 0;
  while (cursor < end) {
    const instant = nextBusinessInstant(cursor);
    if (instant >= end) break;
    const window = businessWindow(instant);
    const sliceEnd = Math.min(end, window.end);
    total += Math.max(0, sliceEnd - instant);
    cursor = window.end + 1;
  }
  return total / HOUR_MS;
}

export function evaluateTicketSla(ticket: MockTicket, now = Date.now()): TicketSla {
  const team = ticket.assigned_team || ticket.destination;
  const startedAt = ticket.reopened_at || ticket.created_at;
  const firstCallbackAt = ticket.first_callback_at ?? firstCallbackFromLog(ticket);
  const humanCallbackOpen = Boolean(ticket.human_requested) && !firstCallbackAt && !isResolved(ticket);
  const kind: SlaKind = humanCallbackOpen ? "callback" : "resolve";
  const hours = kind === "callback" ? SLA_CONFIG.humanRequestCallbackHours : resolveHoursForTeam(team);
  const dueAt = addBusinessHours(startedAt, hours);
  const dueMs = Date.parse(dueAt);
  const completedAt = kind === "callback" ? firstCallbackAt : ticket.resolved_at;
  if (completedAt) {
    const met = Date.parse(completedAt) <= dueMs;
    return {
      kind,
      hours,
      startedAt,
      dueAt,
      status: met ? "met" : "missed",
      remainingHours: 0,
      label: met ? "Met" : "Missed",
    };
  }
  const remainingHours = businessHoursBetween(new Date(now).toISOString(), dueAt);
  if (now > dueMs) {
    return { kind, hours, startedAt, dueAt, status: "overdue", remainingHours: 0, label: "Overdue" };
  }
  if (remainingHours < hours * SLA_CONFIG.dueSoonRemainingShare) {
    return { kind, hours, startedAt, dueAt, status: "due_soon", remainingHours, label: "Due soon" };
  }
  return { kind, hours, startedAt, dueAt, status: "on_track", remainingHours, label: "On track" };
}

export function isResolved(ticket: MockTicket): boolean {
  return ticket.status === "resolved" || ticket.follow_up_status === "resolved";
}

export function isIstBusinessTime(iso: string): boolean {
  const local = toIst(Date.parse(iso));
  return isWorkday(local) && local.hour >= SLA_CONFIG.startHour && local.hour < SLA_CONFIG.endHour;
}

function firstCallbackFromLog(ticket: MockTicket): string | null {
  const hit = (ticket.action_log ?? []).find((entry) =>
    /callback|picked up|in progress/i.test(entry.action),
  );
  return hit?.at ?? null;
}

function nextBusinessInstant(ms: number): number {
  let cursor = Number.isFinite(ms) ? ms : Date.now();
  for (let i = 0; i < 16; i += 1) {
    const local = toIst(cursor);
    if (!isWorkday(local)) {
      cursor = fromIst({ ...addIstDays(local, 1), hour: SLA_CONFIG.startHour, minute: 0, second: 0 });
      continue;
    }
    if (local.hour < SLA_CONFIG.startHour) {
      cursor = fromIst({ ...local, hour: SLA_CONFIG.startHour, minute: 0, second: 0 });
      continue;
    }
    if (local.hour > SLA_CONFIG.endHour || (local.hour === SLA_CONFIG.endHour && (local.minute > 0 || local.second > 0))) {
      cursor = fromIst({ ...addIstDays(local, 1), hour: SLA_CONFIG.startHour, minute: 0, second: 0 });
      continue;
    }
    if (local.hour === SLA_CONFIG.endHour) {
      cursor = fromIst({ ...addIstDays(local, 1), hour: SLA_CONFIG.startHour, minute: 0, second: 0 });
      continue;
    }
    return cursor;
  }
  return cursor;
}

function previousBusinessInstant(ms: number): number {
  let cursor = Number.isFinite(ms) ? ms : Date.now();
  for (let i = 0; i < 16; i += 1) {
    const local = toIst(cursor);
    if (!isWorkday(local)) {
      cursor = fromIst({ ...addIstDays(local, -1), hour: SLA_CONFIG.endHour, minute: 0, second: 0 });
      continue;
    }
    if (local.hour > SLA_CONFIG.endHour || (local.hour === SLA_CONFIG.endHour && (local.minute > 0 || local.second > 0))) {
      cursor = fromIst({ ...local, hour: SLA_CONFIG.endHour, minute: 0, second: 0 });
      continue;
    }
    if (local.hour < SLA_CONFIG.startHour || (local.hour === SLA_CONFIG.startHour && local.minute === 0 && local.second === 0 && cursor === fromIst({ ...local, hour: SLA_CONFIG.startHour, minute: 0, second: 0 }))) {
      if (local.hour < SLA_CONFIG.startHour) {
        cursor = fromIst({ ...addIstDays(local, -1), hour: SLA_CONFIG.endHour, minute: 0, second: 0 });
        continue;
      }
    }
    if (local.hour < SLA_CONFIG.startHour) {
      cursor = fromIst({ ...addIstDays(local, -1), hour: SLA_CONFIG.endHour, minute: 0, second: 0 });
      continue;
    }
    return cursor;
  }
  return cursor;
}

function businessWindow(ms: number): { start: number; end: number } {
  const local = toIst(ms);
  return {
    start: fromIst({ ...local, hour: SLA_CONFIG.startHour, minute: 0, second: 0 }),
    end: fromIst({ ...local, hour: SLA_CONFIG.endHour, minute: 0, second: 0 }),
  };
}

type IstParts = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  weekday: number;
};

function toIst(ms: number): IstParts {
  const shifted = new Date(ms + OFFSET_MS);
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth(),
    day: shifted.getUTCDate(),
    hour: shifted.getUTCHours(),
    minute: shifted.getUTCMinutes(),
    second: shifted.getUTCSeconds(),
    weekday: shifted.getUTCDay(),
  };
}

function fromIst(parts: Omit<IstParts, "weekday">): number {
  return Date.UTC(parts.year, parts.month, parts.day, parts.hour, parts.minute, parts.second) - OFFSET_MS;
}

function addIstDays(parts: IstParts, days: number): IstParts {
  const next = new Date(Date.UTC(parts.year, parts.month, parts.day + days));
  return {
    year: next.getUTCFullYear(),
    month: next.getUTCMonth(),
    day: next.getUTCDate(),
    hour: parts.hour,
    minute: parts.minute,
    second: parts.second,
    weekday: next.getUTCDay(),
  };
}

function isWorkday(parts: IstParts): boolean {
  return (SLA_CONFIG.workdays as readonly number[]).includes(parts.weekday);
}

export function teamSlaHours(team: DeskTeamName): number {
  return SLA_CONFIG.resolveHours[team];
}
