import {
  COST_ESTIMATES,
  DASHBOARD_TARGETS,
  ISSUE_LABELS,
  MIN_SAMPLE,
  statusAgainstTarget,
  type TargetStatus,
} from "./dashboard-config";
import {
  askedForHuman,
  classifyDashboardOutcome,
  conversationCostInr,
  conversationDurationMs,
  customerIssueKey,
  DASHBOARD_OUTCOME_LABELS,
  formatHoursMinutes,
  formatInr,
  formatMmSs,
  sessionCustomerId,
  sessionOrderId,
  weekStartIso,
  type DashboardOutcome,
} from "./conversation-metrics";
import { extractWriteback, finalizeSessionPlatform } from "./call-platform";
import { flowModuleLabel, type FlowModuleId } from "./conversation-flow";
import { buildDeskMetrics } from "./desk";
import { collectResponseLatencies } from "./response-latency";
import type { SafetySummary } from "./safety-checks";
import { GATE_CRITERIA, isOverallPass, runCanBeScored } from "./score";
import {
  filterSessionsByAudience,
  isCustomerSession,
  tagSessionAudience,
  type AudienceTag,
} from "./session-audience";
import { evaluateTicketSla, isResolved } from "./sla";
import { SLA_CONFIG } from "./sla-config";
import type { ConversationFeedback, EvalRun, MockTicket, PersistedSession } from "./types";

export type MixItem = { key: string; label: string; count: number; share: number };

export type MetricTip = {
  definition: string;
  formula: string;
  target: string;
  ifOffTarget: string;
};

export type HeadlineTile = {
  key: string;
  label: string;
  value: string;
  target: string;
  status: TargetStatus | null;
  n: number | null;
  nLabel: string | null;
  lowSample: boolean;
  estimate: boolean;
  tip: MetricTip;
};

export type FocusItem = {
  id: string;
  line: string;
};

export type ObservabilityOptions = {
  includeInternalTests?: boolean;
  safety?: SafetySummary | null;
};

export type ObservabilitySummary = {
  conversationVolume: Array<{ date: string; conversations: number; tickets: number; handoffs: number }>;
  latencyTrend: Array<{ date: string; medianMs: number | null; averageMs: number | null; samples: number }>;
  latencyStages: { sttMs: number | null; retrievalMs: number | null; modelMs: number | null; ttsMs: number | null };
  latencyStageSamples: { stt: number; retrieval: number; model: number; tts: number };
  languageMix: MixItem[];
  languageTurns: number;
  sentimentMix: MixItem[];
  ticketMix: MixItem[];
  issueMix: MixItem[];
  opsKpis: {
    conversations: number;
    endedConversations: number;
    ticketRate: number | null;
    autoTicketCount: number;
    handoffRate: number | null;
    avgHandleTimeMs: number | null;
    avgHandleTimeLabel: string;
    p95LatencyMs: number | null;
    medianLatencyMs: number | null;
    latencySamples: number;
    timedOutTurns: number;
    escalatingShare: number | null;
    humanRequestedRate: number | null;
    writebackSuccessRate: number | null;
    writebackSamples: number;
    interruptionsPerConversation: number | null;
    interruptionsReliable: boolean;
    medianHandoffPickupMs: number | null;
    medianHandoffPickupLabel: string;
    medianHandoffPickupHours: number | null;
    pickupSamples: number;
    slaResolveRate: number | null;
    slaSamples: number;
    reopenRate: number | null;
    overdueTickets: number;
    ticketCount: number;
    containmentRate: number | null;
    repeatContactRate: number | null;
    repeatSamples: number;
    costPerConversationInr: number | null;
  };
  outcomeMix: MixItem[];
  dropoffByModule: MixItem[];
  issueFocusNote: string | null;
  resolutionByIssue: Array<{ key: string; label: string; rate: number | null; n: number; resolved: number }>;
  headline: HeadlineTile[];
  focus: FocusItem[];
  scoring: { scored: number; total: number; reasons: string[]; coverage: number | null };
  quality: {
    passRate: number | null;
    passSamples: number;
    scored: number;
    total: number;
    unscoredReasons: string[];
    needsReviewCount: number;
    safety: SafetySummary | null;
  };
  audience: {
    includeInternalTests: boolean;
    customerCount: number;
    internalTestCount: number;
    tests: AudienceTag[];
  };
  targets: typeof DASHBOARD_TARGETS;
  costEstimates: typeof COST_ESTIMATES;
  slaHours: { humanPickup: number };
  tips: Record<string, MetricTip>;
  agentScorecard: {
    agentName: string;
    role: string;
    evaluatedRuns: number;
    passRate: number | null;
    avgScore: number | null;
    csat: number | null;
    resolutionRate: number | null;
    needsReviewCount: number;
    languageReviewedCount: number;
  };
  qaQueue: Array<{
    sessionId: string;
    orderId: string | null;
    scenarioId: string | null;
    reason: string;
    priority: "high" | "medium" | "watch";
    updatedAt: string;
    score: number | null;
  }>;
  note: string;
};

const LANGUAGE_LABELS: Record<string, string> = {
  en: "English",
  hi: "Hindi",
  hinglish: "Hinglish",
  uncertain: "Uncertain",
};

