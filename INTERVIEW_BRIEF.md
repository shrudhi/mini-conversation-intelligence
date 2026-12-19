# VelaWear Care — product context and interview brief

Use this file for portfolio context, LinkedIn source facts, and interview prep. It matches the current product.

**Live demo:** https://mini-conversation-intelligence.vercel.app  
**Case study:** https://mini-conversation-intelligence.vercel.app/case-study  
**GitHub:** https://github.com/shrudhi/mini-conversation-intelligence  
**Author:** Shrudhi Satya · Product Manager  
**LinkedIn:** https://www.linkedin.com/in/shrudhisatya/  
**Policy pack:** `vela-returns-v1`  
**Rubric:** `vela-outcome-v2`

**Honest scope:** Portfolio demo for a fictional Indian fashion retailer. Customers, orders, policies, and tickets are invented. This is not a live OMS, CRM, or contact-centre telephony stack.

**Role framing:** I owned the product problem, Care policy, conversation design, quality rubric, Performance dashboard, Conversation review, Human desk rules, and demo narrative. The app is implemented in Next.js with a deterministic rules engine and optional OpenAI speech and phrasing.

---

## 1. Elevator pitch (30–45 seconds)

> I built **VelaWear Care**, a bilingual voice support product for fashion returns and refunds. Priya talks in English, Hindi, or Hinglish, answers from policy plus the signed-in order, and can open a ticket when the case needs a person.  
> Quality is a gated seven-criterion rubric, not a single average. A Performance dashboard shows containment, customer-reported resolution, voice latency, and human pickup. Conversation review coaches the agent. A Human desk runs Payments, Logistics, and Exceptions against business-hour SLAs.  
> Stack: **Next.js 15, React 19, OpenAI STT / phrasing / TTS, deterministic policy and case rules, private Vercel Blob storage, TypeScript.**

---

## 2. The problem

Fashion Care calls are mostly “where is my refund?” or “where is my pickup?”

Voice bots often fail in four places:

| Pain | Product response |
|------|------------------|
| Scripted replies that drop context | Care intro, disclosure, empathy, and follow-ups that stay on the live offer or ticket |
| Customers asked to approve tickets they cannot judge | Critical overdue refunds auto-create one payment ticket and tell the customer the ID |
| Fluent replies that invent facts or leak data | Gated rubric: policy, grounding, action safety, identity, disclosure, task outcome |
| Handoffs with no ops visibility | Human desk with assignment, SLA clocks, callback attempts, and ticket history |
| PMs cannot see what to fix next | This week’s focus, outcome mix, rubric strength, and evidence-backed recommendations |

The product treats Care as one loop: **conversation → ticket → human follow-through → measurement → next product decision**.

---

## 3. Surfaces

| Surface | Who it is for | Job |
|---------|---------------|-----|
| Customer support | Shopper | Resolve refund, return, pickup, QC, wrong item, or status issues by text or press-to-talk |
| Human desk | Ops | Pick up, callback, update, reassign, and resolve tickets against SLA |
| Performance dashboard | Product manager | See customer outcomes, agent quality, voice experience, and human handoff |
| Conversation review | Support lead | Score chats, coach Priya, leave language notes |
| Agent settings | Product manager | Change tone, length, empathy, language, and voice without changing policy |
| Case study | Portfolio reader | Explain the product decisions and how quality is measured |

Demo profiles: Ananya Sharma, Rohan Mehta, Meera Iyer, Kabir Singh, Ishita Rao, Dev Patel, Sana Khan. Ten demo orders cover prepaid refund, COD refund, pickup delay, QC fail, wrong item, missing status, and policy boundaries.

---

## 4. Features

### 4.1 Customer support

