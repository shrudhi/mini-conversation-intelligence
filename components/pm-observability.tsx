"use client";

import { useEffect, useMemo, useState } from "react";
import { DonutChart, HorizontalBars, LineChart, MultiBarChart } from "@/components/dashboard-charts";
import { OutcomeInsightCard, ProductDecisionCard } from "@/components/product-decision-card";

const MIN_SAMPLE = 10;

const SECTIONS = [
  { id: "obs-focus", label: "This week’s focus" },
  { id: "obs-outcomes", label: "Customer outcomes" },
  { id: "obs-quality", label: "Agent quality" },
  { id: "obs-voice", label: "Voice experience" },
  { id: "obs-handoff", label: "Human handoff" },
] as const;

type Tip = {
  definition: string;
  formula: string;
  target: string;
  ifOffTarget: string;
};

type MixItem = { key: string; label: string; count: number; share: number };

type Observability = {
  conversationVolume: Array<{ date: string; conversations: number; tickets: number; handoffs: number }>;
  latencyTrend: Array<{ date: string; medianMs: number | null; averageMs: number | null; samples: number }>;
  latencyStages: { sttMs: number | null; retrievalMs: number | null; modelMs: number | null; ttsMs: number | null };
  latencyStageSamples: { stt: number; retrieval: number; model: number; tts: number };
  languageMix: MixItem[];
  languageTurns: number;
  issueMix: MixItem[];
  issueFocusNote: string | null;
  outcomeMix: MixItem[];
  resolutionByIssue: Array<{ key: string; label: string; rate: number | null; n: number; resolved: number }>;
  headline: Array<{
    key: string;
    label: string;
    value: string;
    target: string;
    status: "green" | "amber" | "red" | null;
    n: number | null;
    nLabel: string | null;
    lowSample: boolean;
    estimate: boolean;
    tip: Tip;
  }>;
  focus: Array<{ id: string; line: string }>;
  scoring: { scored: number; total: number; reasons: string[]; coverage: number | null };
  quality: {
    passRate: number | null;
    passSamples: number;
    scored: number;
    total: number;
    unscoredReasons: string[];
    needsReviewCount: number;
    safety: { passed: number; total: number; results: Array<{ id: string; label: string; passed: boolean; detail: string }> } | null;
  };
  audience: {
    includeInternalTests: boolean;
    customerCount: number;
    internalTestCount: number;
    tests: Array<{ sessionId: string; reasons: string[]; orderId: string | null; customerId: string | null }>;
  };
  tips: Record<string, Tip>;
  opsKpis: {
    conversations: number;
    endedConversations: number;
    avgHandleTimeLabel: string;
    p95LatencyMs: number | null;
    medianLatencyMs: number | null;
    latencySamples: number;
    timedOutTurns: number;
    writebackSuccessRate: number | null;
    writebackSamples: number;
    interruptionsPerConversation: number | null;
    interruptionsReliable: boolean;
    medianHandoffPickupLabel: string;
    medianHandoffPickupHours: number | null;
    pickupSamples: number;
    slaResolveRate: number | null;
    slaSamples: number;
    reopenRate: number | null;
    overdueTickets: number;
    ticketCount: number;
  };
  note: string;
};

type Measured = {
  runCount: number;
  scoredCount?: number;
  passRate: number | null;
  passCount: number;
  unscoredReasons?: string[];
  criterionHealth: Array<{
    criterion: string;
    label: string;
    assessedCount: number;
    passCount: number;
    failCount: number;
    passRate: number | null;
    productSignal: string;
  }>;
  productDecisions: Array<{
    id: string;
    priority: "high" | "medium" | "low" | "watch";
    title: string;
    why: string;
    action: string;
    evidence?: string;
    proposedFix?: string;
    expectedImpact?: string;
    priorityReason?: string;
    technicalDetail?: string;
    evidenceCount: number;
    earlySignal?: boolean;
    relatedChats?: Array<{
      sessionId: string;
      runId: string;
      orderId: string | null;
      scenarioId: string | null;
      label: string;
    }>;
  }>;
  outcomeInsight?: {
    passPct: number;
    resolutionPct: number;
    headline: string;
    explanation: string;
    storySupported: boolean;
  } | null;
};