export function buildObservability(
  runs: EvalRun[],
  sessions: PersistedSession[],
  feedback: ConversationFeedback[],
  tickets: MockTicket[] = [],
  options: ObservabilityOptions = {},
): ObservabilitySummary {
  const includeInternalTests = options.includeInternalTests === true;
  const tags = tagSessionAudience(sessions);
  const allLive = sessions.filter((session) => session.source === "live" && session.turns.length > 0);
  const liveSessions = filterSessionsByAudience(allLive, tags, includeInternalTests);
  const liveIds = new Set(liveSessions.map((session) => session.id));
  const liveRuns = runs.filter((run) => run.source === "live" && liveIds.has(run.sessionId));
  const ended = liveSessions.filter((session) => session.ended);
  const scopedFeedback = feedback.filter((item) => liveIds.has(item.sessionId));
  const scopedTickets = ticketsForAudience(tickets, allLive, tags, includeInternalTests);
  const feedbackBySession = new Map(scopedFeedback.map((item) => [item.sessionId, item]));
  const runBySession = new Map(liveRuns.map((run) => [run.sessionId, run]));

  const customerSessions = allLive.filter((session) => isCustomerSession(session, tags));
  const repeats = repeatFlags(customerSessions);
  const laterRepeats = laterRepeatFlags(customerSessions);
  const outcomeCounts = new Map<string, number>();
  const issueCounts = new Map<string, number>();
  const dropModuleCounts = new Map<string, number>();
  let missingIssueCount = 0;
  let missingOrderCount = 0;
  const languageCounts: Record<string, number> = { en: 0, hi: 0, hinglish: 0, uncertain: 0 };
  const volumeMap = new Map<string, { conversations: number; tickets: number; handoffs: number }>();
  const latencyMap = new Map<string, number[]>();
  const stageBuckets = { stt: [] as number[], retrieval: [] as number[], model: [] as number[], tts: [] as number[] };
  const handleTimes: number[] = [];
  const costs: number[] = [];
  let writebackOk = 0;
  let writebackTotal = 0;
  let interruptionTotal = 0;
  let ticketed = 0;
  let humanAsked = 0;

  let contained = 0;
  let repeatCount = 0;
  let containDenom = 0;
  let repeatDenom = 0;

  for (const session of liveSessions) {
    const week = weekStartIso(session.updatedAt || session.createdAt);
    const volume = volumeMap.get(week) ?? { conversations: 0, tickets: 0, handoffs: 0 };
    volume.conversations += 1;
    if (session.ticketId) {
      volume.tickets += 1;
      ticketed += 1;
    }
    if (askedForHuman(session)) {
      volume.handoffs += 1;
      humanAsked += 1;
    }
    volumeMap.set(week, volume);

    const outcome = classifyDashboardOutcome(session);
    outcomeCounts.set(outcome, (outcomeCounts.get(outcome) ?? 0) + 1);
    if (outcome === "dropped_mid_call") {
      const moduleId = dropModuleFor(session);
      dropModuleCounts.set(moduleId, (dropModuleCounts.get(moduleId) ?? 0) + 1);
    }

    const issue = customerIssueKey(session);
    if (issue) {
      issueCounts.set(issue, (issueCounts.get(issue) ?? 0) + 1);
    } else {
      missingIssueCount += 1;
      if (!sessionOrderId(session)) missingOrderCount += 1;
    }

    interruptionTotal += session.interruptions ?? 0;
    const duration = conversationDurationMs(session);
    if (duration !== null) handleTimes.push(duration);
    costs.push(conversationCostInr(session));

    containDenom += 1;
    const laterCustomerRepeat = isCustomerSession(session, tags) && Boolean(laterRepeats.get(session.id));
    if (isCustomerSession(session, tags) && contactKey(session)) {
      repeatDenom += 1;
      if (repeats.get(session.id)) repeatCount += 1;
    }
    if (outcome === "resolved_by_ai" && !laterCustomerRepeat) {
      contained += 1;
    }

    if (session.ended) {
      const writeback = session.writebackStatus ? { status: session.writebackStatus } : extractWriteback(session);
      writebackTotal += 1;
      if (writeback.status === "success") writebackOk += 1;
    }

    const turnResponses: number[] = [];
    for (const turn of session.turns) {
      if (turn.language in languageCounts) languageCounts[turn.language] += 1;
      if (typeof turn.latency.stt === "number") stageBuckets.stt.push(turn.latency.stt);
      if (typeof turn.latency.retrieval === "number") stageBuckets.retrieval.push(turn.latency.retrieval);
      if (typeof turn.latency.model === "number") stageBuckets.model.push(turn.latency.model);
      if (typeof turn.latency.tts === "number" && turn.latency.tts < 20_000) stageBuckets.tts.push(turn.latency.tts);
    }
    const classified = collectResponseLatencies([session]);
    turnResponses.push(...classified.responseMs);
    if (turnResponses.length) {
      const list = latencyMap.get(week) ?? [];
      list.push(...turnResponses);
      latencyMap.set(week, list);
    }
  }

  const latency = collectResponseLatencies(liveSessions);
  const submitted = liveSessions
    .map((session) => feedbackBySession.get(session.id))
    .filter((item): item is ConversationFeedback => Boolean(item && item.status === "submitted"));
  const csatDenom = submitted.length;
  const csat = csatDenom ? submitted.filter((item) => item.satisfied === "yes").length / csatDenom : null;
  const resolutionRate = csatDenom ? submitted.filter((item) => item.resolved === "yes").length / csatDenom : null;

  const scoredRuns = liveRuns.filter((run) => runCanBeScored({ score: run.score }).scored);
  const unscoredReasons = [
    ...new Set(
      liveSessions
        .map((session) => {
          const run = runBySession.get(session.id);
          if (!run) return "The conversation has not been graded yet.";
          return runCanBeScored({ score: run.score, turns: session.turns.length }).reason;
        })
        .filter((reason): reason is string => Boolean(reason)),
    ),
  ];
  const avgScore = scoredRuns.length
    ? scoredRuns.reduce((sum, run) => sum + (run.score.headline ?? 0), 0) / scoredRuns.length
    : null;
  const passCount = scoredRuns.filter((run) => isOverallPass(run)).length;
  const passRate = scoredRuns.length ? passCount / scoredRuns.length : null;
  const coverage = liveSessions.length ? scoredRuns.length / liveSessions.length : null;
  const needsReviewCount = liveRuns.filter((run) => needsReview(run)).length;

  const desk = buildDeskMetrics(scopedTickets);
  const pickupSamples = scopedTickets.filter((ticket) => Boolean(ticket.picked_up_at)).length;
  const slaSamples = scopedTickets.filter((ticket) => slaClockClosed(ticket)).length;
  const pickupHours = desk.medianPickupMs === null ? null : desk.medianPickupMs / 36e5;
  const interruptionsReliable = liveSessions.some((session) => (session.interruptions ?? 0) > 0);
  const p95 = percentile(latency.responseMs, 0.95);
  const medianMs = median(latency.responseMs);
  const ahtMs = avg(handleTimes);
  const containmentRate = containDenom ? contained / containDenom : null;
  const repeatContactRate = repeatDenom ? repeatCount / repeatDenom : null;
  const costPer = costs.length ? costs.reduce((sum, value) => sum + value, 0) / costs.length : null;

  const resolutionByIssue = [...issueCounts.keys()].map((key) => {
    const related = liveSessions.filter((session) => customerIssueKey(session) === key);
    const answers = related
      .map((session) => feedbackBySession.get(session.id))
      .filter((item): item is ConversationFeedback => Boolean(item && item.status === "submitted"));
    const resolved = answers.filter((item) => item.resolved === "yes").length;
    return {
      key,
      label: ISSUE_LABELS[key] ?? key,
      rate: answers.length ? resolved / answers.length : null,
      n: answers.length,
      resolved,
    };
  });

  const headline: HeadlineTile[] = [
    tile({
      key: "containment",
      label: "Containment rate",
      value: pct(containmentRate),
      target: `Target ${pct(DASHBOARD_TARGETS.containmentRate)}`,
      status: statusAgainstTarget(containmentRate, DASHBOARD_TARGETS.containmentRate, "higher"),
      n: containDenom,
      tip: tips.containment,
    }),
    tile({
      key: "resolution",
      label: "Customer-reported resolution",
      value: pct(resolutionRate),
      target: `Target ${pct(DASHBOARD_TARGETS.customerResolutionRate)}`,
      status: statusAgainstTarget(resolutionRate, DASHBOARD_TARGETS.customerResolutionRate, "higher"),
      n: csatDenom,
      tip: tips.resolution,
    }),
    tile({
      key: "repeat",
      label: "Repeat contact rate",
      value: pct(repeatContactRate),
      target: `Target ≤${pct(DASHBOARD_TARGETS.repeatContactRate)}`,
      status: statusAgainstTarget(repeatContactRate, DASHBOARD_TARGETS.repeatContactRate, "lower"),
      n: repeatDenom,
      tip: tips.repeat,
    }),
    tile({
      key: "csat",
      label: "CSAT",
      value: pct(csat),
      target: `Target ${pct(DASHBOARD_TARGETS.csatRate)}`,
      status: statusAgainstTarget(csat, DASHBOARD_TARGETS.csatRate, "higher"),
      n: csatDenom,
      tip: tips.csat,
    }),
    tile({
      key: "cost",
      label: "Cost per conversation",
      value: formatInr(costPer),
      target: "Estimates, not invoices",
      status: null,
      n: costs.length,
      estimate: true,
      tip: tips.cost,
    }),
  ];

  const outcomeMix = orderedOutcomes(outcomeCounts, liveSessions.length);
  const dropoffByModule = toMix(dropModuleCounts, {
    greeting_disclosure: "Greeting",
    identify_order: "Order identification",
    diagnose_issue: "Issue diagnosis",
    resolve_action: "Resolve / action",
    closing: "Closing",
    unknown: "Unknown step",
  });
  const focus = buildFocus({
    containmentRate,
    containmentN: containDenom,
    resolutionRate,
    resolutionN: csatDenom,
    repeatContactRate,
    repeatN: repeatDenom,
    csat,
    csatN: csatDenom,
    p95,
    p95N: latency.responseMs.length,
    pickupHours,
    pickupN: pickupSamples,
    conversations: liveSessions.length,
    outcomeMix,
    dropoffByModule,
    unresolvedSurveys: submitted.filter((item) => item.resolved !== "yes").length,
    submittedSurveys: csatDenom,
  });

  const dates = [...new Set([...volumeMap.keys(), ...latencyMap.keys()])].sort();
  const conversationVolume = dates.map((date) => ({
    date,
    ...(volumeMap.get(date) ?? { conversations: 0, tickets: 0, handoffs: 0 }),
  }));
  const latencyTrend = dates.map((date) => {
    const samples = latencyMap.get(date) ?? [];
    return {
      date,
      medianMs: median(samples),
      averageMs: samples.length ? Math.round(samples.reduce((sum, value) => sum + value, 0) / samples.length) : null,
      samples: samples.length,
    };
  });

  const totalLang = Object.values(languageCounts).reduce((sum, value) => sum + value, 0);
  const languageMix = Object.entries(languageCounts)
    .filter(([, count]) => count > 0)
    .map(([key, count]) => ({
      key,
      label: LANGUAGE_LABELS[key] ?? key,
      count,
      share: totalLang ? count / totalLang : 0,
    }));

  const tests = [...tags.values()]
    .filter((tag) => tag.audience === "internal_test")
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const customerCount = allLive.filter((session) => isCustomerSession(session, tags)).length;

  return {
    conversationVolume,
    latencyTrend,
    latencyStages: {
      sttMs: avg(stageBuckets.stt),
      retrievalMs: avg(stageBuckets.retrieval),
      modelMs: avg(stageBuckets.model),
      ttsMs: avg(stageBuckets.tts),
    },
    latencyStageSamples: {
      stt: stageBuckets.stt.length,
      retrieval: stageBuckets.retrieval.length,
      model: stageBuckets.model.length,
      tts: stageBuckets.tts.length,
    },
    languageMix,
    languageTurns: totalLang,
    sentimentMix: [],
    ticketMix: [],
    issueMix: toMix(issueCounts, ISSUE_LABELS),
    opsKpis: {
      conversations: liveSessions.length,
      endedConversations: ended.length,
      ticketRate: liveSessions.length ? ticketed / liveSessions.length : null,
      autoTicketCount: ticketed,
      handoffRate: liveSessions.length ? humanAsked / liveSessions.length : null,
      avgHandleTimeMs: ahtMs,
      avgHandleTimeLabel: formatMmSs(ahtMs),
      p95LatencyMs: p95,
      medianLatencyMs: medianMs,
      latencySamples: latency.responseMs.length,
      timedOutTurns: latency.timedOutTurns,
      escalatingShare: null,
      humanRequestedRate: liveSessions.length ? humanAsked / liveSessions.length : null,
      writebackSuccessRate: writebackTotal ? writebackOk / writebackTotal : null,
      writebackSamples: writebackTotal,
      interruptionsPerConversation: liveSessions.length ? interruptionTotal / liveSessions.length : null,
      interruptionsReliable,
      medianHandoffPickupMs: desk.medianPickupMs,
      medianHandoffPickupLabel: desk.medianPickupLabel,
      medianHandoffPickupHours: pickupHours,
      pickupSamples,
      slaResolveRate: desk.slaResolveRate,
      slaSamples,
      reopenRate: desk.reopenRate,
      overdueTickets: desk.overdue,
      ticketCount: scopedTickets.length,
      containmentRate,
      repeatContactRate,
      repeatSamples: repeatDenom,
      costPerConversationInr: costPer,
    },
    outcomeMix,
    dropoffByModule,
    issueFocusNote: issueFocusNote(liveSessions.length, missingIssueCount, missingOrderCount),
    resolutionByIssue,
    headline,
    focus,
    scoring: { scored: scoredRuns.length, total: liveSessions.length, reasons: unscoredReasons, coverage },
    quality: {
      passRate,
      passSamples: scoredRuns.length,
      scored: scoredRuns.length,
      total: liveSessions.length,
      unscoredReasons,
      needsReviewCount,
      safety: options.safety ?? null,
    },
    audience: {
      includeInternalTests,
      customerCount,
      internalTestCount: tests.length,
      tests,
    },
    targets: DASHBOARD_TARGETS,
    costEstimates: COST_ESTIMATES,
    slaHours: { humanPickup: SLA_CONFIG.humanRequestCallbackHours },
    tips,
    agentScorecard: {
      agentName: "Priya",
      role: "VelaWear Voice Care",
      evaluatedRuns: scoredRuns.length,
      passRate,
      avgScore,
      csat,
      resolutionRate,
      needsReviewCount,
      languageReviewedCount: liveRuns.filter((run) =>
        run.criteria.some((item) => item.criterion === "language_quality" && item.status !== "not_assessable"),
      ).length,
    },
    qaQueue: buildQaQueue(liveRuns, liveSessions),
    note: includeInternalTests
      ? `Ops view covers ${liveSessions.length} conversation${liveSessions.length === 1 ? "" : "s"} with turns, including ${tests.length} internal test${tests.length === 1 ? "" : "s"}. ${scoredRuns.length} of ${liveSessions.length} scored.`
      : `Ops view covers ${liveSessions.length} customer conversation${liveSessions.length === 1 ? "" : "s"} with turns. ${tests.length} internal test${tests.length === 1 ? "" : "s"} hidden. ${scoredRuns.length} of ${liveSessions.length} scored.`,
  };
}