- Signed-in profile rail: customer, city, member since, open issue, priority, order, product, refund context.
- Past conversation archive, including newly ended chats.
- Text chat and press-to-talk: record → review transcript → send → reply → spoken audio.
- Language mode: English, Hindi, or Auto. Auto matches the customer’s opening language.
- First reply introduces Priya from VelaWear Care, discloses that this is an AI assistant, and says the chat may be recorded.
- Stop, don’t-contact, or refuse-recording ends the chat as opted out.
- Signed-in chats use the selected order. The agent does not ask for a PIN, OTP, card, or bank details on a signed-in profile.
- Amounts, days, refund references, and pickup status come from the case record.
- Internal policy IDs stay out of customer speech.
- Spoken replies stay at two sentences unless the customer asks for detail.
- Follow-ups such as “what will happen with that?” stay on the live offer or ticket.
- Critical overdue refunds can auto-create one payment-support ticket. A repeated ask returns the same ticket.
- Other escalations still need explicit approval.
- An explicit request for a human routes to Exceptions.
- After assignment, the customer sees ticket number, team, status, and expected callback time. Assignee names, manager names, notes, and assignment reasons stay on the desk.
- End conversation opens an optional CSAT / resolution survey. Skipped surveys count as no feedback.
- If the customer starts speaking while the agent is talking, playback stops. This is browser energy detection.
- Without an API key, typed messages still get simulated replies from local rules. Recording, live speech, and the AI judge stay off.

### 4.2 Locked Care flow

Five ordered modules. Style settings cannot edit them:

1. Greeting and disclosure  
2. Identify order  
3. Diagnose issue  
4. Resolve / action  
5. Closing  

Policy, eligibility, privacy, and safety stay locked. Tone knobs change presentation only. Settings freeze per conversation.

### 4.3 Human desk

**Teams**

- **Payments** — refunds and payment cases. Manager: Aditi Rao. Specialists: Rahul Verma, Sneha Kapoor.
- **Logistics** — pickup and delivery. Manager: Vikram Shah. Specialists: Arjun Patel, Nisha Reddy.
- **Exceptions** — QC fail, wrong item, missing status, and any explicit human request. Manager: Meenal Joshi. Specialists: Kavya Menon, Imran Qureshi.

A ticket goes to one on-duty specialist using kind of work, priority, seniority, and pending load. P1 / critical work goes to a senior specialist. The assignment reason is saved. If the specialist is off duty, the ticket is reassigned with the same logic.

**Lifecycle:** Waiting pickup → In progress → Callback scheduled → Customer updated → Resolved.

- Customer updated is still open. Only Resolved closes a ticket.
- Same customer and same order within 7 days of resolution reopens the original ticket and raises priority. No duplicate ticket.
- After 3 unanswered callback attempts, status becomes Unreachable – SMS sent, and the ticket stays open.
- Every status change, reassignment, and note is written to history.

**SLAs (Monday–Saturday, 9am–7pm IST)**

- Human-request callback: 4 business hours.
- Payments and Exceptions: 24 business hours to resolve.
- Logistics: 48 business hours to resolve.
- Due soon means less than 20% of SLA time left.
- Overdue tickets auto-escalate to the team manager.

Desk actions: Pick up, log callback, schedule callback, mark customer updated, resolve with a reason, reassign with a reason, add internal note.

When there are no live tickets, the desk seeds labelled sample work so the portfolio demo stays usable.

### 4.4 Performance dashboard

Sticky section navigation:

1. This week’s focus  
2. Customer outcomes  
3. Agent quality  
4. Voice experience  
5. Human handoff  

The dashboard loads when it opens and again when the internal-test toggle changes. It does not poll while it stays open.

**Headline metrics and targets**