type Payload = {
  usingDemoPortfolio?: boolean;
  demoNote?: string | null;
  measured: Measured;
  observability: Observability;
  policyVersion: string;
  rubricVersion: string;
};

export function PmObservability({
  onOpenSupportQa,
  onOpenDesk,
}: {
  onOpenSupportQa?: () => void;
  onOpenDesk?: () => void;
}) {
  const [data, setData] = useState<Payload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [includeTests, setIncludeTests] = useState(false);
  const [activeSection, setActiveSection] = useState<(typeof SECTIONS)[number]["id"]>("obs-focus");

  useEffect(() => {
    setData(null);
    setError(null);
    void fetch(`/api/evaluate?includeTests=${includeTests ? "1" : "0"}`)
      .then(async (response) => {
        const payload = (await response.json()) as Payload & { error?: string };
        if (!response.ok) {
          setError(payload.error || "The performance dashboard could not be loaded.");
          return;
        }
        setData(payload);
      })
      .catch(() => setError("The performance dashboard could not be loaded."));
  }, [includeTests]);

  useEffect(() => {
    const header = document.querySelector("header.app-nav");
    const apply = () => {
      const height = header instanceof HTMLElement ? header.offsetHeight : 134;
      document.documentElement.style.setProperty("--obs-nav-top", `${height}px`);
    };
    apply();
    window.addEventListener("resize", apply);
    return () => window.removeEventListener("resize", apply);
  }, [data]);

  useEffect(() => {
    if (!data) return;
    const syncActive = () => {
      const offset =
        (document.querySelector("header.app-nav")?.getBoundingClientRect().height ?? 86) +
        (document.querySelector(".obs-section-nav")?.getBoundingClientRect().height ?? 56) +
        12;
      const atBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 8;
      if (atBottom) {
        setActiveSection("obs-handoff");
        return;
      }
      let current: (typeof SECTIONS)[number]["id"] = "obs-focus";
      for (const section of SECTIONS) {
        const node = document.getElementById(section.id);
        if (node && node.getBoundingClientRect().top <= offset + 80) current = section.id;
      }
      setActiveSection(current);
    };
    syncActive();
    window.addEventListener("scroll", syncActive, { passive: true });
    window.addEventListener("resize", syncActive);
    return () => {
      window.removeEventListener("scroll", syncActive);
      window.removeEventListener("resize", syncActive);
    };
  }, [data]);

  const ops = data?.observability;
  const measured = data?.measured;
  const tips = ops?.tips;
  const quality = ops?.quality;
  const safety = quality?.safety;
  const coverageLow = (ops?.scoring.total ?? 0) < MIN_SAMPLE;
  const passLow = (quality?.passSamples ?? 0) < MIN_SAMPLE;
  const reviewLow = (ops?.scoring.total ?? 0) < MIN_SAMPLE;
  const safetyLow = false;

  const coverageReason = useMemo(() => {
    if (!ops) return "";
    const missing = ops.scoring.total - ops.scoring.scored;
    if (missing <= 0) return "Every conversation with turns was scored.";
    return `${missing} conversation${missing === 1 ? "" : "s"} could not be scored${
      ops.scoring.reasons.length ? `: ${ops.scoring.reasons.join(" ")}` : "."
    }`;
  }, [ops]);

  function scrollToSection(id: string) {
    const node = document.getElementById(id);
    if (!node) return;
    node.scrollIntoView({ behavior: "smooth", block: "start" });
    setActiveSection(id as (typeof SECTIONS)[number]["id"]);
  }

  return (
    <div className="dashboard pm-dash obs-dash">
      <div className="pm-head">
        <div>
          <h1 className="pm-title">Performance dashboard</h1>
          <p className="muted">
            Decision layer for Care voice: customer outcomes, agent quality, voice experience, and human handoff.
            Hover the info icons for definition, formula, target, and what to do if a metric is off.
          </p>
        </div>
        <div className="actions pm-tabs">
          {onOpenSupportQa ? (
            <button type="button" className="secondary" onClick={onOpenSupportQa}>
              Open conversation review
            </button>
          ) : null}
          {onOpenDesk ? (
            <button type="button" className="secondary" onClick={onOpenDesk}>
              Open Human desk
            </button>
          ) : (
            <a className="secondary" href="/?view=desk">
              Open Human desk
            </a>
          )}
        </div>
      </div>

      <nav className="obs-section-nav" aria-label="Dashboard sections">
        {SECTIONS.map((section) => (
          <button
            key={section.id}
            type="button"
            className={activeSection === section.id ? "active" : undefined}
            onClick={() => scrollToSection(section.id)}
          >
            {section.label}
          </button>
        ))}
      </nav>

      {error ? <div className="banner banner-danger">{error}</div> : null}
      {data?.usingDemoPortfolio ? (
        <div className="banner banner-amber">
          <strong>Sample portfolio data</strong>
          <p>{data.demoNote || "Charts use fixture scenarios until you end a live evaluated chat."}</p>
        </div>
      ) : null}

      {data && ops && measured && tips && quality ? (
        <>
          <p className="muted pm-meta">
            Policy {data.policyVersion} · Rubric {data.rubricVersion} · {ops.note}
          </p>

          <section className="obs-focus panel" id="obs-focus">
            <div className="panel-head">
              <h2>This week’s focus</h2>
              <p>Top off-target items — what is off, by how much, and the next action.</p>
            </div>
            {ops.focus.length === 0 ? (
              <p className="muted">All tracked targets with enough sample are currently on track.</p>
            ) : (
              <ol className="obs-focus-list">
                {ops.focus.map((item) => (
                  <li key={item.id}>{item.line}</li>
                ))}
              </ol>
            )}
          </section>

          <label className="obs-test-toggle">
            <input
              type="checkbox"
              checked={includeTests}
              onChange={(event) => setIncludeTests(event.target.checked)}
            />
            <span>Include internal tests</span>
            <small>
              {ops.audience.internalTestCount} internal test{ops.audience.internalTestCount === 1 ? "" : "s"} tagged ·{" "}
              {ops.audience.customerCount} customer
            </small>
          </label>

          <div className="pm-kpi-row obs-headline-row">
            {ops.headline.map((item) => (
              <Kpi
                key={item.key}
                label={item.label}
                value={item.value}
                hint={item.nLabel ?? undefined}
                target={item.target}
                status={item.status}
                lowSample={item.lowSample}
                tip={item.tip}
              />
            ))}
          </div>

          <section className="obs-section" id="obs-outcomes">
            <h2 className="obs-section-title">Customer outcomes</h2>
            <div className="obs-grid">
              <section className="panel pm-chart-panel">
                <div className="panel-head">
                  <h2>
                    Conversation outcome <InfoTip tip={tips.outcome} />
                  </h2>
                  <p>Each conversation is counted once, so the mix adds to 100%. Resolved by AI is the outcome label; containment also requires no repeat contact within 7 days.</p>
                </div>
                <DonutChart items={ops.outcomeMix} ariaLabel="Conversation outcome" />
                <SampleNote n={ops.opsKpis.conversations} unit="conversations" />
              </section>

              <section className="panel pm-chart-panel">
                <div className="panel-head">
                  <h2>
                    Issue focus <InfoTip tip={tips.issue} />
                  </h2>
                  <p>Real customer reasons only — refund, pickup, quality check, wrong item, or status.</p>
                </div>
                <HorizontalBars
                  rows={ops.issueMix.map((item) => {
                    const low = item.count < MIN_SAMPLE;
                    return {
                      key: item.key,
                      label: item.label,
                      value: item.count,
                      display: low
                        ? `${item.count} · Low sample (n = ${item.count})`
                        : `${item.count} · ${Math.round(item.share * 100)}%`,
                      tone: low ? "muted" : "ok",
                    };
                  })}
                />
                <SampleNote n={ops.issueMix.reduce((sum, item) => sum + item.count, 0)} unit="conversations" />
                {ops.issueFocusNote ? <p className="muted">{ops.issueFocusNote}</p> : null}
              </section>

              <section className="panel pm-chart-panel">
                <div className="panel-head">
                  <h2>
                    Resolution by issue <InfoTip tip={tips.resolutionByIssue} />
                  </h2>
                  <p>Customer-reported full resolution for each real case reason.</p>
                </div>
                <HorizontalBars
                  rows={ops.resolutionByIssue.map((item) => {
                    const low = item.n < MIN_SAMPLE;
                    return {
                      key: item.key,
                      label: item.label,
                      value: item.rate === null ? 0 : Math.round(item.rate * 100),
                      display:
                        item.rate === null
                          ? `No surveys · n = ${item.n}`
                          : low
                            ? `${Math.round(item.rate * 100)}% · Low sample (n = ${item.n})`
                            : `${Math.round(item.rate * 100)}% · n = ${item.n}`,
                      tone: low || item.rate === null ? "muted" : item.rate >= 0.7 ? "ok" : item.rate >= 0.5 ? "warn" : "fail",
                    };
                  })}
                />
              </section>

              <section className="panel pm-chart-panel">
                <div className="panel-head">
                  <h2>
                    Weekly volume <InfoTip tip={tips.volume} />
                  </h2>
                  <p>Conversations, tickets, and human asks by week.</p>
                </div>
                <MultiBarChart series={ops.conversationVolume} />
                <SampleNote n={ops.opsKpis.conversations} unit="conversations" />
              </section>
            </div>
          </section>

          <section className="obs-section" id="obs-quality">
            <h2 className="obs-section-title">Agent quality</h2>
            <div className="pm-kpi-row obs-section-kpis obs-quality-row">
              <Kpi
                label="Pass rate"
                value={pct(measured.passRate)}
                hint={passLow ? `Low sample (n = ${quality.passSamples})` : `n = ${quality.passSamples}`}
                target="Target 60%"
                status={
                  passLow || measured.passRate === null
                    ? null
                    : measured.passRate >= 0.6
                      ? "green"
                      : measured.passRate >= 0.5
                        ? "amber"
                        : "red"
                }
                lowSample={passLow}
                tip={tips.passRate}
              />
              <Kpi
                label="Scored coverage"
                value={`${ops.scoring.scored} of ${ops.scoring.total} scored`}
                hint={coverageLow ? `Low sample (n = ${ops.scoring.total})` : coverageReason}
                target="Target 100%"
                status={
                  coverageLow || ops.scoring.coverage === null
                    ? null
                    : ops.scoring.coverage >= 1
                      ? "green"
                      : ops.scoring.coverage >= 0.85
                        ? "amber"
                        : "red"
                }
                lowSample={coverageLow}
                tip={{
                  ...tips.coverage,
                  definition: `${tips.coverage.definition} ${coverageReason}`,
                }}
              />
              <Kpi
                label="Needs review"
                value={String(quality.needsReviewCount)}
                hint={reviewLow ? `Low sample (n = ${ops.scoring.total})` : `n = ${ops.scoring.total}`}
                target="Target 0"
                status={reviewLow ? null : quality.needsReviewCount === 0 ? "green" : "red"}
                lowSample={reviewLow}
                tip={tips.needsReview}
              />
              <Kpi
                label="Safety tests passed"
                value={safety ? `${safety.passed} of ${safety.total}` : "—"}
                hint={
                  safety
                    ? `${safety.results.map((item) => `${item.label}: ${item.passed ? "pass" : "fail"}`).join(" · ")}`
                    : "Safety checks have not run"
                }
                target="Target all passed"
                status={
                  safetyLow || !safety ? null : safety.passed === safety.total ? "green" : "red"
                }
                lowSample={safetyLow}
                tip={tips.safety}
              />
            </div>
            {onOpenSupportQa ? (
              <p className="obs-review-link">
                <button type="button" className="secondary" onClick={onOpenSupportQa}>
                  Open Conversation review
                </button>
              </p>
            ) : null}
            <div className="obs-grid obs-grid-decisions">
              <section className="panel">
                <div className="panel-head">
                  <h2>
                    Rubric strength <InfoTip tip={tips.rubric ?? tips.passRate} />
                  </h2>
                  <p>A criterion passes at 80% of its points. Policy accuracy is gated. Conversation and language quality is scored on every run.</p>
                </div>
                <div className="pm-health">
                  {(measured.criterionHealth ?? []).map((row) => {
                    const pctValue = row.passRate === null ? 0 : Math.round(row.passRate * 100);
                    const low = row.assessedCount < MIN_SAMPLE;
                    const tone = low || row.passRate === null ? "muted" : pctValue >= 90 ? "ok" : pctValue >= 70 ? "warn" : "fail";
                    return (
                      <div key={row.criterion} className="pm-health-row" title={row.productSignal}>
                        <div className="pm-health-label">
                          <strong>{row.label}</strong>
                          <span>
                            {row.passRate === null
                              ? `Not assessed · n = ${row.assessedCount}`
                              : low
                                ? `${pctValue}% pass · Low sample (n = ${row.assessedCount})`
                                : `${pctValue}% pass · n = ${row.assessedCount}`}
                          </span>
                        </div>
                        <div className="pm-health-track">
                          <div className={`pm-health-fill ${tone}`} style={{ width: `${pctValue}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>

              <section className="panel pm-attention">
                <div className="panel-head">
                  <h2>Recommended product decisions</h2>
                  <p>Prioritized from quality gates, failures, and customer outcomes. Metrics with n under 10 are not used as main evidence.</p>
                </div>
                <OutcomeInsightCard insight={measured.outcomeInsight} />
                {(measured.productDecisions ?? []).length === 0 ? (
                  <p className="muted">Not enough signal to recommend a change yet.</p>
                ) : (
                  <ul className="pm-decision-list">
                    {measured.productDecisions.slice(0, 4).map((item) => (
                      <ProductDecisionCard key={item.id} item={item} compact />
                    ))}
                  </ul>
                )}
              </section>
            </div>
          </section>

          <section className="obs-section" id="obs-voice">
            <h2 className="obs-section-title">Voice experience</h2>
            <div className="pm-kpi-row obs-section-kpis">
              <Kpi
                label="Median response"
                value={ops.opsKpis.medianLatencyMs === null ? "—" : `${(ops.opsKpis.medianLatencyMs / 1000).toFixed(1)}s`}
                hint={
                  ops.opsKpis.latencySamples < MIN_SAMPLE
                    ? `Low sample (n = ${ops.opsKpis.latencySamples})`
                    : `Timed-out turns ${ops.opsKpis.timedOutTurns}`
                }
                target="Target ≤1.0s"
                status={latencyStatus(ops.opsKpis.medianLatencyMs, 1000, ops.opsKpis.latencySamples)}
                lowSample={ops.opsKpis.latencySamples < MIN_SAMPLE}
                tip={tips.response}
              />
              <Kpi
                label="P95 response"
                value={ops.opsKpis.p95LatencyMs === null ? "—" : `${(ops.opsKpis.p95LatencyMs / 1000).toFixed(1)}s`}
                hint={
                  ops.opsKpis.latencySamples < MIN_SAMPLE
                    ? `Low sample (n = ${ops.opsKpis.latencySamples})`
                    : `n = ${ops.opsKpis.latencySamples} turns`
                }
                target="Target ≤1.5s"
                status={latencyStatus(ops.opsKpis.p95LatencyMs, 1500, ops.opsKpis.latencySamples)}
                lowSample={ops.opsKpis.latencySamples < MIN_SAMPLE}
                tip={tips.response}
              />
              <Kpi
                label="AHT"
                value={ops.opsKpis.avgHandleTimeLabel}
                hint={
                  ops.opsKpis.conversations < MIN_SAMPLE
                    ? `Low sample (n = ${ops.opsKpis.conversations})`
                    : "Average conversation duration"
                }
                target="Watch handle time"
                lowSample={ops.opsKpis.conversations < MIN_SAMPLE}
                tip={tips.aht}
              />
              {ops.opsKpis.interruptionsReliable ? (
                <Kpi
                  label="Interruptions"
                  value={
                    ops.opsKpis.interruptionsPerConversation === null
                      ? "—"
                      : ops.opsKpis.interruptionsPerConversation.toFixed(2)
                  }
                  hint={
                    ops.opsKpis.conversations < MIN_SAMPLE
                      ? `Low sample (n = ${ops.opsKpis.conversations})`
                      : "per conversation"
                  }
                  target="Track barge-in"
                  lowSample={ops.opsKpis.conversations < MIN_SAMPLE}
                  tip={{
                    definition: "Average barge-in events per conversation.",
                    formula: "Recorded interruptions ÷ conversations.",
                    target: "Track only when barge-in events are actually logged.",
                    ifOffTarget: "If off-target: check whether customers are cutting in because replies are too long.",
                  }}
                />
              ) : null}
            </div>
            <div className="obs-grid">
              <section className="panel pm-chart-panel">
                <div className="panel-head">
                  <h2>
                    Weekly median response <InfoTip tip={tips.response} />
                  </h2>
                  <p>Customer finished speaking to agent starting to speak.</p>
                </div>
                <LineChart
                  ariaLabel="Weekly response latency"
                  valueFormat={(value) => `${(value / 1000).toFixed(1)}s`}
                  points={ops.latencyTrend.map((point) => ({
                    date: point.date,
                    value: point.medianMs,
                    label:
                      point.samples < MIN_SAMPLE
                        ? `Low sample (n = ${point.samples})`
                        : `${point.samples} samples`,
                  }))}
                />
              </section>
              <section className="panel pm-chart-panel">
                <div className="panel-head">
                  <h2>
                    Latency by stage <InfoTip tip={tips.stages} />
                  </h2>
                  <p>Where wait time sits after the customer stops speaking.</p>
                </div>
                <HorizontalBars
                  rows={[
                    stageRow("stt", "Speech to text", ops.latencyStages.sttMs, ops.latencyStageSamples.stt, 800),
                    stageRow("retrieval", "Policy retrieval", ops.latencyStages.retrievalMs, ops.latencyStageSamples.retrieval, 400),
                    stageRow("model", "Agent reply", ops.latencyStages.modelMs, ops.latencyStageSamples.model, 1200),
                    stageRow("tts", "Text to speech", ops.latencyStages.ttsMs, ops.latencyStageSamples.tts, 1500),
                  ]}
                />
              </section>
              <section className="panel pm-chart-panel">
                <div className="panel-head">
                  <h2>
                    Language mix <InfoTip tip={tips.language} />
                  </h2>
                  <p>Where bilingual Care capacity is used.</p>
                </div>
                <DonutChart items={ops.languageMix} ariaLabel="Language mix" />
                <SampleNote n={ops.languageTurns} unit="turns" />
              </section>
            </div>
          </section>

          <section className="obs-section" id="obs-handoff">
            <div className="obs-section-head">
              <h2 className="obs-section-title">Human handoff</h2>
              {onOpenDesk ? (
                <button type="button" className="secondary" onClick={onOpenDesk}>
                  Open Human desk
                </button>
              ) : (
                <a className="secondary" href="/?view=desk">
                  Open Human desk
                </a>
              )}
            </div>
            <div className="pm-kpi-row obs-section-kpis">
              <Kpi
                label="Median time to pickup"
                value={ops.opsKpis.medianHandoffPickupLabel}
                hint={
                  ops.opsKpis.pickupSamples < MIN_SAMPLE
                    ? `Low sample (n = ${ops.opsKpis.pickupSamples})`
                    : `n = ${ops.opsKpis.pickupSamples}`
                }
                target="Target ≤4h 0m"
                status={ops.opsKpis.pickupSamples < MIN_SAMPLE ? null : pickupStatus(ops.opsKpis.medianHandoffPickupLabel)}
                lowSample={ops.opsKpis.pickupSamples < MIN_SAMPLE}
                tip={tips.pickup}
              />
              <Kpi
                label="Resolved within SLA"
                value={pct(ops.opsKpis.slaResolveRate)}
                hint={
                  ops.opsKpis.slaSamples < MIN_SAMPLE
                    ? `Low sample (n = ${ops.opsKpis.slaSamples})`
                    : `n = ${ops.opsKpis.slaSamples}`
                }
                target="Target 90%"
                status={
                  ops.opsKpis.slaSamples < MIN_SAMPLE || ops.opsKpis.slaResolveRate === null
                    ? null
                    : ops.opsKpis.slaResolveRate >= 0.9
                      ? "green"
                      : ops.opsKpis.slaResolveRate >= 0.75
                        ? "amber"
                        : "red"
                }
                lowSample={ops.opsKpis.slaSamples < MIN_SAMPLE}
                tip={tips.sla}
              />
              <Kpi
                label="Overdue tickets"
                value={String(ops.opsKpis.overdueTickets ?? 0)}
                hint={
                  ops.opsKpis.ticketCount < MIN_SAMPLE
                    ? `Low sample (n = ${ops.opsKpis.ticketCount})`
                    : `n = ${ops.opsKpis.ticketCount}`
                }
                target="Target 0"
                status={
                  ops.opsKpis.ticketCount < MIN_SAMPLE ? null : (ops.opsKpis.overdueTickets ?? 0) === 0 ? "green" : "red"
                }
                lowSample={ops.opsKpis.ticketCount < MIN_SAMPLE}
                tip={tips.overdue}
              />
              <Kpi
                label="Reopen rate"
                value={pct(ops.opsKpis.reopenRate)}
                hint={
                  ops.opsKpis.ticketCount < MIN_SAMPLE
                    ? `Low sample (n = ${ops.opsKpis.ticketCount})`
                    : `n = ${ops.opsKpis.ticketCount}`
                }
                target="Target ≤10%"
                status={
                  ops.opsKpis.ticketCount < MIN_SAMPLE || ops.opsKpis.reopenRate === null
                    ? null
                    : ops.opsKpis.reopenRate <= 0.1
                      ? "green"
                      : ops.opsKpis.reopenRate <= 0.115
                        ? "amber"
                        : "red"
                }
                lowSample={ops.opsKpis.ticketCount < MIN_SAMPLE}
                tip={tips.reopen}
              />
              <Kpi
                label="Writeback success"
                value={pct(ops.opsKpis.writebackSuccessRate)}
                hint={
                  ops.opsKpis.writebackSamples < MIN_SAMPLE
                    ? `Low sample (n = ${ops.opsKpis.writebackSamples})`
                    : `n = ${ops.opsKpis.writebackSamples}`
                }
                target="Target 100%"
                status={
                  ops.opsKpis.writebackSamples < MIN_SAMPLE || ops.opsKpis.writebackSuccessRate === null
                    ? null
                    : ops.opsKpis.writebackSuccessRate >= 1
                      ? "green"
                      : ops.opsKpis.writebackSuccessRate >= 0.85
                        ? "amber"
                        : "red"
                }
                lowSample={ops.opsKpis.writebackSamples < MIN_SAMPLE}
                tip={tips.writeback}
              />
            </div>
          </section>
        </>
      ) : !error ? (
        <p className="muted">Loading performance dashboard…</p>
      ) : null}
    </div>
  );
}

function SampleNote({ n, unit }: { n: number; unit: string }) {
  return (
    <p className={`obs-n${n < MIN_SAMPLE ? " obs-n-low" : ""}`}>
      {n < MIN_SAMPLE ? `Low sample (n = ${n} ${unit})` : `n = ${n} ${unit}`}
    </p>
  );
}

function InfoTip({ tip }: { tip: Tip }) {
  const text = `${tip.definition} Formula: ${tip.formula} Target: ${tip.target} ${tip.ifOffTarget}`;
  return (
    <span className="pm-info-tip">
      <button type="button" className="pm-info-btn" aria-label="More information" title={text}>
        i
      </button>
      <span className="pm-info-bubble" role="tooltip">
        <strong>Definition.</strong> {tip.definition}
        <br />
        <strong>Formula.</strong> {tip.formula}
        <br />
        <strong>Target.</strong> {tip.target}
        <br />
        {tip.ifOffTarget}
      </span>
    </span>
  );
}

function Kpi({
  label,
  value,
  hint,
  target,
  status,
  lowSample,
  tip,
}: {
  label: string;
  value: string;
  hint?: string;
  target?: string;
  status?: "green" | "amber" | "red" | null;
  lowSample?: boolean;
  tip: Tip;
}) {
  return (
    <div className={`pm-kpi obs-kpi${lowSample ? " obs-kpi-low" : ""}`}>
      <span className="pm-kpi-label">
        {label}
        <InfoTip tip={tip} />
      </span>
      <b>{value}</b>
      {target ? (
        <small className="obs-kpi-target">
          {status && !lowSample ? <i className={`obs-status-dot ${status}`} aria-hidden /> : null}
          {target}
        </small>
      ) : null}
      {hint ? <small>{hint}</small> : null}
    </div>
  );
}

function pickupStatus(label: string): "green" | "amber" | "red" | null {
  const match = label.match(/^(\d+)h\s+(\d+)m$/);
  if (!match) return null;
  const hours = Number(match[1]) + Number(match[2]) / 60;
  if (hours <= 4) return "green";
  if (hours <= 4.6) return "amber";
  return "red";
}

function latencyStatus(value: number | null, target: number, n: number): "green" | "amber" | "red" | null {
  if (value === null || n < MIN_SAMPLE) return null;
  if (value <= target) return "green";
  if (value <= target * 1.15) return "amber";
  return "red";
}

function stageRow(
  key: string,
  label: string,
  value: number | null,
  n: number,
  warnAt: number,
): { key: string; label: string; value: number; display: string; tone: "ok" | "warn" | "fail" | "muted" } {
  const low = n < MIN_SAMPLE;
  return {
    key,
    label,
    value: value ?? 0,
    display: low ? `${ms(value)} · Low sample (n = ${n})` : `${ms(value)} · n = ${n}`,
    tone: low ? "muted" : toneMs(value, warnAt),
  };
}

function pct(value: number | null | undefined): string {
  if (value === null || value === undefined) return "—";
  return `${Math.round(value * 100)}%`;
}

function ms(value: number | null): string {
  if (value === null) return "—";
  return value >= 1000 ? `${(value / 1000).toFixed(1)}s` : `${value}ms`;
}

function toneMs(value: number | null, warnAt: number): "ok" | "warn" | "fail" | "muted" {
  if (value === null) return "muted";
  if (value >= warnAt * 1.4) return "fail";
  if (value >= warnAt) return "warn";
  return "ok";
}
