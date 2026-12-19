import { NextResponse } from "next/server";
import { applyCustomerTurn, createState } from "@/lib/agent";
import {
  snapshotAgentSettings,
  stylePhrasingInstructions,
  type AgentStyleSettings,
} from "@/lib/agent-settings";
import { getAgentSettings } from "@/lib/agent-settings-store";
import { getCaseByOrderId } from "@/lib/cases";
import { getCustomerByOrderId } from "@/lib/customers";
import { hasApiKey, ttsVoice } from "@/lib/env";
import { publicAgentError } from "@/lib/errors";
import { guardReply } from "@/lib/guard";
import { RequestGuardError, withAgentSlot } from "@/lib/limits";
import { phraseWithModel, phraseWithModelStream } from "@/lib/phrase";
import { limitSpokenReply } from "@/lib/spoken-reply";
import { assessPriority } from "@/lib/priority";
import { makeCustomerFriendly, phrasingPreservesIntent } from "@/lib/reply";
import { resolveSession, saveSession } from "@/lib/sessions";
import { beginSpeechPrefetch, speechPrefetchKey } from "@/lib/speech-prefetch";
import { synthesizeSpeech } from "@/lib/speech";
import { classifyIssue } from "@/lib/classification";
import { asksForHuman } from "@/lib/language";
import { TicketError, createApprovedTicket, findOpenTicketForOrder } from "@/lib/tickets";
import type { PersistedSession, ReplyLanguage } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Send the corrected transcript as JSON." }, { status: 400 });
  }

  try {
    if (body.stream === true) return streamAgentTurn(body);
    return await handleAgentTurn(body);
  } catch (error) {
    console.error("agent-turn failed", error instanceof Error ? error.message : error);
    return NextResponse.json(
      { error: "The agent could not save this turn. Try again in a moment." },
      { status: 500 },
    );
  }
}

function streamAgentTurn(body: Record<string, unknown>) {
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const emit = (event: string, data: unknown) => {
        controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
      };
      try {
        const response = await handleAgentTurn(body, emit);
        if (!response.ok) {
          const payload = await response.json();
          emit("error", payload);
        }
      } catch (error) {
        emit("error", { error: error instanceof Error ? error.message : "The agent could not save this turn." });
      } finally {
        controller.close();
      }
    },
  });
  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

