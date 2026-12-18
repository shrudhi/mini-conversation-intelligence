import { getPolicy } from "./cases";

const TOPIC_NAMES: Record<string, string> = {
  return_window: "Return window",
  final_sale: "Final-sale / non-returnable items",
  pickup: "Return pickup SLA",
  refund_initiation: "Refund start after inspection",
  inspection_failed: "Failed quality inspection",
  prepaid_refund: "Prepaid refund window",
  cod_refund: "COD refund window",
  verification: "Security-policy",
  confidentiality: "Confidentiality",
  priority_history: "Priority & repeat-contact handling",
  escalation: "Ticket escalation rules",
};

/** Fallback names when a policy ID is missing from fixtures. */
const ID_FALLBACKS: Record<string, string> = {
  "SEC-01": "Security-policy",
  "SEC-02": "Confidentiality",
  "RET-01": "Return window",
  "PAY-01": "Prepaid refund window",
  "PAY-02": "COD refund window",
  "ACT-01": "Ticket escalation",
  "CX-01": "Priority handling",
};

/** Human-readable name for a policy ID such as SEC-01. */
export function policyDisplayName(id: string): string {
  const policy = getPolicy(id);
  if (!policy) return ID_FALLBACKS[id] ?? sensibleFallback(id);
  return TOPIC_NAMES[policy.topic] ?? ID_FALLBACKS[id] ?? titleCase(policy.topic.replaceAll("_", " "));
}

function sensibleFallback(id: string): string {
  if (id.startsWith("SEC-")) return "Security-policy";
  if (id.startsWith("RET-")) return "Return policy";
  if (id.startsWith("PAY-")) return "Refund timing";
  if (id.startsWith("ACT-")) return "Escalation";
  if (id.startsWith("CX-")) return "Care priority";
  return id;
}

export function formatPolicyList(ids: string[]): string {
  if (ids.length === 0) return "";
  return ids.map((id) => `${id} (${policyDisplayName(id)})`).join(", ");
}

function titleCase(value: string): string {
  return value.replace(/\b\w/g, (char) => char.toUpperCase());
}

/** Extract policy IDs like SEC-01 / PAY-02 from free text. */
export function extractPolicyIds(text: string): string[] {
  const matches = text.match(/\b(?:RET|PAY|SEC|ACT|CX)-\d{2}\b/g) ?? [];
  return [...new Set(matches)];
}
