import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { evaluateConversation } from "../lib/evaluate";
import { buildObservability } from "../lib/observability";
import { tagSessionAudience } from "../lib/session-audience";
import { customerAskedForDetail, limitSpokenReply } from "../lib/spoken-reply";
import { conversationDurationMs, formatMmSs } from "../lib/conversation-metrics";
import { summarizeMeasured } from "../lib/evaluate";
import type { ConversationTurn, EvalRun, PersistedSession } from "../lib/types";
import { createState } from "../lib/agent";

function turn(id: string, customerText: string, responseText: string): ConversationTurn {
  return {
    id,
    at: "2026-12-19T10:00:00.000Z",
    customerText,
    corrected: false,
    originalTranscript: null,
    stt: null,
    language: "en",
    normalizedQuery: customerText,
    retrievalMs: 10,
    retrieved: [],
    tools: [],
    verified: true,
    disclosed: true,
    responseText,
    responseSource: "template",
    citations: [],
    uncertainties: [],
    proposedAction: null,
    approval: null,
    ticket: null,
    speech: { status: "not_requested", voice: null, latencyMs: null, playback: null },
    latency: { stt: 100, retrieval: 10, model: 200, tts: 300, total: 610 },
    usage: { inputTokens: null, outputTokens: null, audioSeconds: null },
    constraints: { allowedReferences: [], allowedAmounts: [], allowedDayCounts: [] },
  };
}

function session( partial: Partial<PersistedSession> & Pick<PersistedSession, "id" | "createdAt">): PersistedSession {
  const state = createState({ selectedOrderId: partial.selectedOrderId ?? "VW-1001", verifiedOrderId: "VW-1001" });
  return {
    ...state,
    turns: partial.turns ?? [turn("T1", "Where is my refund?", "Your refund is in process.")],
    ended: partial.ended ?? false,
    source: "live",
    updatedAt: partial.createdAt,
    customerId: partial.customerId ?? "CUST-1001",
    ...partial,
  };
}

