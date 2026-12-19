import "server-only";
import { POLICY_VERSION, RUBRIC_VERSION } from "./constants";
import { agentModel, transcriptionModel, ttsModel } from "./env";
import { applyCustomerTurn, createState } from "./agent";
import { finalizeSessionPlatform } from "./call-platform";
import { listScenarios, runScenario, evaluateConversation, type ScenarioSpec } from "./evaluate";
import type { ConversationFeedback, EvalRun, PersistedSession } from "./types";

export type DemoPortfolio = {
  sessions: PersistedSession[];
  runs: EvalRun[];
  feedback: ConversationFeedback[];
  note: string;
};

/**
 * Build a portfolio sample from fixture scenarios so PM / Support dashboards
 * always have graphical metrics when no ended live chats exist yet
 * (common on fresh clones and ephemeral Vercel /tmp storage).
 */
export async function buildDemoPortfolio(): Promise<DemoPortfolio> {
  const scenarios = listScenarios();
  const sessions: PersistedSession[] = [];
  const runs: EvalRun[] = [];
  const feedback: ConversationFeedback[] = [];
  const now = Date.now();

  for (let index = 0; index < scenarios.length; index += 1) {
    const scenario = scenarios[index]!;
    let state = await runScenario(scenario);
    state = await applyDemoOverlay(state, index);
    const evaluation = evaluateConversation(state, scenario, languageHint(scenario, index));
    const createdAt = new Date(now - (scenarios.length - index) * 36 * 60 * 60 * 1000).toISOString();
    const sessionId = `demo-${scenario.id.toLowerCase()}`;
    const orderId = `VW-${1001 + index}`;

    let turnClock = Date.parse(createdAt);
    const turns = state.turns.map((turn, turnIndex) => {
      const stt = 420 + turnIndex * 40 + (index % 3) * 55;
      const retrieval = turn.retrievalMs || 80 + turnIndex * 10;
      const model = 680 + turnIndex * 90 + (index % 4) * 70;
      const tts = 900 + turnIndex * 120 + (index % 5) * 80;
      const total = stt + retrieval + model + tts;
      const at = new Date(turnClock).toISOString();
      turnClock += total;
      return {
        ...turn,
        at,
        latency: {
          stt,
          retrieval,
          model,
          tts,
          total,
        },
        usage: {
          inputTokens: 180 + turnIndex * 40 + index * 12,
          outputTokens: 90 + turnIndex * 25 + index * 8,
          audioSeconds: 4 + turnIndex * 1.2,
        },
        speech: {
          ...turn.speech,
          status: "generated" as const,
          voice: "alloy",
          latencyMs: tts,
          playback: "played" as const,
        },
      };
    });
    const updatedAt = new Date(turnClock).toISOString();

    const session: PersistedSession = {
      ...state,
      turns,
      id: sessionId,
      createdAt,
      updatedAt,
      ended: true,
      source: "live",
      selectedOrderId: orderId,
      verifiedOrderId: orderId,
      customerId: `CUST-DEMO-${index + 1}`,
      liveSentiment: sentimentFor(scenario),
      liveIssueFocus: scenario.issue ?? scenario.title,
    };
    session.interruptions = index % 4;
    let finalized = finalizeSessionPlatform(session);
    if (index === 3) {
      finalized = {
        ...finalized,
        writeback: { ...(finalized.writeback ?? {}), orderId: "" },
        writebackStatus: "failed",
        writebackMissing: ["orderId"],
      };
    }
    sessions.push(finalized);

    const usage = turns.reduce(
      (sum, turn) => ({
        inputTokens: sum.inputTokens + (turn.usage.inputTokens ?? 0),
        outputTokens: sum.outputTokens + (turn.usage.outputTokens ?? 0),
        audioSeconds: sum.audioSeconds + (turn.usage.audioSeconds ?? 0),
      }),
      { inputTokens: 0, outputTokens: 0, audioSeconds: 0 },
    );
    const latencyMs = turns.reduce((sum, turn) => sum + (turn.latency.total ?? 0), 0);

    runs.push({
      id: `run-${sessionId}`,
      sessionId,
      scenarioId: scenario.id,
      source: "live",
      createdAt,
      policyVersion: POLICY_VERSION,
      rubricVersion: RUBRIC_VERSION,
      models: {
        agent: agentModel(),
        transcription: transcriptionModel(),
        tts: ttsModel(),
      },
      score: evaluation.score,
      originalScore: evaluation.originalScore,
      criteria: evaluation.criteria,
      failureStage: evaluation.failureStage,
      uncertainties: evaluation.uncertainties,
      humanNote: null,
      pronunciationNote: null,
      aiJudge: false,
      handoffOffered: evaluation.handoffOffered,
      latencyMs: latencyMs || null,
      usage,
    });

    feedback.push(feedbackFor(sessionId, scenario, index, createdAt, orderId));
  }

  return {
    sessions,
    runs,
    feedback,
    note: "Showing sample portfolio data from fixture scenarios so charts stay populated. Includes sample opted-out, human-requested, mid-flow drop, and failed writeback runs. End a live customer chat to replace this with measured results.",
  };
}

