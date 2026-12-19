import type { FollowUpStatus } from "./classification";

export const OPEN_STATUSES: FollowUpStatus[] = [
  "queued",
  "waiting_pickup",
  "in_progress",
  "callback_scheduled",
  "customer_updated",
  "unreachable",
  "reopened",
];

const STATUS_LABEL: Record<FollowUpStatus, string> = {
  queued: "Waiting pickup",
  waiting_pickup: "Waiting pickup",
  callback_scheduled: "Callback scheduled",
  in_progress: "In progress",
  customer_updated: "Customer updated",
  resolved: "Resolved",
  unreachable: "Unreachable – SMS sent",
  reopened: "Reopened",
};

export function normalizeFollowUpStatus(status: FollowUpStatus | null | undefined): FollowUpStatus {
  if (!status || status === "queued") return "waiting_pickup";
  return status;
}

export function isResolvedFollowUp(status: FollowUpStatus | null | undefined): boolean {
  return status === "resolved";
}

export function isOpenFollowUp(status: FollowUpStatus | null | undefined): boolean {
  return !isResolvedFollowUp(normalizeFollowUpStatus(status));
}

export function isPendingFollowUp(status: FollowUpStatus | null | undefined): boolean {
  return isOpenFollowUp(status);
}

export function pendingLabelFor(status: FollowUpStatus | null | undefined): string {
  return STATUS_LABEL[normalizeFollowUpStatus(status)];
}

export function actionLabel(status: FollowUpStatus): string {
  if (status === "callback_scheduled") return "Callback scheduled";
  if (status === "in_progress") return "Picked up";
  if (status === "customer_updated") return "Customer updated";
  if (status === "resolved") return "Resolved";
  if (status === "unreachable") return "Unreachable – SMS sent";
  if (status === "reopened") return "Reopened";
  if (status === "waiting_pickup" || status === "queued") return "Waiting pickup";
  return "Queued";
}

export function bumpPriority(priority: string | null | undefined): string {
  const current = priority ?? "P3 Standard";
  if (current.startsWith("P1")) return current;
  if (current.startsWith("P2")) return "P1 High priority";
  if (current.startsWith("P3")) return "P2 Medium priority";
  return "P2 Medium priority";
}