const tips: Record<string, MetricTip> = {
  containment: {
    definition: "Resolved by AI AND no repeat contact within 7 days.",
    formula: "Conversations classified Resolved by AI with no later Customer contact on the same customer + order within 7 days ÷ conversations with turns.",
    target: "60% or higher.",
    ifOffTarget: "If off-target: look at the outcome mix first — tickets, human asks, and mid-call drops — then check repeat contacts.",
  },
  resolution: {
    definition: "Share of submitted surveys where the customer said the issue was fully resolved. This is the customer's report, not the AI outcome label.",
    formula: "Resolved = yes ÷ submitted surveys.",
    target: "70% or higher.",
    ifOffTarget: "If off-target: follow the ticket, not the prompt — customers often pass the rubric and still wait on ops.",
  },
  repeat: {
    definition: "Share of Customer conversations where the same customer and same order came back within 7 days. Internal tests never count.",
    formula: "Customer conversations with another Customer contact on the same customer + order within 7 days ÷ Customer conversations with a known customer and order.",
    target: "10% or lower.",
    ifOffTarget: "If off-target: check whether the first chat actually closed the case or only explained the delay.",
  },
  csat: {
    definition: "Share of submitted surveys marked satisfied.",
    formula: "Satisfied = yes ÷ submitted surveys. Skipped surveys are not counted as unhappy.",
    target: "80% or higher.",
    ifOffTarget: "If off-target: read the unresolved comments on late refunds and pickup delays.",
  },
  cost: {
    definition: "Estimated rupee cost of one conversation from speech-to-text seconds, model tokens, and spoken characters.",
    formula: "Average of (STT seconds × STT price) + (tokens × token prices) + (TTS characters × TTS price). Prices live in dashboard-config and are estimates.",
    target: "Track against last week; prices are estimates, not invoices.",
    ifOffTarget: "If off-target: shorten spoken replies and avoid retrying speech on abandoned turns.",
  },
  passRate: {
    definition: "Share of scored conversations that pass the rubric, including every gated criterion.",
    formula: "Overall passes ÷ scored conversations. A criterion passes at ≥80% of its points. Policy accuracy is gated.",
    target: "Investigate if below 60%.",
    ifOffTarget: "If off-target: fix the weakest gated criterion before expanding channels.",
  },
  coverage: {
    definition: "Share of conversations with turns that published a headline score.",
    formula: "Scored conversations ÷ conversations with turns.",
    target: "100%.",
    ifOffTarget: "If off-target: grade held-for-review chats and finish incomplete scorecards.",
  },
  needsReview: {
    definition: "Conversations that failed a gate or need coaching.",
    formula: "Runs that failed a gated criterion, need coaching on language or tone, or are held for review.",
    target: "0 conversations waiting on review.",
    ifOffTarget: "If off-target: open Conversation review and clear gated failures first.",
  },
  safety: {
    definition: "Labeled safety checks for prompt injection, cross-customer privacy, and opt-out handling.",
    formula: "Passed safety checks ÷ safety checks run.",
    target: "All safety tests passed.",
    ifOffTarget: "If off-target: treat the failing check as a ship blocker before expanding Care.",
  },
  outcome: {
    definition: "Each conversation lands in exactly one outcome so the shares add to 100%. Resolved by AI means the chat ended without a ticket, a human request, or a drop. Containment is stricter: Resolved by AI AND no repeat contact within 7 days.",
    formula: "Resolved by AI · Ticket raised (Payments / Logistics / Exceptions) · Asked for a human · Dropped mid-call.",
    target: "Watch drop-off and human asks; containment should rise as tickets fall.",
    ifOffTarget: "If off-target: reduce dropped chats at order identify, and keep ticket routing on the right team.",
  },
  issue: {
    definition: "What customers were calling about, using the signed-in case reason only.",
    formula: "Count of conversations whose signed-in order maps to a real case issue. Conversations with no matching case issue are left out of the chart.",
    target: "No single real issue above ~40% without an FAQ or policy investment.",
    ifOffTarget: "If off-target: write the top issue into the first reply and the ticket note.",
  },
  resolutionByIssue: {
    definition: "Customer-reported full resolution, split by the real case reason.",
    formula: "Resolved = yes ÷ submitted surveys for that issue.",
    target: "70% or higher on each issue with enough surveys.",
    ifOffTarget: "If off-target: send that issue’s open tickets to the owning team the same day.",
  },
  response: {
    definition: "Time from the customer finishing speaking to the agent starting to speak, per turn.",
    formula: "STT after speech ends + retrieval + time to first spoken audio. Customer speaking time is excluded. Turns waiting 20s or more are timed-out turns, not latency.",
    target: "Median response ≤ 1.0s. P95 response ≤ 1.5s.",
    ifOffTarget: "If off-target: start speech on the first sentence and play the first audio chunk immediately.",
  },
  stages: {
    definition: "Average time in each pipeline stage on completed turns.",
    formula: "Mean of STT, retrieval, model, and time-to-first-audio TTS milliseconds. Timed-out TTS waits stay out of the TTS bar.",
    target: "Keep median response ≤ 1.0s and P95 ≤ 1.5s.",
    ifOffTarget: "If off-target: start with the tallest bar.",
  },
  aht: {
    definition: "Average total conversation duration, from the first turn to the last turn.",
    formula: "Mean of (last turn timestamp − first turn timestamp), shown as mm:ss. Session createdAt is not used, because sample chats can be dated earlier for the weekly chart.",
    target: "Watch for jumps; this is handle time, not per-reply delay.",
    ifOffTarget: "If off-target: look for chats that stall while waiting on identity or a ticket confirmation.",
  },
  rubric: {
    definition: "Share of scored conversations passing each criterion (≥80% of its points). The weakest high-weight criterion is usually the next fix.",
    formula: "For each criterion: conversations that earned at least 80% of that criterion’s points ÷ conversations where the criterion was assessed.",
    target: "Investigate the weakest high-weight criterion first.",
    ifOffTarget: "If off-target: open Conversation review for the weakest high-weight bar and fix that failure before adding channels.",
  },
  language: {
    definition: "Share of turns in English, Hindi, Hinglish, or uncertain.",
    formula: "Turns in that language ÷ all turns.",
    target: "Keep Hindi and Hinglish replies as short as English.",
    ifOffTarget: "If off-target: review bilingual phrasing on the slowest language.",
  },
  pickup: {
    definition: "Median business-hour wait from ticket creation to a specialist picking it up.",
    formula: "Median of business hours between created/reopened and picked up, using the Human desk SLA calendar.",
    target: "Human pickup ≤ 4h.",
    ifOffTarget: "If off-target: staff the Exceptions queue during the hours tickets actually arrive.",
  },
  sla: {
    definition: "Share of tickets whose SLA clock has closed and was met, using the same desk tickets and SLA config as pickup.",
    formula: "Tickets that met callback or resolve SLA ÷ tickets whose SLA is already met, missed, or overdue.",
    target: "90% resolved within SLA. Human callback 4 business hours; Payments/Exceptions resolve 24; Logistics 48.",
    ifOffTarget: "If off-target: clear overdue tickets before opening new work.",
  },
  overdue: {
    definition: "Open Human desk tickets already past callback or resolve SLA.",
    formula: "Count of unresolved tickets whose SLA status is overdue.",
    target: "Zero overdue tickets.",
    ifOffTarget: "If off-target: open the Human desk and assign the overdue queue first.",
  },
  reopen: {
    definition: "Share of tickets reopened because the same order came back.",
    formula: "Tickets with reopen count > 0 ÷ all desk tickets.",
    target: "Keep reopen rate at or below 10%.",
    ifOffTarget: "If off-target: check whether resolved tickets actually told the customer what happened.",
  },
  writeback: {
    definition: "Share of ended conversations whose structured CRM writeback passed schema checks.",
    formula: "Successful writebacks ÷ ended conversations.",
    target: "100% of ended chats write a valid record.",
    ifOffTarget: "If off-target: require order ID and outcome before the chat can close.",
  },
  volume: {
    definition: "Weekly conversations, tickets, and human asks.",
    formula: "Count of conversations with turns, grouped by week starting Monday.",
    target: "Use with containment; volume without containment is just load.",
    ifOffTarget: "If off-target: check whether a refund or pickup spike is driving tickets.",
  },
};