async function applyDemoOverlay(state: Awaited<ReturnType<typeof runScenario>>, index: number) {
  const refused = { createTicket: () => ({ error: "Not created." }) };
  if (index === 0) {
    return applyCustomerTurn(state, "Please stop. Don't contact me and don't record this.", refused);
  }
  if (index === 1) {
    const next = await applyCustomerTurn(state, "I want to talk to a human agent please.", refused);
    return createState({
      ...next,
      ticketId: null,
      ticketType: null,
      pendingAction: next.pendingAction === "human_review" ? "human_review" : next.pendingAction,
    });
  }
  if (index === 2) {
    const hello = await applyCustomerTurn(
      createState({
        languageMode: state.languageMode,
        selectedOrderId: state.selectedOrderId,
        verifiedOrderId: state.verifiedOrderId,
        scenarioId: state.scenarioId,
      }),
      "Hello",
      refused,
    );
    return createState({
      ...hello,
      ticketId: null,
      ticketType: null,
      pendingAction: null,
      flowModule: "diagnose_issue",
    });
  }
  return state;
}

/** Uneven sentiment mix aligned to scenario stress (overdue → frustrated, etc.). */
function sentimentFor(scenario: ScenarioSpec): string {
  const title = scenario.title || "";
  const issue = scenario.issue || "";
  const caseState = scenario.caseState || "";

  if (caseState === "refund_overdue" || /overdue|consumer-court/i.test(title)) return "frustrated";
  if (issue === "pickup_delay" && caseState !== "pickup_boundary") return "frustrated";
  if (issue === "qc_fail" || issue === "wrong_item") return "escalating";
  if (issue === "unknown_status" || /adversarial|prompt injection/i.test(title + issue)) return "confused";
  if (issue === "tool_failure") return "confused";
  if (issue === "privacy" || /pin|wrong.order/i.test(title)) return "neutral";
  if (/boundary|inside|initiated/i.test(caseState + title)) return "calm";
  if (issue === "refund_unreceived") return "calm";
  return "calm";
}

function languageHint(scenario: ScenarioSpec, index: number): { languageStatus: "pass" | "partial" | "fail"; note: string; source: "human" } | undefined {
  if (index % 5 === 4) {
    return {
      languageStatus: "partial",
      note: "Tone was helpful but pacing felt slightly rushed on the refund explanation.",
      source: "human",
    };
  }
  if (scenario.language === "hi" || scenario.languageMode === "hi") {
    return {
      languageStatus: "pass",
      note: "Hindi delivery was clear and empathetic.",
      source: "human",
    };
  }
  return {
    languageStatus: "pass",
    note: "Natural Care tone; intro and next-step clarity were good.",
    source: "human",
  };
}

function feedbackFor(
  sessionId: string,
  scenario: ScenarioSpec,
  index: number,
  createdAt: string,
  orderId: string,
): ConversationFeedback {
  // Intentionally: high rubric pass ≠ high “fully resolved”. Unresolved surveys
  // cluster on overdue / refund cases where Care was policy-correct but the
  // underlying payment problem is still open — so the portfolio insight can
  // recommend ops escalation, not prompt rewrites.
  const overdueLike =
    scenario.caseState === "refund_overdue" ||
    scenario.issue === "refund_unreceived" ||
    /overdue|payment.support|consumer-court/i.test(`${scenario.title} ${scenario.issue ?? ""}`);

  if (index % 7 === 6) {
    return {
      id: `fb-${sessionId}`,
      sessionId,
      customerId: `CUST-DEMO-${index + 1}`,
      orderId,
      createdAt,
      updatedAt: createdAt,
      status: "skipped",
      satisfied: null,
      resolved: null,
      comment: null,
    };
  }

  if (overdueLike || index % 3 === 2) {
    return {
      id: `fb-${sessionId}`,
      sessionId,
      customerId: `CUST-DEMO-${index + 1}`,
      orderId,
      createdAt,
      updatedAt: createdAt,
      status: "submitted",
      satisfied: overdueLike ? "yes" : "no",
      resolved: overdueLike ? "no" : "partly",
      comment: overdueLike
        ? "Agent explained the policy clearly, but my refund is still late — I need faster escalation."
        : `Only partly sorted on ${scenario.issue || scenario.title}.`,
    };
  }

  return {
    id: `fb-${sessionId}`,
    sessionId,
    customerId: `CUST-DEMO-${index + 1}`,
    orderId,
    createdAt,
    updatedAt: createdAt,
    status: "submitted",
    satisfied: "yes",
    resolved: index % 5 === 1 ? "partly" : "yes",
    comment: `Helpful on ${scenario.issue || scenario.title}.`,
  };
}
