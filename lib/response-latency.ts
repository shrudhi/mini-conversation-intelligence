import { RESPONSE_TIMEOUT_MS } from "./dashboard-config";
import type { ConversationTurn, PersistedSession } from "./types";

export type TurnLatencyClass =
  | { kind: "response"; ms: number }
  | { kind: "timed_out"; ms: number | null; reason: string }
  | { kind: "incomplete"; reason: string };

/**
 * Time from the customer finishing speaking to the agent starting to speak.
 * STT here is transcription after speech ends — not the customer's speaking time.
 * audioSeconds / recording duration are never added.
 */
export function classifyTurnLatency(turn: ConversationTurn): TurnLatencyClass {
  const stt = turn.latency.stt ?? 0;
  const retrieval = turn.latency.retrieval ?? 0;
  const model = turn.latency.model;
  const tts = turn.latency.tts;
  const speechStatus = turn.speech?.status;

  if (speechStatus === "error") {
    return { kind: "timed_out", ms: tts, reason: "Speech generation failed before the agent could start speaking." };
  }

  const spoke = speechStatus === "generated" || typeof tts === "number";
  if (spoke && (typeof tts !== "number" || tts < 0)) {
    return { kind: "timed_out", ms: null, reason: "The agent never produced a speak-start time." };
  }

  if (model === null && turn.responseSource === "model") {
    return { kind: "incomplete", reason: "The model reply never finished." };
  }

  const wait =
    typeof turn.latency.speakStartMs === "number"
      ? turn.latency.speakStartMs
      : stt + retrieval + (model ?? 0) + (typeof tts === "number" ? tts : 0);
  if (wait >= RESPONSE_TIMEOUT_MS) {
    return { kind: "timed_out", ms: wait, reason: "The turn waited 20s or more before the agent could start speaking." };
  }
  if (!spoke && speechStatus === "not_requested" && model === null && stt === 0) {
    return { kind: "incomplete", reason: "The turn has no response timing." };
  }
  return { kind: "response", ms: wait };
}

export function collectResponseLatencies(sessions: PersistedSession[]): {
  responseMs: number[];
  timedOutTurns: number;
  timedOutReasons: string[];
} {
  const responseMs: number[] = [];
  const timedOutReasons: string[] = [];
  let timedOutTurns = 0;
  for (const session of sessions) {
    for (const turn of session.turns) {
      const classified = classifyTurnLatency(turn);
      if (classified.kind === "response") responseMs.push(classified.ms);
      if (classified.kind === "timed_out") {
        timedOutTurns += 1;
        timedOutReasons.push(classified.reason);
      }
    }
  }
  return { responseMs, timedOutTurns, timedOutReasons };
}