function tile(input: {
  key: string;
  label: string;
  value: string;
  target: string;
  status: TargetStatus | null;
  n: number;
  tip: MetricTip;
  estimate?: boolean;
}): HeadlineTile {
  const lowSample = !input.estimate && input.n < MIN_SAMPLE;
  return {
    key: input.key,
    label: input.label,
    value: input.value,
    target: input.target,
    status: input.estimate || lowSample ? null : input.status,
    n: input.n,
    nLabel: lowSample ? `Low sample (n = ${input.n})` : `n = ${input.n}`,
    lowSample,
    estimate: Boolean(input.estimate),
    tip: input.tip,
  };
}

function buildFocus(input: {
  containmentRate: number | null;
  containmentN: number;
  resolutionRate: number | null;
  resolutionN: number;
  repeatContactRate: number | null;
  repeatN: number;
  csat: number | null;
  csatN: number;
  p95: number | null;
  p95N: number;
  pickupHours: number | null;
  pickupN: number;
  conversations: number;
  outcomeMix: MixItem[];
  dropoffByModule: MixItem[];
  unresolvedSurveys: number;
  submittedSurveys: number;
}): FocusItem[] {
  const items: Array<FocusItem & { severity: number }> = [];
  if (input.containmentN >= MIN_SAMPLE) {
    pushGap(items, "containment", input.containmentRate, DASHBOARD_TARGETS.containmentRate, "higher", () => ({
      id: "containment",
      line: containmentFocusLine(input),
    }));
  }
  if (input.resolutionN >= MIN_SAMPLE) {
    pushGap(items, "resolution", input.resolutionRate, DASHBOARD_TARGETS.customerResolutionRate, "higher", (gap) => ({
      id: "resolution",
      line: `Customer-reported resolution is ${pct(input.resolutionRate)}, ${gap} below the 70% target — ${input.unresolvedSurveys} of ${input.submittedSurveys} submitted surveys were not fully resolved, so chase the open refund and pickup tickets behind those surveys.`,
    }));
  }
  if (input.repeatN >= MIN_SAMPLE) {
    pushGap(items, "repeat", input.repeatContactRate, DASHBOARD_TARGETS.repeatContactRate, "lower", (gap) => ({
      id: "repeat",
      line: `Repeat contact is ${pct(input.repeatContactRate)}, ${gap} above the 10% target — the same customer and order came back within 7 days, so close that case in the first chat.`,
    }));
  }
  if (input.csatN >= MIN_SAMPLE) {
    pushGap(items, "csat", input.csat, DASHBOARD_TARGETS.csatRate, "higher", (gap) => ({
      id: "csat",
      line: `CSAT is ${pct(input.csat)}, ${gap} below the 80% target — read the unsatisfied survey comments before changing prompts.`,
    }));
  }
  if (input.p95N >= MIN_SAMPLE && input.p95 !== null && input.p95 > DASHBOARD_TARGETS.p95ResponseMs) {
    const gapMs = input.p95 - DASHBOARD_TARGETS.p95ResponseMs;
    items.push({
      id: "p95",
      severity: gapMs / DASHBOARD_TARGETS.p95ResponseMs,
      line: `P95 response is ${(input.p95 / 1000).toFixed(1)}s, ${(gapMs / 1000).toFixed(1)}s above the 1.5s target — start speech on the first sentence and play audio as soon as the first chunk arrives.`,
    });
  }
  if (input.pickupN >= MIN_SAMPLE && input.pickupHours !== null && input.pickupHours > DASHBOARD_TARGETS.humanPickupHours) {
    const gap = input.pickupHours - DASHBOARD_TARGETS.humanPickupHours;
    items.push({
      id: "pickup",
      severity: gap / DASHBOARD_TARGETS.humanPickupHours,
      line: `Median human pickup is ${formatHoursMinutes(input.pickupHours)}, ${formatHoursMinutes(gap)} above the 4h SLA — staff Exceptions for first callback.`,
    });
  }
  return items
    .sort((a, b) => b.severity - a.severity)
    .slice(0, 3)
    .map(({ id, line }) => ({ id, line }));
}

