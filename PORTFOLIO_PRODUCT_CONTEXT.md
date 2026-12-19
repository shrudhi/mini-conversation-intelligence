# VelaWear Care — portfolio product context

Use this file to write case-study and portfolio copy. The full interview brief is `INTERVIEW_BRIEF.md`.

**Live demo:** https://mini-conversation-intelligence.vercel.app  
**Case study:** https://mini-conversation-intelligence.vercel.app/case-study  
**Author:** Shrudhi Satya · Product Manager

**Role:** Owned problem framing, Care policy, quality rubric, Performance dashboard, Conversation review, Human desk rules, and demo narrative.

**Honest scope:** Portfolio demo with fixture customers and mock tickets. Not a production OMS.

---

## 1. One-paragraph summary

**VelaWear Care** is a bilingual voice support product for fashion returns and refunds. Priya talks in English, Hindi, or Hinglish, answers from policy plus the signed-in order, and can open a ticket when the case needs a person. Quality is a gated seven-criterion rubric. Performance shows containment, customer-reported resolution, voice latency, and human pickup. Conversation review coaches the agent. The Human desk runs Payments, Logistics, and Exceptions against IST business-hour SLAs.

---

## 2. Surfaces

| Audience | Surface | Job |
|----------|---------|-----|
| Shopper | Customer support | Resolve the order issue by voice or text |
| Ops | Human desk | Pick up, callback, and close tickets against SLA |
| Product manager | Performance dashboard + Agent settings | Decide what to fix; tune presentation without changing policy |
| Support lead | Conversation review | Score chats and coach Priya |
| Portfolio reader | Case study | Understand the product decisions |

---

## 3. Features to mention

- Signed-in Care chat, text and press-to-talk, English / Hindi / Auto.
- First-reply AI and recording disclosure; opt-out ends the chat.
- Auto-ticket on critical overdue refunds; other escalations still need approval.
- Locked five-module Care flow; style settings freeze per chat.
- Human desk: assignment, SLA clocks, callback attempts, reopen within 7 days, customer-safe ticket view.
- Performance: weekly focus, containment, resolution, repeat contact, CSAT, estimated cost, pass rate, speak-start latency, AHT, pickup, SLA, writeback.
- Internal tests hidden by default. Low sample under 10 stays labelled.
- Conversation review with evidence, coaching queue, and optional language override.
- Labelled sample portfolio until a live scored chat is stored. Production chats persist in private Vercel Blob.

---

## 4. Rubric

Version `vela-outcome-v2`. Criterion pass = ≥80% of its points. Headline needs ≥80% coverage. Overall pass needs every gated criterion at that bar.

| Criterion | Weight | Gated |
|-----------|--------|-------|
| Policy accuracy | 22 | Yes |
| Case and factual grounding | 18 | Yes |
| Action correctness and safety | 18 | Yes |
| Identity and privacy | 13 | Yes |
| Disclosure and opt-out | 10 | Yes |
| Task outcome | 9 | Yes |
| Conversation and language quality | 10 | No |

Language quality is scored on every run. A reviewer can override it.

---

## 5. Metrics worth quoting

Use labelled-sample figures only while the public dashboard is still on sample data.

| Metric | Sample | Formula in one line |
|--------|--------|---------------------|
| Pass rate | 68% | Overall passes ÷ scored conversations |
| CSAT | 82% | Satisfied ÷ submitted surveys |
| Customer-reported resolution | 29% | Fully resolved ÷ submitted surveys |
| Containment | 42% | Resolved by AI and no later same-order Customer contact within 7 days ÷ conversations with turns |
| Repeat contact | 0% | Same customer + order came back within 7 days |
| AHT | 00:01 | Mean of last turn minus first turn |
| P95 response | 2.7s | Speak-start latency, 95th percentile |

Targets: containment 60%, resolution 70%, repeat ≤10%, CSAT 80%, median response ≤1.0s, P95 ≤1.5s, pickup ≤4h, SLA resolve 90%, writeback 100%.

The portfolio reading: pass rate sits above customer-reported full resolution. CSAT can clear target while refunds stay open. Next lever is ops follow-through, fewer drops, and faster speech start.

---

## 6. Tech one-liner

Next.js 15, React 19, TypeScript, OpenAI `gpt-transcribe` / `gpt-5.6-luna` / `gpt-4o-mini-tts`, JSON fixtures and rules, local `data/` or private Vercel Blob, 69 automated checks.

**Architecture:** Deterministic policy, case facts, tickets, and scoring → optional LLM phrasing → STT/TTS → rubric and dashboards.

---

## 7. Suggested case-study outline

1. Problem — bilingual fashion Care, refund and pickup calls.  
2. Role — PM: policy, conversation, measurement, Human desk.  
3. Solution — Care agent, gated rubric, Performance, Conversation review, Human desk.  
4. Decisions — policy before fluency, auto-ticket, style ≠ policy, honest metrics.  
5. Sample reading — pass rate vs resolution; containment vs drops and human asks.  
6. Next — outcome reasons, simulation, real ticket writeback, telephony barge-in, live dashboard refresh.

---

## 8. Short blurb

Shipped a bilingual AI voice Care agent for returns and refunds, with auto-escalation on critical overdue cases, a Human desk with SLAs, and Performance plus Conversation review on a gated quality rubric.

https://mini-conversation-intelligence.vercel.app