describe("dashboard quality rules", () => {
  it("tags first-turn ends and short-window repeats as internal tests", () => {
    const sessions = [
      session({ id: "a", createdAt: "2026-12-19T10:00:00.000Z", ended: true, turns: [turn("T1", "Hi", "Hello.")] }),
      session({ id: "b", createdAt: "2026-12-19T10:10:00.000Z" }),
      session({
        id: "c",
        createdAt: "2026-12-19T12:30:00.000Z",
        customerId: "CUST-1002",
        selectedOrderId: "VW-1002",
        verifiedOrderId: "VW-1002",
      }),
    ];
    const tags = tagSessionAudience(sessions);
    assert.equal(tags.get("a")?.audience, "internal_test");
    assert.match(tags.get("a")?.reasons.join(" ") ?? "", /first turn/);
    assert.equal(tags.get("b")?.audience, "internal_test");
    assert.match(tags.get("b")?.reasons.join(" ") ?? "", /60 minutes/);
    assert.equal(tags.get("c")?.audience, "customer");
  });

  it("hides internal tests by default and marks low samples", () => {
    const customer = session({
      id: "cust",
      createdAt: "2026-12-19T09:00:00.000Z",
      ended: true,
      turns: [turn("T1", "Hi", "Hello, I am an AI assistant and this chat may be recorded."), turn("T2", "Refund?", "Your refund is processing.")],
    });
    const test = session({
      id: "test",
      createdAt: "2026-12-19T09:05:00.000Z",
      ended: true,
      turns: [turn("T1", "Hi", "Hello.")],
    });
    const runs = [customer, test].map(
      (item) =>
        ({
          id: `run-${item.id}`,
          sessionId: item.id,
          scenarioId: null,
          source: "live",
          score: { headline: 90, label: "score", coverage: 1, assessedWeight: 100, applicableWeight: 100, reason: "" },
          criteria: [],
          handoffOffered: false,
          usage: { inputTokens: 0, outputTokens: 0, audioSeconds: 0 },
        }) as unknown as EvalRun,
    );
    const hidden = buildObservability(runs, [customer, test], [], [], { includeInternalTests: false });
    assert.equal(hidden.opsKpis.conversations, 1);
    assert.equal(hidden.audience.internalTestCount, 1);
    assert.equal(hidden.headline[0]?.lowSample, true);
    assert.equal(hidden.headline[0]?.status, null);
    assert.match(hidden.headline[0]?.nLabel ?? "", /Low sample/);
    assert.match(hidden.tips.containment.definition, /Resolved by AI AND no repeat contact within 7 days/);
  });

  it("scores conversation and language quality on every run", () => {
    const state = createState({ selectedOrderId: "VW-1001", verifiedOrderId: "VW-1001" });
    state.turns = [
      turn(
        "T1",
        "Where is my refund?",
        "I am an AI assistant and this conversation may be recorded. Your refund is still processing.",
      ),
    ];
    const evaluation = evaluateConversation(state, null);
    const language = evaluation.criteria.find((item) => item.criterion === "language_quality");
    assert.notEqual(language?.status, "not_assessable");
  });

  it("keeps spoken replies to two sentences unless detail is requested", () => {
    const long = "Hello there. Your refund is processing. I can also explain the pickup window. Anything else?";
    assert.equal(limitSpokenReply(long, "Where is my refund?"), "Hello there. Your refund is processing.");
    assert.equal(customerAskedForDetail("Please explain in detail"), true);
    assert.equal(limitSpokenReply(long, "Please explain in detail"), long);
  });

  it("measures AHT from first turn to last turn as mm:ss", () => {
    const chat = session({
      id: "aht",
      createdAt: "2026-12-01T00:00:00.000Z",
      ended: true,
      turns: [
        { ...turn("T1", "Hi", "Hello."), at: "2026-12-19T10:00:00.000Z" },
        { ...turn("T2", "Refund?", "It is processing."), at: "2026-12-19T10:03:05.000Z" },
      ],
    });
    assert.equal(conversationDurationMs(chat), 185000);
    assert.equal(formatMmSs(conversationDurationMs(chat)), "03:05");
    const obs = buildObservability([], [chat], [], [], { includeInternalTests: true });
    assert.equal(obs.opsKpis.avgHandleTimeLabel, "03:05");
    assert.notEqual(obs.opsKpis.avgHandleTimeLabel, "21600:00");
  });

  it("counts containment only when no later customer contact arrives within 7 days", () => {
    const earlier = session({
      id: "earlier",
      createdAt: "2026-12-01T10:00:00.000Z",
      ended: false,
      turns: [turn("T1", "Where is my refund?", "I can help with that."), turn("T2", "Thanks", "Glad to help.")],
    });
    const resolved = session({
      id: "resolved",
      createdAt: "2026-12-02T10:00:00.000Z",
      ended: true,
      turns: [turn("T1", "Where is my refund?", "Your refund is processing."), turn("T2", "Thanks", "Glad to help.")],
    });
    const later = session({
      id: "later",
      createdAt: "2026-12-05T10:00:00.000Z",
      ended: false,
      turns: [turn("T1", "Where is my refund?", "I can help with that."), turn("T2", "Any update?", "Still processing.")],
    });
    const withEarlierOnly = buildObservability([], [earlier, resolved], [], [], { includeInternalTests: true });
    assert.equal(withEarlierOnly.opsKpis.containmentRate, 0.5);
    const withLaterReturn = buildObservability([], [resolved, later], [], [], { includeInternalTests: true });
    assert.equal(withLaterReturn.opsKpis.containmentRate, 0);
  });

  it("builds containment focus from outcome mix, not repeat contacts", () => {
    const sessions = Array.from({ length: 19 }, (_, index) => {
      const dropped = index < 4;
      const human = index >= 4 && index < 8;
      return session({
        id: `c${index}`,
        createdAt: `2026-12-19T10:${String(index).padStart(2, "0")}:00.000Z`,
        customerId: `CUST-${2000 + index}`,
        selectedOrderId: `VW-${2000 + index}`,
        verifiedOrderId: `VW-${2000 + index}`,
        ended: !dropped,
        optedOut: dropped,
        liveIssueFocus: human ? "human" : "refund_delay",
        turns: [
          turn("T1", human ? "I want to talk to a human" : "Where is my refund?", "I can help with that."),
          turn("T2", "Thanks", "Glad to help."),
        ],
      });
    });
    const obs = buildObservability([], sessions, [], [], { includeInternalTests: true });
    const containment = obs.focus.find((item) => item.id === "containment");
    assert.ok(containment);
    assert.match(containment!.line, /Containment/);
    assert.match(containment!.line, /drop mid-call|ask for a human/);
    assert.doesNotMatch(containment!.line, /repeat refund contacts/);
    assert.equal(obs.tips.rubric.definition, "Share of scored conversations passing each criterion (≥80% of its points). The weakest high-weight criterion is usually the next fix.");
  });

  it("explains the issue-focus gap when a conversation has no matching case issue", () => {
    const known = session({
      id: "known",
      createdAt: "2026-12-19T09:00:00.000Z",
      ended: true,
      turns: [turn("T1", "Refund?", "Processing."), turn("T2", "Thanks", "Welcome.")],
    });
    const unknown = session({
      id: "unknown",
      createdAt: "2026-12-19T11:00:00.000Z",
      customerId: "CUST-1099",
      selectedOrderId: "VW-1099",
      verifiedOrderId: "VW-1099",
      ended: true,
      turns: [turn("T1", "Hello", "How can I help?"), turn("T2", "Status?", "I need the order.")],
    });
    const obs = buildObservability([], [known, unknown], [], [], { includeInternalTests: true });
    assert.match(obs.issueFocusNote ?? "", /1 of 2 conversations/);
    assert.match(obs.issueFocusNote ?? "", /no issue is counted/);
  });

  it("keeps one priority label on early-signal recommendation cards", () => {
    const chat = session({
      id: "lang",
      createdAt: "2026-12-19T09:00:00.000Z",
      ended: true,
      turns: [
        turn("T1", "Where is my refund?", "RET-01 vela-returns-v1 applies here."),
        turn("T2", "And the amount?", "I can check that."),
      ],
    });
    const evaluation = evaluateConversation(chat, null);
    const run = {
      id: "run-lang",
      sessionId: chat.id,
      scenarioId: null,
      source: "live",
      score: evaluation.score,
      criteria: evaluation.criteria,
      handoffOffered: evaluation.handoffOffered,
      usage: { inputTokens: 0, outputTokens: 0, audioSeconds: 0 },
    } as unknown as EvalRun;
    const measured = summarizeMeasured(
      Array.from({ length: 10 }, (_, index) => ({ ...run, id: `run-lang-${index}`, sessionId: `${chat.id}-${index}` })),
      Array.from({ length: 10 }, (_, index) => ({ ...chat, id: `${chat.id}-${index}` })),
      [],
    );
    for (const decision of measured.productDecisions) {
      assert.equal(/Recurring failure pattern on Care/.test(decision.title), false);
      if (decision.earlySignal) {
        assert.doesNotMatch(decision.priorityReason, /\bHigh\b/);
        assert.doesNotMatch(decision.priorityReason, /\bMedium\b/);
      }
    }
  });
});
