import "server-only";
import { zodTextFormat } from "openai/helpers/zod";
import { z } from "zod";
import { assemblePhrasingPrompt, type FlowModuleId } from "./conversation-flow";
import { agentModel } from "./env";
import { lockedPolicyBlock } from "./locked-policy";
import { createOpenAI } from "./openai";
import type { Citation, ReplyLanguage } from "./types";

const ReplySchema = z.object({
  reply: z.string().min(1).max(900),
});

export async function phraseWithModel(input: {
  language: ReplyLanguage;
  approvedReply: string;
  citations: Citation[];
  recentTurns?: Array<{ customerText: string; responseText: string }>;
  styleInstructions?: string;
  flowModule?: FlowModuleId;
}): Promise<{ reply: string; inputTokens: number | null; outputTokens: number | null }> {
  const client = createOpenAI();
  const recent = (input.recentTurns ?? []).slice(-6).map((turn) => ({
    customer: turn.customerText.slice(0, 400),
    agent: turn.responseText.slice(0, 500),
  }));
  const styleLine = input.styleInstructions?.trim()
    ? ` Presentation style (must not change facts or policy): ${input.styleInstructions.trim()}`
    : " Use warm, simple, conversational language.";
  const response = await client.responses.parse({
    model: agentModel(),
    store: false,
    max_output_tokens: 800,
    reasoning: { effort: "none" },
    input: [
      {
        role: "system",
        content:
          assemblePhrasingPrompt({
            moduleId: input.flowModule ?? "resolve_action",
            styleLine,
          }) +
          " " +
          lockedPolicyBlock(),
      },
      {
        role: "user",
        content: JSON.stringify({
          language: input.language,
          recentTurns: recent,
          approvedReply: input.approvedReply,
          citations: input.citations.map((citation) => citation.policyId),
        }),
      },
    ],
    text: { format: zodTextFormat(ReplySchema, "vela_reply") },
  });
  if (response.status !== "completed" || !response.output_parsed) {
    throw new Error("The agent reply was incomplete.");
  }
  return {
    reply: response.output_parsed.reply,
    inputTokens: response.usage?.input_tokens ?? null,
    outputTokens: response.usage?.output_tokens ?? null,
  };
}

export async function phraseWithModelStream(
  input: {
    language: ReplyLanguage;
    approvedReply: string;
    citations: Citation[];
    recentTurns?: Array<{ customerText: string; responseText: string }>;
    styleInstructions?: string;
    flowModule?: FlowModuleId;
  },
  onDelta?: (text: string) => void,
): Promise<{ reply: string; inputTokens: number | null; outputTokens: number | null }> {
  const client = createOpenAI();
  const recent = (input.recentTurns ?? []).slice(-6).map((turn) => ({
    customer: turn.customerText.slice(0, 400),
    agent: turn.responseText.slice(0, 500),
  }));
  const styleLine = input.styleInstructions?.trim()
    ? ` Presentation style (must not change facts or policy): ${input.styleInstructions.trim()}`
    : " Use warm, simple, conversational language.";
  const stream = await client.responses.create({
    model: agentModel(),
    store: false,
    max_output_tokens: 800,
    reasoning: { effort: "none" },
    stream: true,
    input: [
      {
        role: "system",
        content:
          assemblePhrasingPrompt({
            moduleId: input.flowModule ?? "resolve_action",
            styleLine,
          }).replace("Return JSON only.", "Return only the spoken reply text.") +
          " " +
          lockedPolicyBlock(),
      },
      {
        role: "user",
        content: JSON.stringify({
          language: input.language,
          recentTurns: recent,
          approvedReply: input.approvedReply,
          citations: input.citations.map((citation) => citation.policyId),
        }),
      },
    ],
  });

  let reply = "";
  let inputTokens: number | null = null;
  let outputTokens: number | null = null;
  for await (const event of stream) {
    if (event.type === "response.output_text.delta") {
      reply += event.delta;
      onDelta?.(reply);
    }
    if (event.type === "response.completed") {
      inputTokens = event.response.usage?.input_tokens ?? null;
      outputTokens = event.response.usage?.output_tokens ?? null;
    }
  }
  const cleaned = reply.replace(/^["'\s]+|["'\s]+$/g, "").trim();
  if (!cleaned) throw new Error("The agent reply was incomplete.");
  return { reply: cleaned, inputTokens, outputTokens };
}
