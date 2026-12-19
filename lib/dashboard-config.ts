/** Decision targets and cost estimates for the Performance dashboard. */

export const MIN_SAMPLE = 10;

export const DASHBOARD_TARGETS = {
  containmentRate: 0.6,
  customerResolutionRate: 0.7,
  repeatContactRate: 0.1,
  csatRate: 0.8,
  medianResponseMs: 1000,
  p95ResponseMs: 1500,
  humanPickupHours: 4,
  slaResolveRate: 0.9,
  writebackSuccessRate: 1,
  passRate: 0.6,
  scoredCoverage: 1,
  safetyPassRate: 1,
  needsReview: 0,
} as const;

/** Unit prices marked estimates — not invoices. */
export const COST_ESTIMATES = {
  markedAs: "estimates" as const,
  currency: "INR" as const,
  sttPerSecondInr: 0.012,
  llmInputPer1kTokensInr: 0.025,
  llmOutputPer1kTokensInr: 0.1,
  ttsPer1kCharsInr: 1.3,
};

export const RESPONSE_TIMEOUT_MS = 20_000;

export const ISSUE_LABELS: Record<string, string> = {
  refund_unreceived: "Refund not received",
  pickup_delay: "Pickup delayed",
  qc_fail: "Quality check failed",
  wrong_item: "Wrong item",
  unknown_status: "Status unavailable",
};

export const REAL_ISSUE_KEYS = Object.keys(ISSUE_LABELS);

export type TargetStatus = "green" | "amber" | "red";

export function statusAgainstTarget(
  value: number | null,
  target: number,
  direction: "higher" | "lower",
): TargetStatus | null {
  if (value === null || !Number.isFinite(value)) return null;
  if (direction === "higher") {
    if (value >= target) return "green";
    if (value >= target * 0.85) return "amber";
    return "red";
  }
  if (value <= target) return "green";
  if (value <= target * 1.15) return "amber";
  return "red";
}
