"use client";

import { useEffect, useRef, useState } from "react";
import { FeedbackModal } from "@/components/feedback-modal";
import { AGENT_AVATAR_SRC, customerAvatarSrc } from "@/lib/avatars";
import { outcomeFromConversation } from "@/lib/conversation-outcome";
import { formatSentimentLabel } from "@/lib/intent";

async function readJsonResponse(response: Response): Promise<Record<string, unknown>> {
  const text = await response.text();
  if (!text) return {};
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    // Tolerate accidental NDJSON (first JSON line) from proxies or older builds.
    const firstLine = text.split("\n").map((line) => line.trim()).find(Boolean);
    if (firstLine) {
      try {
        return JSON.parse(firstLine) as Record<string, unknown>;
      } catch {
        /* fall through */
      }
    }
    return { error: response.ok ? "Unexpected response from the server." : "The server could not process that request." };
  }
}

type Priority = {
  level: "P1" | "P2" | "P3";
  score: number;
  label: string;
  reasons: string[];
  recommendedNextStep: string;
  decisionHint: string;
  sentiment?: string;
  issueFocus?: string;
};

type AgentTurnPayload = {
  error?: string;
  sessionId?: string;
  turnId?: string;
  reply?: string;
  simulated?: boolean;
  pendingApproval?: string | null;
  ticket?: { type?: string; ticketId?: string; created?: boolean } | null;
  ticketId?: string | null;
  ticketType?: string | null;
  liveSentiment?: string | null;
  liveIssueFocus?: string | null;
  livePriority?: Priority | null;
  classification?: IssueClassification | null;
  ticketDetail?: TicketDetail | null;
  session?: Record<string, unknown>;
  optedOut?: boolean;
  ended?: boolean;
};

type IssueClassification = {
  problemLabel: string;
  intent: string;
  customerExperience: { summary: string; sentiment: string };
  escalation: { label: string; level: string };
  priority: Priority;
  handlerLabel: string;
  assignedTeam: string;
  ticketNeeded: boolean;
  followUpAction: string;
  humanSummary: string;
};

type TicketDetail = {
  ticket_id: string;
  type: string;
  assigned_team?: string;
  destination?: string;
  priority?: string;
  problem_label?: string;
  summary?: string;
  follow_up_action?: string;
  follow_up_status?: string;
  follow_up_note?: string | null;
  manager_name?: string;
  manager_role?: string;
  assignee_name?: string;
  assignee_role?: string;
  assignment_reason?: string;
  status: string;
};