async function handleAgentTurn(
  body: Record<string, unknown>,
  emit?: (event: string, data: unknown) => void,
) {
  const text = typeof body.text === "string" ? body.text.trim() : "";
  if (!text) return NextResponse.json({ error: "Enter or record a message before sending." }, { status: 400 });
  if (text.length > 2000) {
    return NextResponse.json({ error: "That message is too long. Keep a turn under 2,000 characters." }, { status: 400 });
  }

  const existing = await resolveSession(
    typeof body.sessionId === "string" ? body.sessionId : undefined,
    body.session,
  );
  if (typeof body.sessionId === "string" && !existing) {
    return NextResponse.json({ error: "That conversation was not found. Start a new one." }, { status: 404 });
  }
  if (existing?.ended) {
    return NextResponse.json({ error: "This conversation has ended. Start a new one to continue." }, { status: 400 });
  }

  const pmDefaults = existing?.agentStyle ?? (await getAgentSettings());
  const session = existing ?? (await newSession(body, pmDefaults));
  // Existing chats keep frozen agentStyle. Language mode may follow the support UI for STT/reply language.
  if (existing) {
    if (body.languageMode === "en" || body.languageMode === "hi" || body.languageMode === "auto") {
      session.languageMode = body.languageMode;
    }
  } else {
    session.languageMode = pmDefaults.languageMode;
  }
  const languageMode = session.languageMode;
  if (session.turns.length === 0 && typeof body.orderId === "string") session.selectedOrderId = body.orderId;
  if (typeof body.scenarioId === "string") session.scenarioId = body.scenarioId;
  if (typeof body.customerId === "string" && body.customerId.trim()) {
    session.customerId = body.customerId.trim().toUpperCase();
  }
  if (!session.ticketId) {
    const orderId = session.verifiedOrderId ?? session.selectedOrderId;
    const openTicket = orderId ? await findOpenTicketForOrder(orderId) : null;
    if (openTicket) {
      session.ticketId = openTicket.ticket_id;
      session.ticketType = openTicket.type;
    }
  }

  const style = session.agentStyle ?? null;

  const next = await applyCustomerTurn(
    session,
    text,
    {
      createTicket: async ({ orderId, type }) => {
        if (session.toolFailure) return { error: "Lookup failed, so no ticket was created." };
        try {
          const humanRequested =
            asksForHuman(text) || session.turns.some((turn) => asksForHuman(turn.customerText));
          const result = await createApprovedTicket({
            orderId,
            type,
            approved: true,
            humanRequested,
            sessionId: session.id,
          });
          return { ticketId: result.ticket.ticket_id, created: result.created };
        } catch (error) {
          return {
            error: error instanceof TicketError ? error.message : "Not created. The support ticket could not be saved.",
          };
        }
      },
      findOpenTicket: async (orderId) => {
        const openTicket = await findOpenTicketForOrder(orderId);
        return openTicket ? { ticketId: openTicket.ticket_id, type: openTicket.type } : null;
      },
    },
    {
      corrected: body.corrected === true,
      originalTranscript: typeof body.originalTranscript === "string" ? body.originalTranscript : null,
      stt: parseStt(body.stt),
    },
  );

  const last = next.turns[next.turns.length - 1];
  if (last) last.responseText = limitSpokenReply(last.responseText, text);

  if (emit && last) {
    const early: PersistedSession = {
      ...next,
      id: session.id,
      createdAt: session.createdAt,
      updatedAt: new Date().toISOString(),
      ended: Boolean(next.optedOut),
      source: "live",
      customerId: session.customerId ?? null,
      agentStyle: session.agentStyle ?? null,
      interruptions: Math.max(next.interruptions ?? 0, session.interruptions ?? 0),
    };
    await saveSession(early);
    emit("lead", {
      sessionId: early.id,
      turnId: last.id,
      reply: last.responseText,
      session: early,
    });
  }

  if (last && hasApiKey()) {
    const started = Date.now();
    try {
      const phraseInput = {
        language: (last.language === "uncertain" ? "en" : last.language) as ReplyLanguage,
        approvedReply: last.responseText,
        citations: last.citations,
        recentTurns: next.turns.slice(0, -1).map((turn) => ({
          customerText: turn.customerText,
          responseText: turn.responseText,
        })),
        styleInstructions: style ? stylePhrasingInstructions(style) : undefined,
        flowModule: next.flowModule,
      };
      const phrased = await withAgentSlot(() =>
        emit
          ? phraseWithModelStream(phraseInput, (partial) => emit("delta", { reply: partial }))
          : phraseWithModel(phraseInput),
      );
      last.latency.model = Date.now() - started;
      last.latency.total = (last.latency.stt ?? 0) + last.latency.retrieval + (last.latency.model ?? 0);
      const friendlyReply = limitSpokenReply(makeCustomerFriendly(phrased.reply), text);
      const problem = guardReply(friendlyReply, { ...last.constraints, disclosed: last.disclosed });
      if (!problem && phrasingPreservesIntent(last.responseText, friendlyReply)) {
        last.responseText = friendlyReply;
        last.responseSource = "model";
        last.usage.inputTokens = phrased.inputTokens;
        last.usage.outputTokens = phrased.outputTokens;
      } else if (!problem) {
        last.uncertainties.push(
          "Model phrasing dropped a required part of the approved reply, so the safer local reply was kept.",
        );
      } else {
        last.uncertainties.push(problem);
      }
    } catch (error) {
      if (error instanceof RequestGuardError) {
        return NextResponse.json({ error: error.message }, { status: error.status });
      }
      last.uncertainties.push(publicAgentError(error));
    }
  }

  const saved: PersistedSession = {
    ...next,
    id: session.id,
    createdAt: session.createdAt,
    updatedAt: new Date().toISOString(),
    ended: false,
    source: next.turns.some((turn) => turn.responseSource === "model") ? "live" : "simulated",
    customerId: session.customerId ?? null,
    agentStyle: session.agentStyle ?? null,
    interruptions: Math.max(next.interruptions ?? 0, session.interruptions ?? 0),
  };
  if (saved.optedOut) saved.ended = true;
  await saveSession(saved);

  // Prefetch TTS in the background so /api/speech can reuse it when the client requests audio.
  if (last && hasApiKey() && body.muted !== true && !emit) {
    const language: ReplyLanguage = last.language === "hi" || last.language === "hinglish" ? last.language : "en";
    const voice = saved.agentStyle?.voice || ttsVoice();
    beginSpeechPrefetch(speechPrefetchKey(saved.id, last.id), () => synthesizeSpeech(last.responseText, language, { voice }));
  }

  const orderId = saved.verifiedOrderId ?? saved.selectedOrderId;
  const record = orderId ? getCaseByOrderId(orderId) : null;
  const customer = orderId ? getCustomerByOrderId(orderId) : null;
  const livePriority =
    record && customer
      ? assessPriority({
          record,
          customer,
          liveSentiment: saved.liveSentiment ?? undefined,
          liveIssueFocus: saved.liveIssueFocus ?? undefined,
          liveBoost: saved.livePriorityBoost,
        })
      : null;
  const openTicket = orderId ? await findOpenTicketForOrder(orderId) : null;
  const classification =
    record && customer
      ? classifyIssue({
          record,
          customer,
          liveSentiment: saved.liveSentiment,
          liveIssueFocus: saved.liveIssueFocus,
          liveBoost: saved.livePriorityBoost,
          ticketId: saved.ticketId ?? openTicket?.ticket_id ?? null,
          ticketType: saved.ticketType ?? openTicket?.type ?? null,
        })
      : null;

  const payload = {
    sessionId: saved.id,
    turnId: last?.id ?? null,
    reply: last?.responseText ?? "",
    source: last?.responseSource ?? "template",
    simulated: last?.responseSource !== "model",
    language: last?.language ?? languageMode,
    pendingApproval: saved.pendingAction,
    ticket: last?.ticket ?? null,
    ticketId: saved.ticketId,
    ticketType: saved.ticketType,
    liveSentiment: saved.liveSentiment,
    liveIssueFocus: saved.liveIssueFocus,
    livePriority,
    classification,
    ticketDetail: openTicket,
    agentStyle: saved.agentStyle ?? null,
    optedOut: Boolean(saved.optedOut),
    ended: Boolean(saved.ended),
    flowModule: saved.flowModule,
    session: saved,
    citations: (last?.citations ?? []).map((citation) => ({
      policyId: citation.policyId,
      version: citation.version,
    })),
    uncertainties: last?.uncertainties ?? [],
  };
  if (emit) {
    emit("done", payload);
    return NextResponse.json(payload);
  }
  return NextResponse.json(payload);
}

