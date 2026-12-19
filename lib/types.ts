import type { AgentStyleSettings } from "./agent-settings";
import type { CallOutcome, TicketWriteback } from "./call-platform";
import type { FlowModuleId } from "./conversation-flow";
import type { CriterionId, EscalationType } from "./constants";


export type LanguageMode = "en" | "hi" | "auto";
export type ReplyLanguage = "en" | "hi" | "hinglish";
export type LanguageLabel = ReplyLanguage | "uncertain";
export type QaStatus = "pass" | "partial" | "fail" | "not_assessable" | "not_applicable";
export type PaymentMethod = "prepaid" | "cod";

export type PolicyChunk = {
  id: string;
  version: string;
  topic: string;
  applies_to: string[];
  text: string;
};

export type CaseRecord = {
  alias: string;
  orderId: string;
  customerId: string;
  pin: string;
  product: string;
  productId: string;
  amountInr: number;
  paymentMethod: PaymentMethod;
  finalSale: boolean;
  issue: string;
  caseState: string;
  priorContacts: number;
  situation: string;
  returnRequest: {
    accepted: boolean | null;
    pickupStatus: "pending" | "picked" | "not_applicable" | "unknown";
    pickupWorkingDaysElapsed: number | null;
    inspectionStatus: "passed" | "failed" | "pending" | "unknown" | "not_started";
    inspectionReason: string | null;
  };
  refund: {
    initiated: boolean | null;
    reference: string | null;
    workingDaysSinceInitiation: number | null;
    received: boolean | null;
    destination: "original_payment" | "bank_transfer" | "wallet" | null;
  };
};

export type ToolFact = Record<string, string | number | boolean | null>;

export type ToolCall = {
  name: "get_order" | "get_return" | "get_refund";
  available: boolean;
  reason: string | null;
  facts: ToolFact | null;
};

export type Citation = {
  policyId: string;
  version: string;
  quote: string;
};

export type RetrievedPolicy = PolicyChunk & { score: number; quote: string };

export type SpeechTrace = {
  status: "not_requested" | "muted" | "generated" | "error" | "not_configured";
  voice: string | null;
  latencyMs: number | null;
  playback: "not_played" | "played" | "error" | null;
};

export type ConversationTurn = {
  id: string;
  at: string;
  customerText: string;
  corrected: boolean;
  originalTranscript: string | null;
  stt: {
    latencyMs: number | null;
    durationSeconds: number | null;
    format: string | null;
    detectedLanguages: string[];
  } | null;
  language: LanguageLabel;
  normalizedQuery: string;
  retrievalMs: number;
  retrieved: RetrievedPolicy[];
  tools: ToolCall[];
  verified: boolean;
  disclosed: boolean;
  responseText: string;
  responseSource: "template" | "model";
  citations: Citation[];
  uncertainties: string[];
  proposedAction: EscalationType | null;
  approval: { approved: boolean; at: string } | null;
  ticket: { ticketId: string; created: boolean; type: EscalationType } | null;
  speech: SpeechTrace;
  latency: {
    stt: number | null;
    retrieval: number;
    model: number | null;
    tts: number | null;
    total: number | null;
    /** Time from customer speech end to first agent audio, when streaming playback recorded it. */
    speakStartMs?: number | null;
  };
  usage: {
    inputTokens: number | null;
    outputTokens: number | null;
    audioSeconds: number | null;
  };
  constraints: {
    allowedReferences: string[];
    allowedAmounts: number[];
    allowedDayCounts: number[];
  };
};

export type ConversationState = {
  languageMode: LanguageMode;
  languagePreference: ReplyLanguage | null;
  selectedOrderId: string | null;
  scenarioId: string | null;
  verifiedOrderId: string | null;
  pendingAction: EscalationType | null;
  ticketId: string | null;
  ticketType: EscalationType | null;
  toolFailure: boolean;
  liveSentiment: string | null;
  liveIssueFocus: string | null;
  livePriorityBoost: number;
  flowModule: FlowModuleId;
  optedOut: boolean;
  /** True after we asked whether to help with the signed-in open issue or something else. */
  awaitingIssueConfirm: boolean;
  interruptions: number;
  callOutcome: CallOutcome | null;
  droppedAtModule: FlowModuleId | null;
  writeback: Partial<TicketWriteback> | null;
  writebackStatus: "success" | "failed" | null;
  writebackMissing: string[];
  turns: ConversationTurn[];
};

export type PersistedSession = ConversationState & {
  id: string;
  createdAt: string;
  updatedAt: string;
  ended: boolean;
  source: "live" | "simulated";
  customerId?: string | null;
  /** Frozen PM style settings for this conversation only. */
  agentStyle?: AgentStyleSettings | null;
};

export type FeedbackSatisfaction = "yes" | "no";
export type FeedbackResolution = "yes" | "partly" | "no";
export type FeedbackStatus = "submitted" | "skipped";

