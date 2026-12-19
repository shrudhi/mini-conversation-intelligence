"use client";

export type DecisionCardModel = {
  id: string;
  priority: "high" | "medium" | "low" | "watch";
  title: string;
  evidence?: string;
  why?: string;
  proposedFix?: string;
  action?: string;
  expectedImpact?: string;
  priorityReason?: string;
  technicalDetail?: string;
  relatedChats?: Array<{
    sessionId: string;
    runId: string;
    orderId: string | null;
    scenarioId: string | null;
    label: string;
  }>;
  earlySignal?: boolean;
};

export function OutcomeInsightCard({
  insight,
}: {
  insight: { headline: string; explanation: string; passPct: number; resolutionPct: number } | null | undefined;
}) {
  if (!insight) return null;
  return (
    <div className="pm-outcome-insight" role="status">
      <p className="pm-outcome-insight-kicker">Portfolio insight</p>
      <strong>{insight.headline}</strong>
      <p>{insight.explanation}</p>
    </div>
  );
}

export function ProductDecisionCard({
  item,
  onOpenDetails,
  compact,
}: {
  item: DecisionCardModel;
  onOpenDetails?: () => void;
  compact?: boolean;
}) {
  const priority = item.priority === "watch" ? "low" : item.priority;
  const evidence = item.evidence || item.why || "";
  const fix = item.proposedFix || item.action || "";
  return (
    <li className={`pm-decision pm-decision-${priority}`}>
      <div className="pm-decision-head">
        <span className={`pm-priority pm-priority-${priority}`}>{item.earlySignal ? "Early signal" : priority}</span>
        <strong>{item.title}</strong>
      </div>
      {item.priorityReason ? <p className="pm-decision-priority-reason">{item.priorityReason}</p> : null}
      {evidence ? (
        <p className="pm-decision-why">
          <span className="pm-decision-field">Evidence</span> {evidence}
          {(item.relatedChats?.length ?? 0) > 0
            ? ` · ${item.relatedChats!.length} linked chat${item.relatedChats!.length === 1 ? "" : "s"}`
            : ""}
        </p>
      ) : null}
      {fix ? (
        <p className="pm-decision-action">
          <span className="pm-decision-field">Proposed fix</span> {fix}
        </p>
      ) : null}
      {item.expectedImpact ? (
        <p className="pm-decision-impact">
          <span className="pm-decision-field">Expected impact</span> {item.expectedImpact}
        </p>
      ) : null}
      {item.technicalDetail ? (
        <details className="pm-decision-tech">
          <summary>Technical detail</summary>
          <p>{item.technicalDetail}</p>
        </details>
      ) : null}
      {!compact && onOpenDetails ? (
        <div className="pm-decision-meta">
          <span>
            {item.relatedChats?.length ?? 0} linked chat{(item.relatedChats?.length ?? 0) === 1 ? "" : "s"}
          </span>
          <button type="button" className="ghost pm-decision-open" onClick={onOpenDetails}>
            View details
          </button>
        </div>
      ) : null}
    </li>
  );
}