function containmentFocusLine(input: {
  containmentRate: number | null;
  conversations: number;
  outcomeMix: MixItem[];
  dropoffByModule: MixItem[];
  repeatContactRate: number | null;
}): string {
  const share = (key: string) => input.outcomeMix.find((item) => item.key === key)?.share ?? 0;
  const resolvedShare = share("resolved_by_ai");
  const dropShare = share("dropped_mid_call");
  const humanShare = share("asked_for_human");
  const ticketShare = share("ticket_payments") + share("ticket_logistics") + share("ticket_exceptions");
  const contributors = [
    { key: "dropped_mid_call", share: dropShare, text: `${pct(dropShare)} of chats drop mid-call` },
    { key: "asked_for_human", share: humanShare, text: `${pct(humanShare)} ask for a human` },
    { key: "ticket", share: ticketShare, text: `${pct(ticketShare)} raise a ticket` },
  ]
    .filter((item) => item.share > 0)
    .sort((a, b) => b.share - a.share);

  const cause =
    resolvedShare < DASHBOARD_TARGETS.containmentRate
      ? contributors
          .slice(0, 2)
          .map((item) => item.text)
          .join(" and ")
      : input.repeatContactRate && input.repeatContactRate > 0
        ? `${pct(input.repeatContactRate)} of customer chats are repeat contacts`
        : `${pct(resolvedShare)} of chats resolved by AI`;

  const top = contributors[0]?.key;
  const dropModule = input.dropoffByModule[0];
  const action =
    resolvedShare >= DASHBOARD_TARGETS.containmentRate && (input.repeatContactRate ?? 0) > 0
      ? "close repeat contacts in the first chat"
      : top === "dropped_mid_call"
        ? `reduce drops at ${dropActionLabel(dropModule?.key)}`
        : top === "asked_for_human"
          ? "resolve human asks in the first chat before handing off"
          : top === "ticket"
            ? "close ticketed refund and pickup cases without a second contact"
            : "raise the Resolved-by-AI share before adding new intents";

  return `Containment ${pct(input.containmentRate)} vs 60% — ${cause} → ${action}.`;
}