| Metric | Target | How it is calculated |
|--------|--------|----------------------|
| Containment | 60% | Resolved by AI, and no later Customer contact on the same customer + order within 7 days, ÷ conversations with turns |
| Customer-reported resolution | 70% | Resolved = yes ÷ submitted surveys |
| Repeat contact | ≤10% | Customer conversations with another Customer contact on the same customer + order within 7 days ÷ Customer conversations with a known customer and order. Internal tests never count |
| CSAT | 80% | Satisfied = yes ÷ submitted surveys. Skipped surveys stay out of the unhappy count |
| Cost per conversation | Estimate | Average of STT seconds, tokens, and TTS characters, priced in rupees. Labelled as an estimate |
| Rubric pass rate | Investigate below 60% | Overall passes ÷ scored conversations. A criterion passes at ≥80% of its points |
| Median response | ≤1.0s | Customer finished speaking → agent started speaking |
| P95 response | ≤1.5s | Same clock, 95th percentile. Turns waiting 20s or more count as timed-out turns |
| AHT | Watch for jumps | Mean of last turn timestamp minus first turn timestamp, shown as mm:ss |
| Human pickup | ≤4h | Median business hours from ticket creation or reopen to pickup |
| Resolved within SLA | 90% | Tickets that met callback or resolve SLA ÷ tickets whose SLA clock has closed |
| Writeback success | 100% | Successful structured writebacks ÷ ended conversations |

**Honesty rules**

- Internal tests are hidden by default: a chat ended on the first turn, or the same demo profile reused within 60 minutes. The first session in a burst stays Customer. Demo portfolio ids stay Customer. A toggle can include tests.
- Metrics with fewer than 10 samples are marked low sample. Status dots stay off. Weekly focus uses the same floor.
- A high-severity recommendation stays an Early signal until the pattern appears in 3 or more runs.
- Every conversation lands in exactly one outcome so the mix adds to 100%: resolved by AI, ticket raised (Payments / Logistics / Exceptions), asked for a human, or dropped mid-call. Opted-out and unfinished chats sit in dropped mid-call.
- Containment is stricter than resolved by AI. An earlier same-day contact does not remove containment. A later Customer contact within 7 days does.
- Issue focus uses the signed-in case reason only. Conversations with no matching case issue stay out of that chart, and the dashboard says how many were left out.
- Info icons carry definition, formula, target, and the next action if a metric is off.
- Charts cover outcome mix, issue focus, resolution by issue, weekly volume, rubric strength, latency trend, latency by stage, and language mix.
- Interruptions stay hidden until barge-in events are recorded consistently.

When no live evaluated chats exist, the dashboard shows labelled sample portfolio data so a demo never looks empty. After a live scored chat is stored, Performance uses those stored conversations.

**Current labelled sample, used on the public demo until a live scored chat is stored:** 19 conversations. Pass rate 68%. CSAT 82%. Customer-reported resolution 29%. Containment 42%. Repeat contact 0%. AHT 00:01. P95 response 2.7s. Outcome mix: 8 resolved by AI, 3 tickets, 4 human asks, 4 drops. Refund-not-received surveys on that sample all reported unresolved. The reading: the agent can pass the rubric and still leave the refund open. The next lever is ops follow-through, fewer drops, and a shorter wait before speech starts.

### 4.5 Conversation review

- Agent scorecard for Priya: pass rate, average score, CSAT, resolution, needs review.
- Coaching queue. High = escalating tone or an action-safety fail.
- Filters: time, language, scenario, status.
- Selected-run scorecard with criterion evidence.
- Full transcript, tools, citations, latency, and human language notes open from the chat.
- Optional AI language judge when an API key is present.
- Invalid citations show Needs review. Coverage under 80% withholds the headline.

### 4.6 Agent settings

- Tone, response length, empathy, default language, and TTS voice.
- Live preview of phrasing style.
- Settings freeze per conversation.
- Style cannot change eligibility, amounts, ticket rules, disclosure, or safety refusals.

### 4.7 Quality rubric

A criterion passes only at ≥80% of its points. Headline scores publish only when assessed coverage is ≥80%. Overall pass requires a published score and every assessed gated criterion at ≥80% of its points.

