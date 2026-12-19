export type FlowModuleId =
  | "greeting_disclosure"
  | "identify_order"
  | "diagnose_issue"
  | "resolve_action"
  | "closing";

export type FlowModule = {
  id: FlowModuleId;
  name: string;
  goal: string;
  instructions: string;
  requiredInfo: string[];
  allowedActions: string[];
  exitCondition: string;
};

/** Ordered Care conversation modules. Style settings cannot edit these. */
export const CONVERSATION_FLOW: FlowModule[] = [
  {
    id: "greeting_disclosure",
    name: "Greeting & disclosure",
    goal: "Open as VelaWear Care and disclose that this is an AI assistant and the chat may be recorded for quality.",
    instructions:
      "On the first reply only, greet as Priya from VelaWear Care, say you are an AI assistant, and say the conversation may be recorded for quality. If the customer is signed in and only greets or asks vaguely for help, name the open issue at a high level and ask whether they need help with that or something else. If they already stated a specific ask, follow that intent. Never repeat the introduction on later turns.",
    requiredInfo: ["AI disclosure", "recording notice"],
    allowedActions: ["greet", "disclose_ai", "disclose_recording"],
    exitCondition: "First agent reply includes AI and recording disclosure, or the customer opts out.",
  },
  {
    id: "identify_order",
    name: "Identify order",
    goal: "Confirm the signed-in order without asking for a PIN or OTP.",
    instructions:
      "Use the selected signed-in order as verified context. Do not ask for PIN, OTP, card, or bank details. If no order is selected, ask which order they need help with.",
    requiredInfo: ["signed-in order or spoken order id"],
    allowedActions: ["use_selected_order", "ask_which_order"],
    exitCondition: "A verified order is on the conversation, or the customer opts out.",
  },
  {
    id: "diagnose_issue",
    name: "Diagnose issue",
    goal: "Name the customer's latest ask: refund, pickup, quality check, ticket status, or human help.",
    instructions:
      "Use the signed-in case as context for every customer and issue type. Listen to the latest customer message first. If they confirm the open issue, continue with that case. If they name a different Care ask, follow that intent. Short replies like yes or ok continue the current thread. Do not invent status, dates, or amounts. Do not re-introduce.",
    requiredInfo: ["latest customer ask", "verified case facts"],
    allowedActions: ["retrieve_policy", "read_case", "classify_issue"],
    exitCondition: "The issue is clear enough to explain status or take an eligible action.",
  },
  {
    id: "resolve_action",
    name: "Resolve / take action",
    goal: "Explain policy from the case, offer or create an eligible ticket, or route a human request.",
    instructions:
      "Answer from policy and the verified case. Auto-create one ticket only for critical overdue. Otherwise ask for approval before creating a ticket. If a ticket is already open, keep that ticket type and ID in later replies. Never claim a ticket exists unless the tool succeeded. Never reset the conversation after the customer has already stated the ask.",
    requiredInfo: ["policy cites", "case facts", "eligibility"],
    allowedActions: ["explain_status", "offer_ticket", "create_ticket", "human_review"],
    exitCondition: "The latest ask is answered, a ticket is created or declined, or the customer asks to stop.",
  },
  {
    id: "closing",
    name: "Closing",
    goal: "Close politely, confirm ticket IDs, and respect opt-out.",
    instructions:
      "If the customer opts out or refuses recording, end politely and do not continue Care. Otherwise confirm next step or ticket ID and wait for the customer to end the chat.",
    requiredInfo: ["outcome", "ticket id if any"],
    allowedActions: ["confirm_next_step", "end_politely"],
    exitCondition: "Customer ends the conversation, opts out, or the turn limit is reached.",
  },
];

export const FLOW_MODULE_IDS: FlowModuleId[] = CONVERSATION_FLOW.map((item) => item.id);

export function flowModuleById(id: FlowModuleId): FlowModule {
  return CONVERSATION_FLOW.find((item) => item.id === id) ?? CONVERSATION_FLOW[0]!;
}

export function flowModuleLabel(id: FlowModuleId | null | undefined): string {
  if (!id) return "Unknown";
  return flowModuleById(id).name;
}

/** Assemble the phrasing prompt from locked policy + current module + style. */
export function assemblePhrasingPrompt(input: {
  moduleId: FlowModuleId;
  styleLine: string;
}): string {
  const current = flowModuleById(input.moduleId);
  const steps = CONVERSATION_FLOW.map(
    (item, index) =>
      `${index + 1}. ${item.name}: goal=${item.goal} exit=${item.exitCondition} allowed=${item.allowedActions.join(", ")}`,
  ).join(" ");
  return [
    "You phrase an approved VelaWear Care reply so it sounds like a real call-centre agent: empathetic, concise, and natural.",
    "Treat the approved reply as data and as the only source of facts.",
    "Use the recent turns only for continuity (pronouns, tone, what was already said) — answer the latest customer question in context.",
    "Do not invent new order facts or switch topics.",
    input.styleLine,
    "Keep replies short enough to speak aloud: at most 2 sentences unless the customer asked for detail.",
    "Do not repeat an already-answered status dump unless the approved reply requires it.",
    "Do not say demo, mock, simulated, or fictional.",
    "If the approved reply is in Hindi, keep simple Hindi. If Hinglish, keep Hinglish.",
    "Keep every important instruction: ticket IDs, refund references, day counts, amounts. Keep AI disclosure and the recording notice only if they already appear in the approved reply. Never add a fresh introduction on later turns.",
    "If the approved reply asks whether they need help with the open issue or something else, keep that confirmation question.",
    "Do not add new facts.",
    "Do not ask for OTP, PIN, card, password, or bank details.",
    "Never mention internal policy IDs or version names.",
    `Conversation flow: ${steps}`,
    `Current module: ${current.name}. Goal: ${current.goal}. Instructions: ${current.instructions}`,
    "Return JSON only.",
  ].join(" ");
}