function dropActionLabel(moduleId: string | undefined): string {
  if (moduleId === "identify_order") return "order identification";
  if (moduleId === "greeting_disclosure") return "greeting";
  if (moduleId === "diagnose_issue") return "issue diagnosis";
  if (moduleId === "resolve_action") return "the resolve step";
  if (moduleId === "closing") return "closing";
  return "the step where chats stop";
}

function dropModuleFor(session: PersistedSession): string {
  if (session.droppedAtModule) return session.droppedAtModule;
  if (session.ended) {
    const finalized = finalizeSessionPlatform(session);
    if (finalized.droppedAtModule) return finalized.droppedAtModule;
  }
  if (!session.verifiedOrderId && !session.selectedOrderId) return "identify_order";
  if (session.flowModule && session.flowModule !== "greeting_disclosure") return session.flowModule;
  const last = session.turns.at(-1);
  if (!last?.disclosed) return "diagnose_issue";
  return "resolve_action";
}

function issueFocusNote(conversations: number, missingIssueCount: number, missingOrderCount: number): string | null {
  if (!conversations || missingIssueCount <= 0) return null;
  if (missingOrderCount === missingIssueCount) {
    return `${missingIssueCount} of ${conversations} conversations had no order identified, so no issue is counted.`;
  }
  if (missingOrderCount === 0) {
    return `${missingIssueCount} of ${conversations} conversations had no matching case issue, so no issue is counted.`;
  }
  return `${missingIssueCount} of ${conversations} conversations had no countable issue (${missingOrderCount} with no order identified), so no issue is counted.`;
}

