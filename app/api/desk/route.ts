import { NextResponse } from "next/server";
import { buildDeskSnapshot } from "@/lib/desk";
import { listSessions } from "@/lib/sessions";
import { TicketError, listTickets } from "@/lib/tickets";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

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

export async function GET() {
  try {
    const [tickets, sessions] = await Promise.all([listTickets(), listSessions()]);
    const snapshot = buildDeskSnapshot(tickets);
    snapshot.tickets = snapshot.tickets.map((ticket) => {
      const live = [...sessions]
        .reverse()
        .find((session) => (session.verifiedOrderId || session.selectedOrderId) === ticket.order_id);
      return {
        ...ticket,
        session_id: live?.id || ticket.session_id || SESSION_BY_ORDER[ticket.order_id] || null,
      };
    });
    return NextResponse.json(snapshot);
  } catch (error) {
    const message = error instanceof TicketError ? error.message : "The human desk could not be loaded.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