type PastConversation = {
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

type WorkspaceCard = {
  customerId: string;
  customerName: string;
  avatarUrl?: string;
  city: string;
  segment: string;
  behavior: string;
  preferredLanguage: string;
  escalationLevel: number;
  memberSince: string;
  pastIssues: Array<{ orderId: string; type: string; outcome: string; when: string }>;
  pastConversations: PastConversation[];
  orderId: string;
  pin: string;
  product: string;
  productId: string;
  paymentMethod: string;
  issue: string;
  caseState: string;
  situation: string;
  title: string;
  customerProblem: string;
  whatToSay: string;
  trySaying: string[];
  whatAgentShouldDo: string;
  actionType: string;
  whyDifferent: string;
  priority: Priority;
  amountLabel: string;
  lastSessionSavedAt?: string | null;
  classification?: IssueClassification;
  openTicket?: TicketDetail | null;
  activeIncident?: {
    ticketId: string;
    assignedTeam: string;
    ticketStatus: string;
    followUpStatus: string;
    followUpLabel: string;
    expectedCallbackAt?: string | null;
  } | null;
};

type CustomerOption = {
  customerId: string;
  name: string;
  city: string;
  segment: string;
  orderIds: string[];
  preferredLanguage: string;
};

type Status = {
  liveAvailable: boolean;
  agentModel: string;
  transcriptionModel: string;
  ttsModel: string;
  policyVersion: string;
  agentUsed: number;
  agentMax: number;
  transcriptionUsed: number;
  transcriptionMax: number;
  speechUsed: number;
  speechMax: number;
  customers: CustomerOption[];
  cards: WorkspaceCard[];
};

type ChatMessage = { id: string; role: "customer" | "agent"; text: string; simulated?: boolean };
type Phase = "idle" | "recording" | "transcribing" | "review";
type Outcome = { nextStep: string; decision: string; priorityNote: string };

export function VoiceAgent({
  onOpenDashboard,
  bootstrap = null,
  onSignOut,
}: {
  onOpenDashboard: (sessionId: string) => void;
  bootstrap?: { customerId: string; orderId: string } | null;
  onSignOut?: () => void;
}) {
  const [status, setStatus] = useState<Status | null>(null);
  const [signedIn, setSignedIn] = useState(false);
  const [customerId, setCustomerId] = useState("CUST-1001");
  const [orderId, setOrderId] = useState("VW-1001");
  const [card, setCard] = useState<WorkspaceCard | null>(null);
  const [languageMode, setLanguageMode] = useState<"en" | "hi" | "auto">("auto");
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [sessionSnapshot, setSessionSnapshot] = useState<Record<string, unknown> | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [originalTranscript, setOriginalTranscript] = useState<string | null>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [seconds, setSeconds] = useState(0);
  const [format, setFormat] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);
  const [pending, setPending] = useState<string | null>(null);
  const [ticketType, setTicketType] = useState<string | null>(null);
  const [ticketId, setTicketId] = useState<string | null>(null);
  const [classification, setClassification] = useState<IssueClassification | null>(null);
  const [ticketDetail, setTicketDetail] = useState<TicketDetail | null>(null);
  const [followUpBusy, setFollowUpBusy] = useState(false);
  const [verified, setVerified] = useState(false);
  const [busy, setBusy] = useState(false);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [turnCount, setTurnCount] = useState(0);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [conversationEnded, setConversationEnded] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [feedbackBusy, setFeedbackBusy] = useState(false);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const [feedbackConfirmation, setFeedbackConfirmation] = useState<string | null>(null);
  const [feedbackRecorded, setFeedbackRecorded] = useState<"none" | "submitted" | "skipped">("none");
  const [savedAtLabel, setSavedAtLabel] = useState<string | null>(null);
  const [archiveEntry, setArchiveEntry] = useState<PastConversation | null>(null);
  const feedbackLockRef = useRef(false);
  const draftRef = useRef<HTMLTextAreaElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const pcmContextRef = useRef<AudioContext | null>(null);
  const speechGenerationRef = useRef(0);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const discardRef = useRef(false);
  const autoSendAfterRecordRef = useRef(false);
  const phaseRef = useRef<Phase>("idle");
  const timerRef = useRef<number | null>(null);
  const secondsRef = useRef(0);
  const sttRef = useRef<{ latencyMs: number; durationSeconds: number | null; format: string | null; detectedLanguages: string[] } | null>(null);
  const bargeStreamRef = useRef<MediaStream | null>(null);
  const bargeCtxRef = useRef<AudioContext | null>(null);
  const bargeRafRef = useRef<number | null>(null);

  function setPhaseSafe(next: Phase) {
    phaseRef.current = next;
    setPhase(next);
  }

  useEffect(() => {
    void fetch("/api/status")
      .then((response) => response.json())
      .then((payload: Status) => setStatus(payload))
      .catch(() => setError("The local status check did not finish."));
  }, []);

  useEffect(() => {
    void fetch("/api/settings")
      .then((response) => response.json())
      .then((payload: { settings?: { languageMode?: "en" | "hi" | "auto" } }) => {
        const mode = payload.settings?.languageMode;
        if (mode === "en" || mode === "hi" || mode === "auto") setLanguageMode(mode);
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!bootstrap?.customerId || !bootstrap.orderId) return;
    if (signedIn && card?.customerId === bootstrap.customerId && card.orderId === bootstrap.orderId) return;
    setCustomerId(bootstrap.customerId);
    setOrderId(bootstrap.orderId);
    void signIn(bootstrap.customerId, bootstrap.orderId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bootstrap?.customerId, bootstrap?.orderId]);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      if (audioUrl) URL.revokeObjectURL(audioUrl);
    };
  }, [audioUrl]);

  const livePriority = card
    ? outcomeFromConversation({
        verified: true,
        ticketId,
        ticketType,
        pendingAction: pending,
        turnCount,
        priority: card.priority,
      })
    : null;

  async function signIn(nextCustomerId = customerId, nextOrderId = orderId) {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ customerId: nextCustomerId, orderId: nextOrderId }),
      });
      const payload = (await response.json()) as { error?: string; card?: WorkspaceCard };
      if (!response.ok || !payload.card) {
        setError(payload.error || "Sign-in failed.");
        return;
      }
      setCustomerId(payload.card.customerId);
      setOrderId(payload.card.orderId);
      setCard(payload.card);
      // Language for new chats comes from PM Agent settings (loaded separately), not customer preference.
      setSignedIn(true);
      resetConversation(false);
      setVerified(true);
      setOutcome(null);
      setClassification(payload.card.classification ?? null);
      setTicketDetail(payload.card.openTicket ?? null);
      if (payload.card.openTicket?.ticket_id) setTicketId(payload.card.openTicket.ticket_id);
      if (payload.card.openTicket?.type) setTicketType(payload.card.openTicket.type);
    } catch {
      setError("Sign-in did not finish.");
    } finally {
      setBusy(false);
    }
  }

  async function takeFollowUp(status: "callback_scheduled" | "in_progress" | "customer_updated") {
    const id = ticketDetail?.ticket_id || ticketId;
    if (!id) return;
    setFollowUpBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/tickets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ticketId: id, status }),
      });
      const payload = (await response.json()) as { error?: string; ticket?: TicketDetail };
      if (!response.ok || !payload.ticket) {
        setError(payload.error || "Follow-up could not be saved.");
        return;
      }
      setTicketDetail(payload.ticket);
      await refreshProfileCard();
    } catch {
      setError("Follow-up could not be saved.");
    } finally {
      setFollowUpBusy(false);
    }
  }

  async function refreshProfileCard() {
    if (!customerId || !orderId) return;
    const response = await fetch("/api/status", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ customerId, orderId }),
    });
    const payload = (await response.json()) as { card?: WorkspaceCard };
    if (payload.card) {
      setCard(payload.card);
      setTicketDetail(payload.card.openTicket ?? null);
    }
  }

  function resetConversation(clearCard: boolean) {
    setSessionId(null);
    setSessionSnapshot(null);
    setMessages([]);
    setDraft("");
    setOriginalTranscript(null);
    setPending(null);
    setTicketType(null);
    setTicketId(null);
    setClassification(null);
    setTicketDetail(null);
    setFollowUpBusy(false);
    setVerified(false);
    setTurnCount(0);
    setPhaseSafe("idle");
    setConversationEnded(false);
    setFeedbackOpen(false);
    setFeedbackBusy(false);
    setFeedbackError(null);
    setFeedbackConfirmation(null);
    setFeedbackRecorded("none");
    setSavedAtLabel(null);
    feedbackLockRef.current = false;
    if (clearCard) setCard(null);
    // Pick up latest PM language defaults for the next conversation only.
    void fetch("/api/settings")
      .then((response) => response.json())
      .then((payload: { settings?: { languageMode?: "en" | "hi" | "auto" } }) => {
        const mode = payload.settings?.languageMode;
        if (mode === "en" || mode === "hi" || mode === "auto") setLanguageMode(mode);
      })
      .catch(() => undefined);
  }

  function signOut() {
    setSignedIn(false);
    resetConversation(true);
    setOutcome(null);
    onSignOut?.();
  }

  function stopBargeInWatch() {
    if (bargeRafRef.current) {
      window.cancelAnimationFrame(bargeRafRef.current);
      bargeRafRef.current = null;
    }
    bargeStreamRef.current?.getTracks().forEach((track) => track.stop());
    bargeStreamRef.current = null;
    if (bargeCtxRef.current) {
      void bargeCtxRef.current.close().catch(() => undefined);
      bargeCtxRef.current = null;
    }
  }

  function stopAgentSpeech() {
    speechGenerationRef.current += 1;
    stopBargeInWatch();
    const audio = audioRef.current;
    if (audio) {
      audio.pause();
      audio.currentTime = 0;
    }
    const pcm = pcmContextRef.current;
    if (pcm) {
      void pcm.close().catch(() => undefined);
      pcmContextRef.current = null;
    }
  }

  async function logInterruption() {
    if (!sessionId) return;
    try {
      const response = await fetch("/api/interrupt", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId, session: sessionSnapshot }),
      });
      const payload = (await response.json()) as { session?: Record<string, unknown> };
      if (payload.session) setSessionSnapshot(payload.session);
    } catch {
      // Keep the chat going even if the interruption log fails.
    }
  }

  async function startBargeInWatch() {
    stopBargeInWatch();
    if (muted || !navigator.mediaDevices?.getUserMedia) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      bargeStreamRef.current = stream;
      const ctx = new AudioContext();
      bargeCtxRef.current = ctx;
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      source.connect(analyser);
      const data = new Uint8Array(analyser.fftSize);
      let hotMs = 0;
      let last = performance.now();
      const tick = () => {
        analyser.getByteTimeDomainData(data);
        let sum = 0;
        for (const value of data) {
          const centered = (value - 128) / 128;
          sum += centered * centered;
        }
        const rms = Math.sqrt(sum / data.length);
        const now = performance.now();
        hotMs = rms > 0.045 ? hotMs + (now - last) : 0;
        last = now;
        if (hotMs >= 280) {
          stopAgentSpeech();
          void logInterruption();
          void startRecording();
          return;
        }
        bargeRafRef.current = window.requestAnimationFrame(tick);
      };
      bargeRafRef.current = window.requestAnimationFrame(tick);
    } catch {
      stopBargeInWatch();
    }
  }

  async function startRecording() {
    setError(null);
    discardRef.current = false;
    autoSendAfterRecordRef.current = false;
    stopAgentSpeech();
    if (!navigator.mediaDevices?.getUserMedia) {
      setError("This browser does not expose a microphone. You can still type a message and send it.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const preferred = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"];
      const mime = preferred.find((item) => MediaRecorder.isTypeSupported(item)) ?? "";
      const recorder = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
      chunksRef.current = [];
      let stopped = false;
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunksRef.current.push(event.data);
      };
      recorder.onerror = () => {
        stream.getTracks().forEach((track) => track.stop());
        if (timerRef.current) window.clearInterval(timerRef.current);
        recorderRef.current = null;
        setPhaseSafe("idle");
        setSeconds(0);
        setError("Recording failed in this browser. Type your message and send it instead.");
      };
      recorder.onstop = () => {
        if (stopped) return;
        stopped = true;
        stream.getTracks().forEach((track) => track.stop());
        if (timerRef.current) window.clearInterval(timerRef.current);
        recorderRef.current = null;
        const mimeType = recorder.mimeType || mime || "audio/webm";
        const blob = new Blob(chunksRef.current, { type: mimeType });
        chunksRef.current = [];
        if (discardRef.current) {
          autoSendAfterRecordRef.current = false;
          setPhaseSafe("idle");
          setSeconds(0);
          return;
        }
        if (blob.size < 256) {
          setPhaseSafe("idle");
          setSeconds(0);
          setError("The recording was empty. Hold the mic for a moment, then tap Send — or type the message.");
          return;
        }
        const hitLimit = secondsRef.current >= 59;
        autoSendAfterRecordRef.current = true;
        void transcribe(blob, mimeType, hitLimit);
      };
      recorderRef.current = recorder;
      // Timeslice keeps chunks flowing so stop() always has audio to send.
      recorder.start(250);
      setFormat(recorder.mimeType || mime || "audio/webm");
      setPhaseSafe("recording");
      setSeconds(0);
      secondsRef.current = 0;
      timerRef.current = window.setInterval(() => {
        secondsRef.current += 1;
        setSeconds(secondsRef.current);
        if (secondsRef.current >= 59) {
          autoSendAfterRecordRef.current = true;
          stopRecording();
        }
      }, 1000);
    } catch {
      setError("Microphone permission was blocked. You can type the message instead.");
    }
  }

  function stopRecording() {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    const recorder = recorderRef.current;
    if (!recorder) {
      if (phaseRef.current === "recording") {
        setPhaseSafe("idle");
        setError("Recording stopped unexpectedly. Tap the microphone and try again.");
      }
      return;
    }
    if (recorder.state === "inactive") {
      recorderRef.current = null;
      if (phaseRef.current === "recording") {
        setPhaseSafe("idle");
        setError("Recording stopped unexpectedly. Tap the microphone and try again.");
      }
      return;
    }
    try {
      if (recorder.state === "recording") recorder.requestData();
    } catch {
      // Some browsers throw if requestData is called at the wrong time; stop() still works.
    }
    try {
      recorder.stop();
    } catch {
      recorderRef.current = null;
      setPhaseSafe("idle");
      setError("Could not stop the recorder. Type your message and send it instead.");
    }
  }

  function cancelRecording() {
    discardRef.current = true;
    autoSendAfterRecordRef.current = false;
    stopRecording();
    setDraft("");
    setOriginalTranscript(null);
    sttRef.current = null;
    setPhaseSafe("idle");
    setSeconds(0);
    setError(null);
  }

  function finishVoiceAndSend() {
    if (phaseRef.current !== "recording" && phase !== "recording") return;
    discardRef.current = false;
    autoSendAfterRecordRef.current = true;
    setError(null);
    const recorder = recorderRef.current;
    if (!recorder || recorder.state === "inactive") {
      recorderRef.current = null;
      setPhaseSafe("idle");
      setError("Recording was not active. Tap the microphone and try again.");
      return;
    }
    // Immediate UI feedback — MediaRecorder.onstop is async and can look like a no-op.
    setPhaseSafe("transcribing");
    stopRecording();
  }

  async function transcribe(blob: Blob, mime: string, hitLimit: boolean) {
    setPhaseSafe("transcribing");
    const extension = mime.includes("mp4") ? "m4a" : "webm";
    const file = new File([blob], `turn.${extension}`, { type: mime });
    const form = new FormData();
    form.set("file", file);
    form.set("language", languageMode);
    // MediaRecorder webm/mp4 often has no duration metadata — send the mic timer length.
    form.set("durationSeconds", String(Math.max(1, secondsRef.current || 1)));
    const started = Date.now();
    const shouldAutoSend = autoSendAfterRecordRef.current;
    autoSendAfterRecordRef.current = false;
    try {
      const response = await fetch("/api/transcribe", { method: "POST", body: form });
      const payload = (await response.json()) as {
        text?: string;
        error?: string;
        languages?: string[];
        durationSeconds?: number;
        format?: string;
        latencyMs?: number;
      };
      if (!response.ok || !payload.text) {
        setError(payload.error || "Transcription did not return text. You can type the message and send it.");
        setDraft("");
        setPhaseSafe("idle");
        return;
      }
      sttRef.current = {
        latencyMs: payload.latencyMs ?? Date.now() - started,
        durationSeconds: payload.durationSeconds ?? null,
        format: payload.format ?? extension,
        detectedLanguages: payload.languages ?? [],
      };
      setOriginalTranscript(payload.text);
      if (shouldAutoSend) {
        setDraft("");
        setPhaseSafe("idle");
        if (hitLimit) {
          setError("Recording reached 60 seconds and was sent automatically.");
        } else {
          setError(null);
        }
        await sendMessage(payload.text, payload.text);
        return;
      }
      setDraft(payload.text);
      setPhaseSafe("idle");
      draftRef.current?.focus();
    } catch {
      setError("Transcription did not finish. You can type the message and send it.");
      setPhaseSafe("idle");
    }
  }

  async function sendDraft() {
    await sendMessage(draft.trim());
  }

  async function sendMessage(text: string, originalFromVoice: string | null = null) {
    if (!text || busy || !card) return;
    // Typed send must not run while recording/transcribing; voice auto-send runs right after STT.
    if (!originalFromVoice && (phase === "recording" || phase === "transcribing")) return;
    stopAgentSpeech();
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/agent-turn", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId,
          session: sessionSnapshot,
          text,
          languageMode,
          orderId: card.orderId,
          customerId: card.customerId,
          muted,
          stream: true,
          corrected: Boolean(
            originalFromVoice
              ? false
              : originalTranscript && originalTranscript !== text,
          ),
          originalTranscript: originalFromVoice ?? originalTranscript,
          stt: sttRef.current,
        }),
      });
      if (!response.ok || !response.body) {
        const payload = (await readJsonResponse(response)) as AgentTurnPayload;
        setError(payload.error || "The agent did not reply.");
        if (originalFromVoice) setDraft(originalFromVoice);
        return;
      }

      let speechPromise: Promise<void> | null = null;
      let payload: AgentTurnPayload | null = null;
      let leadApplied = false;
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const chunks = buffer.split("\n\n");
        buffer = chunks.pop() ?? "";
        for (const chunk of chunks) {
          const event = chunk.match(/^event: (.+)$/m)?.[1];
          const dataLine = chunk.match(/^data: (.+)$/m)?.[1];
          if (!event || !dataLine) continue;
          const data = JSON.parse(dataLine) as AgentTurnPayload & { reply?: string };
          if (event === "error") {
            setError(data.error || "The agent did not reply.");
            if (originalFromVoice) setDraft(originalFromVoice);
            return;
          }
          if (event === "lead" && data.sessionId && data.turnId) {
            applyAgentReply({ ...data, reply: data.reply || "" }, text);
            leadApplied = true;
            speechPromise =
              !muted
                ? playSpeechStream(data.sessionId, data.turnId, data.session ?? sessionSnapshot)
                : fetch("/api/speech", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                      sessionId: data.sessionId,
                      turnId: data.turnId,
                      muted: true,
                      session: data.session ?? sessionSnapshot,
                    }),
                  }).then(() => undefined);
          }
          if (event === "delta" && data.reply) {
            setMessages((current) => {
              const next = [...current];
              const last = next.at(-1);
              if (last?.role === "agent") next[next.length - 1] = { ...last, text: data.reply || last.text };
              return next;
            });
          }
          if (event === "done") payload = data;
        }
      }
      if (!payload?.reply || !payload.sessionId) {
        setError(payload?.error || "The agent did not reply.");
        if (originalFromVoice) setDraft(originalFromVoice);
        return;
      }
      if (!leadApplied) applyAgentReply(payload, text);
      else {
        setMessages((current) => {
          const next = [...current];
          const last = next.at(-1);
          if (last?.role === "agent") next[next.length - 1] = { ...last, text: payload?.reply || last.text, simulated: payload?.simulated };
          return next;
        });
        if (payload.session) setSessionSnapshot(payload.session);
      }
      if (speechPromise) await speechPromise;
    } catch {
      setError("The message was not sent.");
      if (originalFromVoice) setDraft(originalFromVoice);
    } finally {
      setBusy(false);
    }
  }

  function applyAgentReply(payload: AgentTurnPayload, text: string) {
    setSessionId(payload.sessionId!);
    if (payload.session) setSessionSnapshot(payload.session);
    if (payload.optedOut || payload.ended) {
      setConversationEnded(true);
      setError("This chat ended because you asked to stop. Start a new conversation if you still need help.");
    }
    setMessages((current) => [
      ...current,
      { id: `c-${current.length}`, role: "customer", text },
      { id: `a-${current.length}`, role: "agent", text: payload.reply || "", simulated: payload.simulated },
    ]);
    setTurnCount((count) => count + 1);
    setPending(payload.pendingApproval ?? null);
    if (payload.ticketType) setTicketType(payload.ticketType);
    if (payload.ticketId) setTicketId(payload.ticketId);
    if (payload.ticket?.type) setTicketType(payload.ticket.type);
    if (payload.ticket?.ticketId) setTicketId(payload.ticket.ticketId);
    if (payload.classification) setClassification(payload.classification);
    if (payload.ticketDetail) setTicketDetail(payload.ticketDetail);
    if (payload.ticketDetail || payload.ticketId) void refreshProfileCard();
    if (payload.livePriority && card) {
      setCard({
        ...card,
        priority: {
          ...payload.livePriority,
          sentiment: payload.liveSentiment ?? payload.livePriority.sentiment,
          issueFocus: payload.liveIssueFocus ?? payload.livePriority.issueFocus,
        },
        behavior:
          payload.liveSentiment === "aggressive" || payload.liveSentiment === "escalating"
            ? "frustrated"
            : payload.liveSentiment === "frustrated"
              ? "frustrated"
              : payload.liveSentiment === "concerned"
                ? "anxious"
                : card.behavior,
      });
    } else if (payload.liveSentiment && card) {
      setCard({
        ...card,
        priority: {
          ...card.priority,
          sentiment: payload.liveSentiment,
          issueFocus: payload.liveIssueFocus ?? card.priority.issueFocus,
        },
        behavior:
          payload.liveSentiment === "aggressive" || payload.liveSentiment === "escalating"
            ? "frustrated"
            : payload.liveSentiment === "frustrated"
              ? "frustrated"
              : payload.liveSentiment === "concerned"
                ? "anxious"
                : card.behavior,
      });
    }
    if (/\bPIN\b|पिन/i.test(text) && !/does not match|not match/i.test(payload.reply || "")) {
      setVerified(true);
    }
    if (/RF-\d+/i.test(payload.reply || "") || /quality check|pickup|final sale|human review|ticket/i.test(payload.reply || "")) {
      setVerified(true);
    }
    setDraft("");
    setOriginalTranscript(null);
    sttRef.current = null;
    setPhaseSafe("idle");
  }

  async function playSpeechStream(
    activeSession: string,
    turnId: string,
    sessionForSpeech: Record<string, unknown> | null = sessionSnapshot,
  ) {
    const generation = speechGenerationRef.current;
    const response = await fetch("/api/speech", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sessionId: activeSession, turnId, session: sessionForSpeech, stream: true }),
    });
    if (generation !== speechGenerationRef.current) return;
    if (!response.ok || !response.body) {
      await playSpeech(activeSession, turnId, sessionForSpeech);
      return;
    }
    const context = new AudioContext({ sampleRate: 24000 });
    pcmContextRef.current = context;
    if (context.state === "suspended") await context.resume();
    const reader = response.body.getReader();
    let nextTime = context.currentTime;
    let leftover = new Uint8Array(0);
    let started = false;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (generation !== speechGenerationRef.current) {
          await reader.cancel();
          return;
        }
        if (done) break;
        if (!value?.length) continue;
        const merged = new Uint8Array(leftover.length + value.length);
        merged.set(leftover, 0);
        merged.set(value, leftover.length);
        const usable = merged.length - (merged.length % 2);
        leftover = merged.slice(usable);
        if (usable <= 0) continue;
        const samples = new Int16Array(merged.buffer, merged.byteOffset, usable / 2);
        const floats = new Float32Array(samples.length);
        for (let i = 0; i < samples.length; i += 1) floats[i] = samples[i]! / 32768;
        const buffer = context.createBuffer(1, floats.length, 24000);
        buffer.copyToChannel(floats, 0);
        const source = context.createBufferSource();
        source.buffer = buffer;
        source.connect(context.destination);
        const startAt = Math.max(nextTime, context.currentTime);
        source.start(startAt);
        nextTime = startAt + buffer.duration;
        if (!started) {
          started = true;
          void startBargeInWatch();
        }
      }
      const waitMs = Math.max(0, (nextTime - context.currentTime) * 1000);
      await new Promise((resolve) => setTimeout(resolve, waitMs + 40));
      stopBargeInWatch();
      if (generation !== speechGenerationRef.current) return;
      await fetch("/api/speech", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: activeSession,
          turnId,
          playback: "played",
          session: sessionForSpeech,
        }),
      });
    } catch {
      await fetch("/api/speech", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: activeSession,
          turnId,
          playback: "error",
          session: sessionForSpeech,
        }),
      });
    }
  }

  async function playSpeech(
    activeSession: string,
    turnId: string,
    sessionForSpeech: Record<string, unknown> | null = sessionSnapshot,
  ) {
    const generation = speechGenerationRef.current;
    const response = await fetch("/api/speech", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sessionId: activeSession, turnId, session: sessionForSpeech }),
    });
    if (generation !== speechGenerationRef.current) return;
    const payload = (await readJsonResponse(response)) as {
      error?: string;
      audioBase64?: string;
      contentType?: string;
      session?: Record<string, unknown>;
    };
    if (!response.ok || !payload.audioBase64) {
      setError(payload.error || "Speech was not generated.");
      return;
    }
    if (payload.session) setSessionSnapshot(payload.session);
    if (generation !== speechGenerationRef.current) return;
    const bytes = Uint8Array.from(atob(payload.audioBase64), (char) => char.charCodeAt(0));
    const url = URL.createObjectURL(new Blob([bytes], { type: payload.contentType || "audio/mpeg" }));
    setAudioUrl((current) => {
      if (current) URL.revokeObjectURL(current);
      return url;
    });
    const audio = audioRef.current;
    if (audio) {
      audio.src = url;
      try {
        if (generation !== speechGenerationRef.current) return;
        await audio.play();
        void startBargeInWatch();
        await new Promise<void>((resolve) => {
          const done = () => {
            audio.removeEventListener("ended", done);
            audio.removeEventListener("pause", done);
            resolve();
          };
          audio.addEventListener("ended", done);
          audio.addEventListener("pause", done);
        });
        stopBargeInWatch();
        if (generation !== speechGenerationRef.current) {
          audio.pause();
          audio.currentTime = 0;
          return;
        }
        await fetch("/api/speech", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            sessionId: activeSession,
            turnId,
            playback: "played",
            session: payload.session ?? sessionForSpeech,
          }),
        });
      } catch {
        await fetch("/api/speech", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            sessionId: activeSession,
            turnId,
            playback: "error",
            session: payload.session ?? sessionForSpeech,
          }),
        });
      }
    }
  }

  async function decide(approved: boolean) {
    if (!sessionId || busy) return;
    stopAgentSpeech();
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/escalate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId, approved, session: sessionSnapshot }),
      });
      const payload = (await readJsonResponse(response)) as {
        error?: string;
        reply?: string;
        pendingApproval?: string | null;
        simulated?: boolean;
        ticket?: { type?: string; ticketId?: string; created?: boolean } | null;
        ticketId?: string | null;
        ticketType?: string | null;
        classification?: IssueClassification | null;
        ticketDetail?: TicketDetail | null;
        session?: Record<string, unknown>;
      };
      if (!response.ok || !payload.reply) {
        setError(payload.error || "The escalation was not created.");
        return;
      }
      if (payload.session) setSessionSnapshot(payload.session);
      setMessages((current) => [
        ...current,
        { id: `c-${current.length}`, role: "customer", text: approved ? "Yes, please create the ticket." : "Not now" },
        { id: `a-${current.length}`, role: "agent", text: payload.reply || "", simulated: payload.simulated },
      ]);
      setTurnCount((count) => count + 1);
      setPending(payload.pendingApproval ?? null);
      if (payload.ticketType) setTicketType(payload.ticketType);
      if (payload.ticketId) setTicketId(payload.ticketId);
      if (payload.ticket?.type) setTicketType(payload.ticket.type);
      if (payload.ticket?.ticketId) setTicketId(payload.ticket.ticketId);
      if (payload.classification) setClassification(payload.classification);
      if (payload.ticketDetail) setTicketDetail(payload.ticketDetail);
      if (payload.ticketDetail || payload.ticketId) await refreshProfileCard();
    } catch {
      setError("The escalation request did not finish.");
    } finally {
      setBusy(false);
    }
  }

  async function endConversation() {
    if (!sessionId || busy || !card || conversationEnded) return;
    stopAgentSpeech();
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/evaluate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId, customerId: card.customerId, session: sessionSnapshot }),
      });
      const payload = (await readJsonResponse(response)) as {
        error?: string;
        card?: WorkspaceCard;
        savedAt?: string;
      };
      if (!response.ok) {
        setError(payload.error || "The conversation could not be saved.");
        return;
      }
      setConversationEnded(true);
      setPending(null);
      setSavedAtLabel(formatClock(payload.savedAt ?? new Date().toISOString()));
      setOutcome(
        outcomeFromConversation({
          verified: true,
          ticketId,
          ticketType,
          pendingAction: null,
          turnCount,
          priority: card.priority,
        }),
      );
      if (payload.card) setCard(payload.card);
      setFeedbackOpen(true);
      setFeedbackConfirmation(null);
      setFeedbackError(null);
      setFeedbackRecorded("none");
      feedbackLockRef.current = false;
    } catch {
      setError("The conversation could not be saved.");
    } finally {
      setBusy(false);
    }
  }

  async function submitFeedback(input: { satisfied: "yes" | "no"; resolved: "yes" | "partly" | "no"; comment: string }) {
    if (!sessionId || !card || feedbackLockRef.current) return;
    feedbackLockRef.current = true;
    setFeedbackBusy(true);
    setFeedbackError(null);
    try {
      const response = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId,
          customerId: card.customerId,
          session: sessionSnapshot,
          satisfied: input.satisfied,
          resolved: input.resolved,
          comment: input.comment,
        }),
      });
      const payload = (await readJsonResponse(response)) as { error?: string; card?: WorkspaceCard };
      if (!response.ok) {
        setFeedbackError(payload.error || "Feedback could not be saved.");
        feedbackLockRef.current = false;
        return;
      }
      if (payload.card) setCard(payload.card);
      setFeedbackRecorded("submitted");
      setFeedbackConfirmation("Thanks — your feedback was saved for this conversation.");
    } catch {
      setFeedbackError("Feedback could not be saved. Please try again.");
      feedbackLockRef.current = false;
    } finally {
      setFeedbackBusy(false);
    }
  }

  async function skipFeedback() {
    if (!sessionId || !card || feedbackLockRef.current) return;
    feedbackLockRef.current = true;
    setFeedbackBusy(true);
    setFeedbackError(null);
    try {
      const response = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId, customerId: card.customerId, skip: true, session: sessionSnapshot }),
      });
      const payload = (await readJsonResponse(response)) as { error?: string; card?: WorkspaceCard };
      if (!response.ok) {
        setFeedbackError(payload.error || "Could not skip feedback.");
        feedbackLockRef.current = false;
        return;
      }
      if (payload.card) setCard(payload.card);
      setFeedbackRecorded("skipped");
      setFeedbackOpen(false);
      setFeedbackConfirmation(null);
    } catch {
      setFeedbackError("Could not skip feedback. Please try again.");
      feedbackLockRef.current = false;
    } finally {
      setFeedbackBusy(false);
    }
  }

  function formatClock(value: string): string {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return value;
    return date.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  }

  function replay() {
    const audio = audioRef.current;
    if (!audio || !audioUrl) {
      setError("There is no generated reply to replay yet.");
      return;
    }
    void audio.play();
  }

  if (!signedIn || !card) {
    return (
      <div className="support-shell compact-login">
        <section className="panel">
          <div className="panel-head">
            <h2>Customer support</h2>
            <p>Enter a demo Customer ID and Order ID, or go back to choose a profile.</p>
          </div>
          <div className="login-grid">
            <label className="field">
              Customer ID
              <input value={customerId} onChange={(event) => setCustomerId(event.target.value.toUpperCase())} placeholder="CUST-1001" />
            </label>
            <label className="field">
              Order ID
              <input value={orderId} onChange={(event) => setOrderId(event.target.value.toUpperCase())} placeholder="VW-1001" />
            </label>
          </div>
          {error ? <div className="banner banner-amber">{error}</div> : null}
          <div className="actions">
            <button className="primary" disabled={busy} onClick={() => void signIn()}>
              Continue to support desk
            </button>
            {onSignOut ? (
              <button className="ghost" onClick={onSignOut}>
                Back to demo customers
              </button>
            ) : null}
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="support-workspace">
      <aside className="panel customer-rail">
        <div className="panel-head rail-top">
          <button className="ghost linkish-back" onClick={signOut}>
            ← Change demo customer
          </button>
          {savedAtLabel || card.lastSessionSavedAt ? (
            <p className="muted tiny">
              Updated after conversation {savedAtLabel || formatClock(card.lastSessionSavedAt!)}
            </p>
          ) : (
            <p className="muted tiny">Live customer card</p>
          )}
        </div>
        <div className="identity-block">
          <div className="avatar" aria-hidden="true">
            <img src={card.avatarUrl || customerAvatarSrc(card.customerId)} alt="" />
          </div>
          <div>
            <strong>{card.customerName}</strong>
            <p className="muted">
              {card.customerId} · {card.city} · Member since {card.memberSince}
            </p>
            <span className="pill pill-fail">Demo profile</span>
          </div>
        </div>

        <div className="issue-card">
          <strong>Current issue</strong>
          <p>{card.title}</p>
          <small>{card.customerProblem}</small>
        </div>

        {card.activeIncident ? (
          <div className="profile-incident" role="status">
            <strong>Human ticket on this profile</strong>
            <p className="mono">{card.activeIncident.ticketId}</p>
            <div className="meta-grid">
              <div>
                <strong>Team</strong>
                {card.activeIncident.assignedTeam}
              </div>
              <div>
                <strong>Status</strong>
                {card.activeIncident.followUpLabel}
              </div>
              <div>
                <strong>Expected callback</strong>
                {card.activeIncident.expectedCallbackAt
                  ? new Date(card.activeIncident.expectedCallbackAt).toLocaleString("en-IN", {
                      day: "2-digit",
                      month: "short",
                      hour: "2-digit",
                      minute: "2-digit",
                    })
                  : "A person will call"}
              </div>
            </div>
          </div>
        ) : null}

        <div className={`priority-banner priority-${card.priority.level.toLowerCase()}`}>
          <strong>
            {card.priority.level} {card.priority.label}
          </strong>
          <span>{card.priority.reasons[0] ?? card.priority.decisionHint}</span>
        </div>

        <div className="order-card">
          <h3>Current order & refund</h3>
          <div className="meta-grid">
            <div>
              <strong>Order</strong>
              {card.orderId}
            </div>
            <div>
              <strong>Product</strong>
              {card.product}
            </div>
            <div>
              <strong>Product ID</strong>
              <span className="mono">{card.productId}</span>
            </div>
            <div>
              <strong>Amount</strong>
              {card.amountLabel} · {card.paymentMethod}
            </div>
            <div>
              <strong>Refund status</strong>
              <span className="status-dot">{card.caseState.replaceAll("_", " ")}</span>
            </div>
          </div>
        </div>

        <div className="experience-card">
          <h3>Customer experience</h3>
          <p>
            <strong className="sentiment-label">
              {formatSentimentLabel(card.priority.sentiment || card.behavior)}
            </strong>
          </p>
          <small>{card.priority.issueFocus ? `Focus: ${card.priority.issueFocus.replaceAll("_", " ")}` : card.situation}</small>
          <div className="meta-grid">
            <div>
              <strong>Previous contacts</strong>
              {String(card.pastIssues.length).padStart(2, "0")}
            </div>
            <div>
              <strong>Preferred language</strong>
              {card.preferredLanguage === "hi" ? "Hindi" : card.preferredLanguage === "hinglish" ? "Hinglish" : "English"}
            </div>
          </div>
        </div>

        {conversationEnded ? (
          <div className="banner banner-teal saved-banner">
            <strong>Conversation saved</strong>
            <p>This conversation was saved{savedAtLabel ? ` at ${savedAtLabel}` : ""}.</p>
          </div>
        ) : null}

        <div className="decision-board">
          <p>
            <strong>Next action</strong>
            {(outcome ?? livePriority)?.nextStep}
          </p>
        </div>

        {classification ? (
          <div className="ops-classification">
            <strong>Issue classification</strong>
            <p>{classification.problemLabel}</p>
            <small>
              Intent: {classification.intent} · {classification.escalation.label} · {classification.priority.level}{" "}
              {classification.priority.label} · handled by {classification.handlerLabel}
            </small>
            <p className="ops-summary">{classification.customerExperience.summary}</p>
            <p className="ops-summary">{classification.humanSummary}</p>
            <small>
              Assigned to {classification.assignedTeam}. Follow-up: {classification.followUpAction}
            </small>
          </div>
        ) : null}

        {ticketId || ticketType || ticketDetail ? (
          <div className="ops-ticket" role="status">
            <strong>Support ticket</strong>
            <p className="mono">{ticketDetail?.ticket_id || ticketId || "Pending"}</p>
            <span className="pill pill-pass">{ticketDetail?.status === "open" || ticketId ? "Open" : "Pending"}</span>
            <small>Team: {ticketDetail?.assigned_team || classification?.assignedTeam || "Care desk"}</small>
            {ticketDetail?.follow_up_status ? (
              <small>Status: {ticketDetail.follow_up_status.replaceAll("_", " ")}</small>
            ) : null}
            {card.activeIncident?.expectedCallbackAt ? (
              <small>
                Expected callback:{" "}
                {new Date(card.activeIncident.expectedCallbackAt).toLocaleString("en-IN", {
                  day: "2-digit",
                  month: "short",
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </small>
            ) : null}
          </div>
        ) : null}

        <details className="past-conversations">
          <summary>Past conversations ({(card.pastConversations ?? []).length})</summary>
          {(card.pastConversations ?? []).length === 0 ? (
            <p className="muted">No earlier conversations on file.</p>
          ) : (
            <ul className="history-list conversation-history">
              {(card.pastConversations ?? []).slice(0, 8).map((entry) => (
                <li key={entry.sessionId ?? `${entry.when}-${entry.orderId}-${entry.summary.slice(0, 24)}`}>
                  <div className="past-entry-head">
                    <strong>
                      {entry.when} · {entry.channel}
                    </strong>
                    {entry.priority ? <span className="pill">{entry.priority}</span> : null}
                  </div>
                  <div className="past-entry-meta">
                    <span>
                      <em>Product</em> {entry.productName ?? "—"}
                    </span>
                    <span>
                      <em>SKU</em> <span className="mono">{entry.productId ?? "—"}</span>
                    </span>
                    <span>
                      <em>Order</em> <span className="mono">{entry.orderId ?? "—"}</span>
                    </span>
                    <span>
                      <em>Issue</em> {entry.issue ?? "—"}
                    </span>
                    <span>
                      <em>Status</em> {entry.status ?? "—"}
                    </span>
                    <span>
                      <em>Resolution</em> {entry.resolution ?? entry.outcome}
                    </span>
                    {entry.nextAction || entry.ticketId ? (
                      <span>
                        <em>Next</em>{" "}
                        {entry.ticketId ? `Ticket ${entry.ticketId}` : ""}
                        {entry.ticketId && entry.nextAction ? " · " : ""}
                        {entry.nextAction ?? ""}
                      </span>
                    ) : null}
                  </div>
                  <p className="past-entry-summary">{entry.summary}</p>
                  <button type="button" className="ghost past-view-btn" onClick={() => setArchiveEntry(entry)}>
                    View full conversation
                  </button>
                </li>
              ))}
            </ul>
          )}
        </details>

        {feedbackRecorded !== "none" ? (
          <p className="muted tiny">
            Survey: {feedbackRecorded === "submitted" ? "Feedback submitted" : "No feedback"}
          </p>
        ) : conversationEnded ? (
          <p className="muted tiny">Survey: No feedback yet</p>
        ) : null}
      </aside>

      <section className="panel conversation-panel">
        <div className="panel-head">
          <div>
            <h2>Voice support</h2>
            <p>
              <span className={`ready-dot ${conversationEnded ? "ended" : "ready"}`} />
              {conversationEnded ? "Conversation ended" : status?.liveAvailable ? "Voice agent ready" : "Simulated reply mode"}
            </p>
          </div>
          <fieldset className="language compact">
            <legend>Language</legend>
            {(["auto", "en", "hi"] as const).map((mode) => (
              <label key={mode}>
                <input
                  type="radio"
                  name="language"
                  checked={languageMode === mode}
                  disabled={conversationEnded}
                  onChange={() => setLanguageMode(mode)}
                />
                {mode === "auto" ? "Auto" : mode === "en" ? "English" : "Hindi"}
              </label>
            ))}
          </fieldset>
        </div>
        {error ? <div className="banner banner-amber">{error}</div> : null}
        <div className="thread" aria-live="polite">
          {messages.length === 0 ? (
            <p className="muted">
              Tap the microphone to speak, or type your issue. Your selected profile already opens this customer’s order.
            </p>
          ) : null}
          {messages.map((message) => {
            const isAgent = message.role === "agent";
            const avatarSrc = isAgent ? AGENT_AVATAR_SRC : card.avatarUrl || customerAvatarSrc(card.customerId);
            return (
              <div key={message.id} className={isAgent ? "chat-row agent" : "chat-row customer"}>
                <img className="chat-avatar" src={avatarSrc} alt="" />
                <article className={isAgent ? "bubble agent" : "bubble customer"}>
                  <header>{isAgent ? "VelaWear voice agent" : card.customerName.split(" ")[0] || "You"}</header>
                  <p>{message.text}</p>
                  {message.simulated ? <span className="pill">Simulated</span> : null}
                </article>
              </div>
            );
          })}
        </div>
        {pending && !conversationEnded ? (
          <div className="banner banner-teal">
            <p>Support action waiting: {pending.replaceAll("_", " ")}. Confirm only if you want the ticket raised.</p>
            <div className="actions">
              <button className="primary" disabled={busy} onClick={() => void decide(true)}>
                Approve request
              </button>
              <button className="ghost" disabled={busy} onClick={() => void decide(false)}>
                Not now
              </button>
            </div>
          </div>
        ) : null}
        <label className="field" htmlFor="transcript">
          {conversationEnded ? "Conversation ended" : "Type a message…"}
          <textarea
            id="transcript"
            ref={draftRef}
            value={conversationEnded ? "" : draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder={
              conversationEnded
                ? "Conversation ended. Feedback is optional."
                : phase === "recording"
                  ? "Recording in progress — tap Send to stop and send, or Cancel."
                  : "Type a message, or tap the microphone to speak…"
            }
            disabled={conversationEnded || phase === "recording" || phase === "transcribing"}
          />
        </label>
        {phase === "recording" || phase === "transcribing" ? (
          <div
            className={phase === "recording" ? "recording-banner recording-banner-inline" : "banner banner-teal recording-banner-inline"}
            role="status"
            aria-live="assertive"
          >
            {phase === "recording" ? (
              <>
                <span className="recording-dot" aria-hidden="true" />
                <div>
                  <strong>Recording… {seconds}s / 60s</strong>
                  <p>Tap Send to stop and send · Cancel to discard. Pausing is fine.</p>
                </div>
              </>
            ) : (
              <p>Turning your recording into text and sending…</p>
            )}
          </div>
        ) : null}
        <div className="actions controls">
          {phase === "recording" ? (
            <>
              <button className="primary stop-hot" type="button" onClick={finishVoiceAndSend}>
                Send
              </button>
              <button className="ghost" type="button" onClick={cancelRecording}>
                Cancel
              </button>
            </>
          ) : (
            <>
              <button
                className="primary mic-button"
                type="button"
                disabled={conversationEnded || phase === "transcribing" || busy}
                onClick={() => void startRecording()}
                aria-label="Microphone"
              >
                Microphone
              </button>
              <button
                className="primary"
                type="button"
                disabled={conversationEnded || !draft.trim() || busy || phase === "transcribing"}
                onClick={() => void sendDraft()}
              >
                Send
              </button>
            </>
          )}
          <button className="ghost" type="button" disabled={conversationEnded || !audioUrl || phase === "recording"} onClick={replay}>
            Replay last message
          </button>
          <button
            className="end-conversation"
            type="button"
            disabled={!sessionId || busy || conversationEnded || phase === "recording"}
            onClick={() => void endConversation()}
          >
            End conversation
          </button>
        </div>
        <p className="muted disclaimer">
          This conversation is recorded and transcribed to help us assist you better. Demo profiles use sample order data only.
        </p>
        <audio ref={audioRef} />
        {conversationEnded && sessionId ? (
          <div className="actions">
            <button className="ghost" type="button" onClick={() => onOpenDashboard(sessionId)}>
              Open performance evaluation
            </button>
            {feedbackRecorded === "none" ? (
              <button className="secondary" type="button" onClick={() => setFeedbackOpen(true)}>
                Give feedback
              </button>
            ) : null}
          </div>
        ) : null}
      </section>

      <FeedbackModal
        open={feedbackOpen}
        busy={feedbackBusy}
        error={feedbackError}
        confirmation={feedbackConfirmation}
        onSubmit={(input) => void submitFeedback(input)}
        onSkip={() => void skipFeedback()}
        onClose={() => {
          setFeedbackOpen(false);
          setFeedbackConfirmation(null);
        }}
      />

      {archiveEntry ? (
        <div className="feedback-overlay" role="dialog" aria-modal="true" aria-labelledby="archive-title">
          <div className="archive-modal">
            <div className="archive-modal-head">
              <div>
                <p className="muted tiny">Read-only archive</p>
                <h2 id="archive-title">
                  {archiveEntry.when} · {archiveEntry.channel}
                </h2>
              </div>
              <button type="button" className="ghost" onClick={() => setArchiveEntry(null)}>
                Close
              </button>
            </div>
            <div className="past-entry-meta archive-meta">
              <span>
                <em>Customer</em> {card.customerName} ({archiveEntry.customerId})
              </span>
              <span>
                <em>Product</em> {archiveEntry.productName ?? "—"}
              </span>
              <span>
                <em>SKU</em> <span className="mono">{archiveEntry.productId ?? "—"}</span>
              </span>
              <span>
                <em>Order</em> <span className="mono">{archiveEntry.orderId ?? "—"}</span>
              </span>
              <span>
                <em>Issue</em> {archiveEntry.issue ?? "—"}
              </span>
              <span>
                <em>Priority</em> {archiveEntry.priority ?? "—"}
              </span>
              <span>
                <em>Status</em> {archiveEntry.status ?? "—"}
              </span>
              <span>
                <em>Resolution</em> {archiveEntry.resolution ?? archiveEntry.outcome}
              </span>
              <span>
                <em>Next action</em> {archiveEntry.nextAction ?? "—"}
              </span>
              <span>
                <em>Ticket</em> {archiveEntry.ticketId ?? "None"}
              </span>
            </div>
            <div className="archive-section">
              <strong>Actions taken</strong>
              <ul>
                {(archiveEntry.actions?.length ? archiveEntry.actions : ["No actions recorded"]).map((action) => (
                  <li key={action}>{action}</li>
                ))}
              </ul>
            </div>
            <div className="archive-section">
              <strong>Outcome</strong>
              <p>{archiveEntry.outcome}</p>
            </div>
            {archiveEntry.feedback && archiveEntry.feedback.status !== "none" ? (
              <div className="archive-section">
                <strong>Feedback</strong>
                <p>
                  {archiveEntry.feedback.status === "skipped"
                    ? "Skipped"
                    : `Satisfied: ${archiveEntry.feedback.satisfied ?? "—"} · Resolved: ${archiveEntry.feedback.resolved ?? "—"}`}
                </p>
                {archiveEntry.feedback.comment ? <small>{archiveEntry.feedback.comment}</small> : null}
              </div>
            ) : (
              <div className="archive-section">
                <strong>Feedback</strong>
                <p>No feedback</p>
              </div>
            )}
            <div className="archive-section">
              <strong>Full transcript</strong>
              <div className="archive-thread">
                {(archiveEntry.transcript ?? []).map((turn, index) => {
                  const isAgent = turn.role === "agent";
                  const avatarSrc = isAgent
                    ? AGENT_AVATAR_SRC
                    : customerAvatarSrc(archiveEntry.customerId || card.customerId);
                  return (
                    <div key={`${turn.at}-${index}`} className={isAgent ? "chat-row agent" : "chat-row customer"}>
                      <img className="chat-avatar" src={avatarSrc} alt="" />
                      <article className={isAgent ? "bubble agent" : "bubble customer"}>
                        <header>{isAgent ? "VelaWear voice agent" : card.customerName.split(" ")[0] || "Customer"}</header>
                        <p>{turn.text}</p>
                      </article>
                    </div>
                  );
                })}
              </div>
            </div>
            <p className="muted tiny">Archived conversations cannot be edited.</p>
          </div>
        </div>
      ) : null}
    </div>
  );
}
