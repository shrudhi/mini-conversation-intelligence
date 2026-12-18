# VelaWear Voice Care — Portfolio product context

Use this file to write case-study / portfolio copy. Live demo: https://mini-conversation-intelligence.vercel.app

**Role:** Product Manager — owned problem framing, Care agent policy, quality rubric, Performance dashboard & Conversation review, and demo narrative. Built as a bilingual AI voice support portfolio product for a fictional Indian fashion retailer (VelaWear).

---

## 1. One-paragraph product summary

**VelaWear Voice Care** is an end-to-end AI customer-support experience where shoppers talk (text or press-to-talk voice) about orders, returns, and refunds in English or Hindi. The agent (“Priya”) behaves like a call-centre Care agent—introduces itself, stays empathetic, auto-creates tickets on critical overdue cases, and keeps context on follow-ups. Alongside the chat, a **Performance dashboard** gives PMs ops and quality signals (pass rate, CSAT, latency, sentiment, ticket mix, product decisions), and a **Conversation review** workspace lets support leads score chats on a gated 6-criterion rubric and coach language quality. Policy and case facts are deterministic; an LLM only phrases replies—so quality is measurable, not vibes.

---

## 2. Problem & opportunity

| Customer / ops pain | What the product does |
|---------------------|------------------------|
| Voice bots sound scripted and reset context | Care intro, empathy, context-aware follow-ups (“What will happen with that?”) |
| Bots ask users to confirm tickets they don’t understand | Auto-ticket on P1 / overdue / escalating; inform ticket ID only |
| “AI quality” is fuzzy for stakeholders | Gated rubric (policy, grounding, action safety, identity, task, language) |
| PMs can’t see what to fix next | Performance dashboard + recommended product decisions with evidence |
| Support can’t coach the agent | Conversation review scorecard, coaching queue, human language notes |

**Honest scope:** Portfolio / demo product with fixture customers and mock tickets—not a production OMS. Designed to show PM craft: policy → conversation → measurement → decision layer.

---

## 3. Users & surfaces

| Audience | Surface | Job to be done |
|----------|---------|----------------|
| Shopper (demo) | Customer support chat | Resolve refund / return / pickup issues by voice or text |
| Product manager | Performance dashboard + Agent settings | Decide what to ship/fix; tune presentation style without changing policy |
| Support lead / QA | Conversation review | Score chats, coach Priya, leave language notes |

**Navigation:** Landing → Customer support | Performance dashboard | Conversation review | Agent settings.

---

## 4. Feature inventory (complete)

### 4.1 Landing & demo access
- Brand hero (“Support that listens”)
- Demo customer cards (name, segment, issue blurb, priority)
- One-click open into signed-in support for that customer + order

### 4.2 Customer support (Care chat)
- Signed-in profile rail: customer, city, member since, current issue, P1–P3 priority, order/product/refund meta
- Past conversation archive (fixture + newly ended chats)
- Text chat and press-to-talk voice (STT → review draft → send → reply → TTS)
- Language mode: English / Hindi / Auto
- Agent identity: **Priya from VelaWear Care** (intro on first turn)
- Empathetic, policy-grounded replies; internal policy IDs not spoken to customers
- Live sentiment / issue focus updates mid-chat
- **Critical overdue / P1:** auto-create payment-support ticket and inform customer (no “say yes”)
- Context-preserving follow-ups on the live offer / ticket
- Idempotent tickets (no duplicates on repeat ask)
- End conversation → optional CSAT / resolution survey → history archive
- Without API key: graceful simulated (template) replies for offline demos

### 4.3 Agent settings (PM)
- Tone, response length, empathy, language default, voice
- Live preview of phrasing style
- Style is **presentation-only** (cannot change eligibility, amounts, or ticket rules)
- Settings **freeze per conversation** so mid-chat A/B doesn’t pollute evaluation

### 4.4 Performance dashboard (PM observability)
- KPI row: Conversations, Pass rate, CSAT, Resolution, Ticket rate, P95 latency (with AHT)
- Info icons on every metric and chart (definitions + thresholds)
- Charts: conversation volume, median latency trend, latency by stage (STT / retrieval / model / TTS), language mix, live sentiment, ticket mix, issue focus
- Rubric strength bars (criterion pass rates)
- Recommended product decisions (high / medium / watch) from failures & incomplete coverage
- Secondary strip: handoff rate, escalating share, survey response, policy accuracy, action correctness, median response
- Sample portfolio data banner when no live evals yet (so demos never look empty)
- CTA into Conversation review

### 4.5 Conversation review (Support QA)
- Agent scorecard for Priya: pass rate, avg score, CSAT, resolution, needs review
- Coaching queue prioritized (high = escalating / action-safety fail)
- Filters: time, language, scenario, status
- Conversation table: case, language, scenario, status, score, assessed %, issues
- Selected-run scorecard with criterion bars and evidence
- Full conversation review on demand (turn transcript, tools, citations, human language form)—no standalone “detail” tab
- Optional AI language judge when API key present