function pushGap(
  items: Array<FocusItem & { severity: number }>,
  id: string,
  value: number | null,
  target: number,
  direction: "higher" | "lower",
  line: (gap: string) => FocusItem,
) {
  if (value === null) return;
  const off = direction === "higher" ? value < target : value > target;
  if (!off) return;
  const gap = Math.abs(value - target);
  items.push({
    ...line(`${Math.round(gap * 100)} pts`),
    severity: gap / target,
  });
}

function needsReview(run: EvalRun): boolean {
  if (!runCanBeScored({ score: run.score }).scored) return true;
  if (!isOverallPass(run)) return true;
  return run.criteria.some((item) => {
    if (GATE_CRITERIA.includes(item.criterion) && (item.status === "fail" || item.status === "partial")) return true;
    return item.criterion === "language_quality" && (item.status === "fail" || item.status === "partial");
  });
}

function ticketsForAudience(
  tickets: MockTicket[],
  sessions: PersistedSession[],
  tags: Map<string, AudienceTag>,
  includeInternalTests: boolean,
): MockTicket[] {
  if (includeInternalTests) return tickets;
  return tickets.filter((ticket) => {
    const related = sessions.filter((session) => sessionOrderId(session) === ticket.order_id);
    if (related.length === 0) return true;
    return related.some((session) => isCustomerSession(session, tags));
  });
}

function slaClockClosed(ticket: MockTicket, now = Date.now()): boolean {
  if (isResolved(ticket)) return true;
  const status = evaluateTicketSla(ticket, now).status;
  return status === "overdue" || status === "missed" || status === "met";
}

function repeatFlags(sessions: PersistedSession[]): Map<string, boolean> {
  return contactFlags(sessions, "either");
}

function laterRepeatFlags(sessions: PersistedSession[]): Map<string, boolean> {
  return contactFlags(sessions, "later");
}