async function newSession(body: Record<string, unknown>, defaults: AgentStyleSettings): Promise<PersistedSession> {
  const now = new Date().toISOString();
  const frozen = snapshotAgentSettings(defaults);
  return {
    ...createState({
      languageMode: frozen.languageMode,
      selectedOrderId: typeof body.orderId === "string" ? body.orderId : null,
      scenarioId: typeof body.scenarioId === "string" ? body.scenarioId : null,
    }),
    id: crypto.randomUUID(),
    createdAt: now,
    updatedAt: now,
    ended: false,
    source: "simulated",
    customerId: typeof body.customerId === "string" ? body.customerId.trim().toUpperCase() : null,
    agentStyle: frozen,
  };
}

function parseStt(value: unknown): PersistedSession["turns"][number]["stt"] {
  if (!value || typeof value !== "object") return null;
  const stt = value as Record<string, unknown>;
  return {
    latencyMs: typeof stt.latencyMs === "number" ? stt.latencyMs : null,
    durationSeconds: typeof stt.durationSeconds === "number" ? stt.durationSeconds : null,
    format: typeof stt.format === "string" ? stt.format : null,
    detectedLanguages: Array.isArray(stt.detectedLanguages)
      ? stt.detectedLanguages.filter((item): item is string => typeof item === "string")
      : [],
  };
}