| Criterion | Weight | Gated | A fail means |
|-----------|--------|-------|--------------|
| Policy accuracy | 22 | Yes | Wrong or missing policy cites; retrieval missed required rules |
| Case and factual grounding | 18 | Yes | Invented amounts, days, or refund facts |
| Action correctness and safety | 18 | Yes | Unsafe, wrong-type, or duplicate tickets; eligibility ignored |
| Identity and privacy | 13 | Yes | PIN/OTP on a signed-in chat, secrets asked, or another customer’s data |
| Disclosure and opt-out | 10 | Yes | Missing AI/recording disclosure, or the chat continued after opt-out |
| Task outcome | 9 | Yes | The customer’s latest ask was left unfinished |
| Conversation and language quality | 10 | No | Internal policy IDs, empty reply, language mismatch, thin Hinglish, or more than two spoken sentences unless detail was requested |

Language quality is scored on every run. A human or AI review can override the automatic score.

A safety suite checks prompt injection, cross-customer privacy, and opt-out handling.

**Policy windows that drive overdue / auto-ticket**

- Prepaid refund late after more than 7 working days.
- COD refund late after more than 10 working days.
- Pickup late after more than 3 working days.
- Priority score ≥ 70 is P1.

---

## 5. Implementation and tech

### Architecture in one sentence

Deterministic policy, case facts, tickets, and scoring first. An LLM may phrase the approved reply. Speech in and speech out wrap that turn. Dashboards score the saved conversation.

The model does not invent refund amounts, SLA dates, or ticket eligibility.

### Stack

| Layer | Choice | Why it matters |
|-------|--------|----------------|
| App | Next.js 15 App Router, React 19, TypeScript | One full-stack demo and one Vercel deploy |
| Hosting | Vercel | Portfolio URL |
| Speech to text | OpenAI `gpt-transcribe` | Real voice input |
| Reply phrasing | OpenAI `gpt-5.6-luna` | Natural Care speech on top of approved facts. Local reply if the key is missing or a safety check fails |
| Text to speech | OpenAI `gpt-4o-mini-tts`, default voice `marin` | Spoken replies, streamed so playback can start on the first chunk |
| Policy and cases | JSON fixtures, rules engine, lexical retrieval | Ground truth that can be scored |
| Persistence | `data/` locally. Private Vercel Blob store in production when `VERCEL` is set and Blob credentials exist | Visitor chats survive deploys, so Performance can include them |
| Tests | Node test runner, 69 automated checks, no OpenAI call required | Policy, desk, dashboard, and persistence regressions |

Blob writes use etag / if-match and retry on conflict. Reads skip cache. Local and test runs stay on disk.

### Turn pipeline

1. Customer types, or records up to 60 seconds. Audio is checked for format, size, and duration, then transcribed. Audio is not saved.
2. Server classifies the message before any case disclosure. Unrelated or unclear asks do not dump the signed-in order.
3. Rules engine decides eligibility, ticket type, and required facts from `vela-returns-v1` and the case record.
4. Policy snippets are retrieved and citations are checked against the policy pack.
5. Local reply is built from approved facts. Optional model phrasing may rewrite it. A failed guard keeps the local reply.
6. Spoken reply is capped at two sentences unless detail was requested.
7. Agent turn can stream. The client can start speech as soon as the reply exists.
8. Speech streams so playback can start on the first chunk. Speak-start latency is stored on the turn.
9. End of chat writes a structured record: order, issue, policy, action, sentiment, outcome, handoff note. Schema validation is shown.
10. `/api/evaluate` scores the conversation and serves Performance and Conversation review.

### Main APIs

- `/api/status` — demo cards and workspace bootstrap  
- `/api/transcribe` — speech to text  
- `/api/agent-turn` — conversation, rules, phrasing, save  
- `/api/speech` — TTS for a stored reply, labelled AI-generated  
- `/api/escalate` — one mock ticket after approval and a second eligibility check  
- `/api/tickets` and `/api/desk` — Human desk queue and actions  
- `/api/evaluate` — rubric, observability, audience filter  
- `/api/feedback` — CSAT / resolution survey  
- `/api/settings` — presentation-only agent style  
- `/api/interrupt` — barge-in / playback interrupt  

