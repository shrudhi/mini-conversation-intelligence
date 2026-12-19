import { NextResponse } from "next/server";
import { resolveSession, saveSession } from "@/lib/sessions";
import type { PersistedSession } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Send JSON." }, { status: 400 });
  }
  if (typeof body.sessionId !== "string") {
    return NextResponse.json({ error: "A conversation is required." }, { status: 400 });
  }
  const session = await resolveSession(body.sessionId, body.session);
  if (!session) return NextResponse.json({ error: "That conversation was not found." }, { status: 404 });
  const saved: PersistedSession = {
    ...session,
    interruptions: (session.interruptions ?? 0) + 1,
    updatedAt: new Date().toISOString(),
  };
  await saveSession(saved);
  return NextResponse.json({ interruptions: saved.interruptions, session: saved });
}