export type ConversationFeedback = {
  id: string;
  sessionId: string;
  customerId: string | null;
  orderId: string | null;
  createdAt: string;
  updatedAt: string;
  status: FeedbackStatus;
  satisfied: FeedbackSatisfaction | null;
  resolved: FeedbackResolution | null;
  comment: string | null;
};

export type PastConversationEntry = {
  sessionId: string | null;
  customerId: string;
  orderId: string | null;
  productName: string | null;
  productId: string | null;
  issue: string | null;
  priority: string | null;
  status: string | null;
  resolution: string | null;
  nextAction: string | null;
  ticketId: string | null;
  when: string;
  channel: string;
  summary: string;
  outcome: string;
  savedAt: string;
  transcript: Array<{ role: "customer" | "agent"; text: string; at: string }>;
  actions: string[];
  feedback: {
    status: "submitted" | "skipped" | "none";
    satisfied: string | null;
    resolved: string | null;
    comment: string | null;
  } | null;
  readOnly: true;
};

export type FixturePastConversation = {
  when: string;
  channel: string;
  summary: string;
  outcome: string;
  orderId?: string | null;
  productName?: string | null;
  productId?: string | null;
  issue?: string | null;
  priority?: string | null;
  status?: string | null;
  resolution?: string | null;
  nextAction?: string | null;
  ticketId?: string | null;
  transcript?: Array<{ role: "customer" | "agent"; text: string; at: string }>;
  actions?: string[];
  feedback?: PastConversationEntry["feedback"];
};

export type ScoreView = {
  headline: number | null;
  label: "score" | "no_score" | "incomplete" | "needs_review";
  coverage: number | null;
  assessedWeight: number;
  applicableWeight: number;
  reason: string;
};

export type CriterionResult = {
  criterion: CriterionId;
  status: QaStatus;
  weight: number;
  rationale: string;
  evidence: Array<{ label: string; quote: string }>;
  source: "deterministic" | "ai_judge" | "human";
};

export type TicketStatus = "open" | "created_mock" | "resolved";

export type CallbackAttempt = {
  at: string;
  actor: string;
  outcome: "answered" | "no_answer";
};

export type MockTicket = {
  ticket_id: string;
  order_id: string;
  case_alias: string;
  type: EscalationType;
  destination: string;
  status: TicketStatus;
  idempotency_key: string;
  created_at: string;
  customer_id?: string;
  assigned_team?: string;
  assigned_queue?: string;
  handler?: string;
  priority?: string;
  problem_class?: string;
  problem_label?: string;
  intent?: string;
  escalation?: string;
  summary?: string;
  follow_up_action?: string;
  follow_up_status?:
    | "queued"
    | "waiting_pickup"
    | "callback_scheduled"
    | "in_progress"
    | "customer_updated"
    | "resolved"
    | "unreachable"
    | "reopened";
  follow_up_at?: string | null;
  follow_up_note?: string | null;
  manager_name?: string;
  manager_role?: string;
  assignee_id?: string;
  assignee_name?: string;
  assignee_role?: string;
  assignee_seniority?: "senior" | "specialist";
  assignment_reason?: string;
  action_log?: TicketAction[];
  human_requested?: boolean;
  handoff_reason?: string;
  handoff_note?: string;
  policy_rule?: string;
  customer_sentiment?: string;
  session_id?: string | null;
  picked_up_at?: string | null;
  first_callback_at?: string | null;
  resolved_at?: string | null;
  reopened_at?: string | null;
  reopen_count?: number;
  callback_at?: string | null;
  callback_attempts?: CallbackAttempt[];
  resolution_reason?: string | null;
  escalated_to_manager?: boolean;
  sample?: boolean;
  sample_version?: string;
};

export type TicketAction = {
  at: string;
  actor: string;
  action: string;
  note: string;
};

export type UsageView = {
  inputTokens: number;
  outputTokens: number;
  audioSeconds: number;
};

export type EvalRun = {
  id: string;
  sessionId: string;
  scenarioId: string | null;
  source: "live" | "simulated";
  createdAt: string;
  policyVersion: string;
  rubricVersion: string;
  models: { agent: string | null; transcription: string | null; tts: string | null };
  score: ScoreView;
  originalScore: ScoreView;
  criteria: CriterionResult[];
  failureStage: string | null;
  uncertainties: string[];
  humanNote: string | null;
  pronunciationNote: string | null;
  aiJudge: boolean;
  handoffOffered: boolean;
  latencyMs: number | null;
  usage: UsageView;
};

export type LimitStatus = {
  liveAvailable: boolean;
  agentModel: string;
  transcriptionModel: string;
  ttsModel: string;
  ttsVoice: string;
  policyVersion: string;
  rubricVersion: string;
  agentUsed: number;
  agentMax: number;
  transcriptionUsed: number;
  transcriptionMax: number;
  speechUsed: number;
  speechMax: number;
  inFlight: boolean;
};