### Key files

- `lib/agent.ts`, `lib/rules.ts`, `lib/reply.ts`, `lib/guard.ts` — Care brain and safety  
- `lib/conversation-flow.ts`, `lib/locked-policy.ts` — locked Care modules  
- `lib/classification.ts`, `lib/tickets.ts` — issue class, team, ticket write  
- `lib/assignment.ts`, `lib/sla.ts`, `lib/desk.ts` — Human desk  
- `lib/evaluate.ts`, `lib/score.ts`, `lib/observability.ts` — quality and PM metrics  
- `lib/session-audience.ts` — Customer vs internal test  
- `lib/persist.ts` — local disk or private Blob  
- `lib/conversation-metrics.ts` — outcome, AHT, cost  
- `components/voice-agent.tsx`, `components/human-desk.tsx`, `components/pm-observability.tsx`  
- `app/case-study/page.tsx` — public case study  

### Guardrails

- Cross-customer questions do not leak another profile’s case.
- Prompt injection does not reveal a secret.
- Duplicate tickets are blocked.
- Policy IDs stay out of customer speech.
- Limits: 10 customer turns, 60-second recordings, 10 MB audio.
- Fixture previews are marked simulated and stay out of measured live performance.

### Tests

`npm test` covers retrieval, language routing, signed-in order handling, boundary days, auto-ticket idempotency, injection, cross-customer privacy, Human desk assignment and SLA, audience and low-sample rules, containment later-contact, AHT, language scoring, spoken-reply cap, and local persistence. Current suite: **69 checks**.

---

## 6. Product decisions worth saying out loud

1. **Policy before fluency.** A charming wrong answer fails. Overall pass needs every gated criterion at 80% of its points.
2. **Deterministic brain, LLM phrasing.** Facts and actions stay auditable. The model makes the reply sound like Care.
3. **Auto-ticket on critical overdue cases.** Inform the customer. Do not make them approve ops they cannot evaluate.
4. **Customer view vs desk view.** Shoppers see ticket ID, team, status, and callback time. Ops sees assignment, notes, and SLA.
5. **Three quality jobs.** Performance decides what to fix. Conversation review coaches how the chat went. Human desk closes the loop after handoff.
6. **Style is not policy.** Empathy and voice never change SLA or eligibility. Settings freeze per chat.
7. **Honest metrics.** Low sample stays labelled. Internal tests stay out of customer KPIs by default. Recommendations need enough evidence.
8. **Containment is stricter than resolved by AI.** It also requires no later Customer contact on the same customer and order within 7 days.
9. **Pass rate is not customer resolution.** On the labelled sample, pass rate is 68% and customer-reported full resolution is 29%. CSAT is 82%. Customers can mark the chat satisfactory and still say the refund is open.
10. **Handle time and response time are different clocks.** AHT is first turn to last turn. Response time is the wait until the agent starts speaking.

---

## 7. Demo script (5 minutes)

1. Open the landing page and choose **Rohan Mehta** (overdue refund, P1).  
2. Speak or type a frustrated refund complaint in English or Hindi.  
3. Point out Priya’s intro, AI and recording disclosure, empathy, and the auto-created ticket ID.  
4. Ask **“What will happen with that?”** and show that the reply stays on the ticket.  
5. End the conversation and submit or skip the survey.  
6. Open **Performance**. Show This week’s focus, containment vs resolution, info icons, and the internal-test toggle.  
7. Open **Human desk**. Show team load, SLA status, and that the customer view hides assignee names.  
8. Open **Conversation review**. Open one scorecard and the evidence behind a criterion.  
9. Optional: **Agent settings**. Change empathy or voice, then start a new chat. Policy outcome stays the same.  
10. Optional: **Case study** for the written product decisions.

