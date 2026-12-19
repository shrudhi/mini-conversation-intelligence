import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { evaluateConversation } from "../lib/evaluate";
import { buildObservability } from "../lib/observability";
import { tagSessionAudience } from "../lib/session-audience";
import { customerAskedForDetail, limitSpokenReply } from "../lib/spoken-reply";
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
});