### 4.6 Policy & evaluation engine (behind the UI)
- Versioned Care policy pack `vela-returns-v1` (`fixtures/policies.json`): returns, refund windows, security, escalation
- Case fixtures for demo orders (prepaid/COD, overdue, pickup, QC fail, etc.)
- Deterministic rules for eligibility and ticket type
- Lexical policy retrieval + citation checks
- Rubric scorer with **80% coverage gate** (hides headline if too little graded)
- **Overall pass** = published score **and** no fail on gated criteria
- ~40+ automated regression tests on policy and behaviour

---

## 5. Key product decisions (impact story)

1. **Policy before fluency** — A charming wrong answer fails. Gated criteria block “sounds nice, leaked data / wrong ticket.”
2. **Auto-ticket on criticality** — Matches call-centre practice; customers shouldn’t approve ops they can’t evaluate.
3. **Deterministic brain + LLM phrasing** — Auditable facts/actions; natural voice without inventing refunds.
4. **Two dashboards, two jobs** — PM decides what to fix; Support coaches how the chat went.
5. **Style ≠ policy** — Empathy knobs never change SLA or eligibility.
6. **Honest “not assessed”** — Task outcome needs labeled intent/scenario; language quality needs human/AI review—we don’t invent scores.

---

## 6. Metrics that show impact (use in portfolio)

| Metric | Why it matters | How it’s calculated (short) |
|--------|----------------|-----------------------------|
| Overall pass rate | Launch bar for agent quality | Pass count ÷ scored live runs; gates must pass |
| CSAT | Did the customer feel helped? | Satisfied=yes ÷ submitted surveys |
| Resolution rate | Was the issue closed? | Resolved=yes ÷ submitted |
| Ticket rate / handoff rate | Automation vs human load | Tickets or human-review paths ÷ conversations |
| P95 / median latency | Voice UX | End-to-end turn time (STT+retrieval+model+TTS) |
| Rubric strength | Where to invest engineering | Per-criterion pass % among assessed runs |
| Escalating / frustrated share | Risk & staffing | Sentiment mix of live chats |
| Assessed % ≥ 80% | Score trust gate | Graded weight ÷ applicable weight |

**Policy SLAs that drive P1 / auto-ticket:** prepaid refund **> 7** working days overdue; COD **> 10**; pickup **> 3**; priority score **≥ 70 → P1**.

---

## 7. Tech stack (for “how it was built”)

- **Next.js 15** (App Router) + React 19  
- **OpenAI** STT, TTS, optional reply phrasing + language judge  
- Local **JSON fixtures** + rules engine + lexical retrieval  
- Eval / observability APIs (`/api/evaluate`, feedback, escalate, settings)  
- **Vercel** hosting (ephemeral `/tmp` store → sample portfolio data when empty)  
- TypeScript + Node test runner  

**Architecture one-liner:** Deterministic policy/case/tickets → optional LLM phrasing → STT/TTS → rubric + dashboards.

---

## 8. Suggested portfolio case-study outline

1. **Context** — Fashion Care channel; bilingual India; returns/refunds high-stress.  
2. **My role** — PM: problem, Care policy, rubric, dashboards, demo UX.  
3. **Approach** — Call-centre practice + measurable quality (not chatbot theatre).  
4. **Solution** — Voice Care agent + Performance dashboard + Conversation review.  
5. **Impact (demo)** — Auto-ticket on P1; gated pass rate; CSAT/resolution; latency visibility; coaching queue.  
6. **Screenshots** — See `portfolio-assets/` (landing, Care chat + P1, Performance KPIs, Conversation review).  
7. **Learnings** — Confirmation UX vs act-and-inform; why “not assessed” protects trust.  
8. **Next** — Durable DB, real OMS/tickets, QA sampling calibration, cost dashboards.

---

## 9. Short blurbs you can paste

**Hero (1–2 lines)**  
Shipped a bilingual AI voice Care agent for returns/refunds with auto-escalation on critical cases, plus PM Performance and Support Conversation review dashboards on a gated quality rubric.

**Skills tags**  
Product strategy · Conversational AI · Voice UX · Support ops · Quality metrics · Experimentation / agent settings · Stakeholder dashboards · EN/HI localization

**Link**  
https://mini-conversation-intelligence.vercel.app

---

## 10. Screenshot guide (what each image proves)

| File (recommended) | Shows | Portfolio caption idea |
|--------------------|-------|------------------------|
| `01-landing.png` | Brand + demo access | Entry: choose a real Care scenario in one click |
| `02-care-chat-p1.png` | Profile + P1 issue + live chat | Critical refund case with Care agent context |
| `03-performance-kpis.png` | KPI strip + charts | PM decision layer: quality, CSAT, latency, tickets |
| `04-performance-rubric.png` | Rubric + product decisions | What to fix next, with evidence |
| `05-conversation-review.png` | Agent scorecard + coaching queue | Support QA: coach the agent, not just listen |
| `06-agent-settings.png` (optional) | Tone / empathy controls | Presentation style without changing policy |

Screenshots live in `/portfolio-assets/` after capture.

---

*Last aligned with product state including Performance dashboard rename, Conversation review, auto-ticket Care flow, metric info tips, and sample portfolio metrics.*