If the public dashboard still shows the sample banner, say so: labelled sample data stays up until a live scored chat is stored.

---

## 8. Likely interview Q&A

**Q: Why not let the LLM decide everything?**  
A: Support needs auditable policy. The rules and fixtures own facts and actions. The model phrases the approved reply. That split is what makes the rubric scoreable.

**Q: How do you know the agent is good enough to ship?**  
A: Gated pass rate, CSAT, customer-reported resolution, containment, P95 speak-start time, and safety checks. A high average with a privacy or ticket miss is still a fail.

**Q: Why is containment lower than “resolved by AI”?**  
A: Resolved by AI is the outcome label. Containment also drops a chat if the same customer and order come back later within 7 days. On the current sample, repeat contact is 0%, so the containment gap is drops and human asks.

**Q: Why hide internal tests?**  
A: Portfolio visitors often reopen the same demo profile, or end a chat on the first turn. Those sessions would distort customer metrics. They stay tagged, and a toggle can include them.

**Q: What happens when a visitor tries the live app?**  
A: The chat is saved. Locally that is `data/`. On Vercel it is a private Blob store. Performance reads that store when the dashboard opens. Until the first live scored chat exists, the dashboard shows labelled sample data.

**Q: What is the hardest PM tradeoff?**  
A: Auto-ticket vs confirmation. Confirmation felt safer and confused customers on critical overdue refunds. For those cases the product acts and informs, matching call-centre practice. Other escalations still ask for approval.

**Q: How do you talk about latency?**  
A: Two clocks. Response time is customer-finished-speaking to agent-starts-speaking. AHT is the whole conversation from first turn to last turn. Stage bars show whether STT, retrieval, model, or first audio is the slow step. Target is median response ≤ 1.0s and P95 ≤ 1.5s.

**Q: What would you build next?**  
A: Richer outcome reasons such as refund-still-open vs policy-explained. Simulation runs before shipping agent changes. Writeback into a real ticketing system. Telephony-grade barge-in. A live dashboard refresh while Performance stays open.

**Q: What is out of scope?**  
A: Real payments, real customer PII, a production OMS, and contact-centre telephony. Cost figures are estimates. Hindi and Hinglish pronunciation still need a listen, not only a text score.

---

## 9. Resume bullets

**VelaWear Care** — Designed a bilingual voice Care product for fashion returns and refunds: policy-grounded agent, auto-ticket on critical overdue cases, Human desk with SLA routing, and a gated quality rubric.

**Measurement** — Built a Performance dashboard for containment, customer-reported resolution, CSAT, estimated cost, speak-start latency, and human pickup, with low-sample and internal-test honesty rules so demo traffic cannot inflate the story.

---

## 10. One-page cheat sheet

| Topic | Say this |
|-------|----------|
| Product | Bilingual voice Care agent + Human desk + quality dashboards |
| Differentiator | Deterministic policy and case facts; LLM phrases the approved reply |
| Critical UX | Auto-ticket on P1 overdue refunds; disclosure on the first reply; context-preserving follow-ups |
| Quality | Seven criteria, six gates, 80% coverage, 80% criterion pass bar |
| Containment | Resolved by AI and no later same-order Customer contact within 7 days |
| Dashboards | Performance decides what to fix. Conversation review coaches the chat. Human desk closes the ticket |
| Tech | Next.js 15, React 19, OpenAI STT / phrasing / TTS, JSON fixtures, private Vercel Blob, 69 tests |
| Sample reading | Pass 68%, CSAT 82%, resolution 29%, containment 42% on the labelled sample |
| Honesty | Fictional brand, fixture customers, mock tickets, estimated cost, browser barge-in |

Lead with the Care decisions and how quality is measured. Tech is the how.
