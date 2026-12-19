import { NextResponse } from "next/server";
import type { FollowUpStatus } from "@/lib/classification";
import {
  TicketError,
  applyDeskAction,
  findOpenTicketForOrder,
  listTickets,
  recordTicketFollowUp,
  type DeskAction,
} from "@/lib/tickets";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const FOLLOW_UP_STATUSES: FollowUpStatus[] = [
  "queued",
  "waiting_pickup",
  "callback_scheduled",
  "in_progress",
  "customer_updated",
  "resolved",
];

const DESK_ACTIONS: DeskAction[] = [
  "pickup",
  "callback_attempt",
  "schedule_callback",
  "customer_updated",
  "resolve",
  "reassign",
  "note",
];

export async function GET(request: Request) {
  try {
    const orderId = new URL(request.url).searchParams.get("orderId");
    if (orderId) {
      const ticket = await findOpenTicketForOrder(orderId);
      return NextResponse.json({ ticket });
    }
    const tickets = await listTickets();
    return NextResponse.json({ tickets });
  } catch (error) {
    const message = error instanceof TicketError ? error.message : "Saved tickets could not be read.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Send the ticket action as JSON." }, { status: 400 });
  }
  if (typeof body.ticketId !== "string") {
    return NextResponse.json({ error: "Ticket ID is required." }, { status: 400 });
  }
  try {
    if (typeof body.action === "string") {
      if (!DESK_ACTIONS.includes(body.action as DeskAction)) {
        return NextResponse.json({ error: "That desk action is not supported." }, { status: 400 });
      }
      const ticket = await applyDeskAction({
        ticketId: body.ticketId,
        action: body.action as DeskAction,
        note: typeof body.note === "string" ? body.note : null,
        outcome: body.outcome === "answered" || body.outcome === "no_answer" ? body.outcome : undefined,
        callbackAt: typeof body.callbackAt === "string" ? body.callbackAt : null,
        resolutionReason: typeof body.resolutionReason === "string" ? body.resolutionReason : null,
        assigneeName: typeof body.assigneeName === "string" ? body.assigneeName : null,
        reason: typeof body.reason === "string" ? body.reason : null,
      });
      return NextResponse.json({ ticket });
    }
    if (typeof body.status !== "string" || !FOLLOW_UP_STATUSES.includes(body.status as FollowUpStatus)) {
      return NextResponse.json({ error: "Ticket action or follow-up status is required." }, { status: 400 });
    }
    const ticket = await recordTicketFollowUp({
      ticketId: body.ticketId,
      status: body.status as FollowUpStatus,
      note: typeof body.note === "string" ? body.note : null,
    });
    return NextResponse.json({ ticket });
  } catch (error) {
    const message = error instanceof TicketError ? error.message : "The ticket action could not be saved.";
    return NextResponse.json({ error: message }, { status: error instanceof TicketError ? 400 : 500 });
  }
}