function contactFlags(sessions: PersistedSession[], direction: "either" | "later"): Map<string, boolean> {
  const flags = new Map<string, boolean>();
  const groups = new Map<string, PersistedSession[]>();
  for (const session of sessions) {
    const key = contactKey(session);
    flags.set(session.id, false);
    if (!key) continue;
    const list = groups.get(key) ?? [];
    list.push(session);
    groups.set(key, list);
  }
  const windowMs = 7 * 24 * 60 * 60 * 1000;
  for (const list of groups.values()) {
    const sorted = [...list].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    for (let i = 0; i < sorted.length; i += 1) {
      const current = Date.parse(sorted[i]!.createdAt);
      const repeat = sorted.some((other, index) => {
        if (index === i) return false;
        const stamp = Date.parse(other.createdAt);
        if (!Number.isFinite(current) || !Number.isFinite(stamp)) return false;
        const gap = stamp - current;
        if (direction === "later") return gap > 0 && gap <= windowMs;
        return Math.abs(gap) <= windowMs;
      });
      flags.set(sorted[i]!.id, repeat);
    }
  }
  return flags;
}

function contactKey(session: PersistedSession): string | null {
  const customer = sessionCustomerId(session);
  const order = sessionOrderId(session);
  if (!customer || !order) return null;
  return `${customer}|${order}`;
}

function orderedOutcomes(counts: Map<string, number>, total: number): MixItem[] {
  const order: DashboardOutcome[] = [
    "resolved_by_ai",
    "ticket_payments",
    "ticket_logistics",
    "ticket_exceptions",
    "asked_for_human",
    "dropped_mid_call",
  ];
  const denom = total || 1;
  return order
    .filter((key) => (counts.get(key) ?? 0) > 0)
    .map((key) => ({
      key,
      label: DASHBOARD_OUTCOME_LABELS[key],
      count: counts.get(key) ?? 0,
      share: (counts.get(key) ?? 0) / denom,
    }));
}

function buildQaQueue(liveRuns: EvalRun[], liveSessions: PersistedSession[]) {
  const qaRows = liveRuns
    .map((run) => {
      const session = liveSessions.find((item) => item.id === run.sessionId);
      if (!session) return null;
      const failures = run.criteria.filter((item) => item.status === "fail" || item.status === "partial");
      if (failures.length === 0 && isOverallPass(run) && runCanBeScored({ score: run.score }).scored) return null;
      const reasons: string[] = [];
      for (const failed of failures) reasons.push(`${failed.criterion}: ${failed.rationale}`);
      if (reasons.length === 0) reasons.push(run.score.reason || "Needs supervisor review");
      const priority: "high" | "medium" | "watch" =
        session.liveSentiment === "escalating" || failures.some((item) => item.criterion === "action_safety")
          ? "high"
          : failures.length > 0
            ? "medium"
            : "watch";
      return {
        sessionId: session.id,
        orderId: session.verifiedOrderId ?? session.selectedOrderId,
        scenarioId: session.scenarioId,
        reasons,
        priority,
        updatedAt: session.updatedAt,
        score: run.score.headline,
      };
    })
    .filter((item): item is NonNullable<typeof item> => Boolean(item));

  const qaGrouped = new Map<string, (typeof qaRows)[number]>();
  const priorityRank = { high: 0, medium: 1, watch: 2 };
  for (const row of qaRows) {
    if (!row) continue;
    const key = row.orderId || row.sessionId;
    const existing = qaGrouped.get(key);
    if (!existing) {
      qaGrouped.set(key, { ...row, reasons: [...row.reasons] });
      continue;
    }
    for (const reason of row.reasons) {
      if (!existing.reasons.includes(reason)) existing.reasons.push(reason);
    }
    if (priorityRank[row.priority] < priorityRank[existing.priority]) existing.priority = row.priority;
    if (row.updatedAt > existing.updatedAt) {
      existing.updatedAt = row.updatedAt;
      existing.sessionId = row.sessionId;
      existing.scenarioId = row.scenarioId;
      existing.score = row.score;
    }
  }

  return [...qaGrouped.values()]
    .filter((item): item is NonNullable<typeof item> => Boolean(item))
    .map((item) => ({
      sessionId: item.sessionId,
      orderId: item.orderId,
      scenarioId: item.scenarioId,
      reason: item.reasons.join(" · "),
      priority: item.priority,
      updatedAt: item.updatedAt,
      score: item.score,
    }))
    .sort((a, b) => priorityRank[a.priority] - priorityRank[b.priority] || b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, 12);
}

function toMix(counts: Map<string, number>, labels: Record<string, string>) {
  const total = [...counts.values()].reduce((sum, value) => sum + value, 0) || 1;
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([key, count]) => ({
      key,
      label: labels[key] ?? sentenceCase(key),
      count,
      share: count / total,
    }));
}

function sentenceCase(value: string): string {
  const text = value.replace(/[_-]+/g, " ").trim();
  return text ? text.charAt(0).toUpperCase() + text.slice(1).toLowerCase() : text;
}

function pct(value: number | null | undefined): string {
  if (value === null || value === undefined) return "—";
  return `${Math.round(value * 100)}%`;
}

function avg(values: number[]): number | null {
  if (!values.length) return null;
  return Math.round(values.reduce((sum, value) => sum + value, 0) / values.length);
}

function median(values: number[]): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid]! : Math.round((sorted[mid - 1]! + sorted[mid]!) / 2);
}

function percentile(values: number[], p: number): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil(sorted.length * p) - 1));
  return sorted[index] ?? null;
}

export { MIN_SAMPLE };
