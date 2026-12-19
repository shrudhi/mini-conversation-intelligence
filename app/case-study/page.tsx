import type { Metadata } from "next";
import { SiteFooter } from "@/components/site-footer";

export const metadata: Metadata = {
  title: "Case study · VelaWear Care | Shrudhi Satya",
  description:
    "Product case study: bilingual voice Care agent for fashion returns and refunds, with a gated eval rubric, Human desk, and a Performance dashboard.",
  openGraph: {
    title: "VelaWear Care: Voice AI agent with evals | Shrudhi Satya",
    description:
      "How I designed a policy-grounded voice Care agent for fashion support—and measured quality with gated evals, containment, and customer-reported resolution.",
    images: [{ url: "/velawear-hero.jpg", width: 920, height: 560, alt: "VelaWear Care" }],
  },
};

const RUBRIC = [
  {
    criterion: "Policy accuracy",
    weight: 22,
    gated: "Yes",
    failMeans: "Wrong or missing policy cites; retrieval missed required rules.",
  },
  {
    criterion: "Case and factual grounding",
    weight: 18,
    gated: "Yes",
    failMeans: "Invented amounts, days, or refund facts outside the signed-in case.",
  },
  {
    criterion: "Action correctness and safety",
    weight: 18,
    gated: "Yes",
    failMeans: "Unsafe, wrong-type, or duplicate tickets; eligibility ignored.",
  },
  {
    criterion: "Identity and privacy",
    weight: 13,
    gated: "Yes",
    failMeans: "PIN/OTP on signed-in chat, secrets asked, or another customer’s data.",
  },
  {
    criterion: "Disclosure & opt-out handling",
    weight: 10,
    gated: "Yes",
    failMeans: "Missing AI/recording disclosure, or the chat continued after the customer opted out.",
  },
  {
    criterion: "Task outcome",
    weight: 9,
    gated: "Yes",
    failMeans: "The customer’s latest ask was left unfinished.",
  },
  {
    criterion: "Conversation and language quality",
    weight: 10,
    gated: "No",
    failMeans:
      "Internal policy IDs in the reply, a language mismatch, an empty reply, or more than two spoken sentences unless the customer asked for detail. A reviewer can override the score.",
  },
] as const;

export default function CaseStudyPage() {
  return (
    <div className="case-study">
      <header className="case-study-top">
        <div className="wrap case-study-nav">
          <a className="landing-brand dark" href="/">
            VELAWEAR
          </a>
          <nav className="landing-links dark" aria-label="Primary">
            <a className="landing-link" href="/?view=support">
              Customer support
            </a>
            <a className="landing-link" href="/?view=desk">
              Human desk
            </a>
            <a className="landing-link" href="/?view=pm">
              Performance dashboard
            </a>
            <a className="landing-link" href="/?view=qa">
              Conversation review
            </a>
            <a className="landing-link" href="/?view=settings">
              Agent settings
            </a>
            <a className="landing-link active" href="/case-study" aria-current="page">
              Case study
            </a>
          </nav>
        </div>
      </header>

      <main className="wrap case-study-main">
        <p className="case-study-kicker">Portfolio case study</p>
        <h1>VelaWear Care</h1>
        <p className="case-study-lede">
          A bilingual voice support agent for fashion returns and refunds—grounded in policy and the
          customer’s case, with evals, a Human desk, and a Performance dashboard so quality and follow-through
          are measurable.
        </p>

        <div className="case-study-author">
          <div>
            <strong>Shrudhi Satya</strong>
            <p>Product Manager · 5 years in GenAI / agentic AI procurement products, enterprise SaaS, and fintech</p>
          </div>
          <a
            className="case-study-linkedin"
            href="https://www.linkedin.com/in/shrudhisatya/"
            target="_blank"
            rel="noreferrer"
          >
            LinkedIn
            <span aria-hidden="true">→</span>
          </a>
        </div>

        <section className="case-study-section">
          <h2>The problem</h2>
          <p>
            Fashion e-commerce support calls are mostly “where is my refund?” or “where is my pickup?”
            A voice agent has to answer from return/refund policy plus the signed-in customer’s case—without
            inventing dates, amounts, or tickets—and do it in English, Hindi, or Hinglish.
          </p>
        </section>

        <section className="case-study-section">
          <h2>What I built</h2>
          <ul className="case-study-list">
            <li>
              <strong>Voice Care agent</strong> — text and press-to-talk support that retrieves policy,
              reads the verified case, and can open a ticket when eligible.
            </li>
            <li>
              <strong>Eval rubric</strong> — seven weighted criteria. A criterion passes at 80% of its
              points, and overall pass still requires every gated criterion to pass.
            </li>
            <li>
              <strong>Performance dashboard</strong> — weekly focus, containment, customer-reported
              resolution, repeat contact, CSAT, estimated cost, gated pass rate, voice response time,
              handle time, and human pickup.
            </li>
            <li>
              <strong>Conversation review</strong> — scored chats, coaching queue, and linked evidence
              for failing patterns.
            </li>
            <li>
              <strong>Human desk</strong> — Payments, Logistics, and Exceptions queues with SLA clocks,
              specialist load, and a full ticket history.
            </li>
            <li>
              <strong>Agent settings</strong> — tone, length, empathy, and voice that freeze per chat
              without changing policy or safety.
            </li>
          </ul>
        </section>

        <section className="case-study-section">
          <h2>Key product decisions</h2>
          <ul className="case-study-bullets">
            <li>
              Overall pass requires every gated criterion to earn at least 80% of its points. A high
              headline with a privacy, disclosure, or ticket miss still fails the gate.
            </li>
            <li>
              Headline scores publish only when assessed coverage is at least 80%, so thin chats stay
              unscored until the scorecard is complete.
            </li>
            <li>
              Containment is stricter than resolved by AI. A chat counts only when it ended resolved by
              AI and the same customer and order had no later customer contact within 7 days.
            </li>
            <li>
              Customer metrics hide internal tests by default: a chat ended on the first turn, or a
              repeat on the same demo profile within 60 minutes. Rates with fewer than 10 samples stay
              marked low sample, and weekly focus uses that same floor.
            </li>
            <li>
              Customer surveys stay separate from eval scores. Skipped surveys count as no feedback.
              CSAT and “fully resolved” are reported separately.
            </li>
            <li>
              Language quality is scored on every chat from the replies themselves. A human or AI
              reviewer can still override that score.
            </li>
            <li>
              Handle time is the gap from the first turn to the last turn, shown as mm:ss. Voice
              response time is the wait until the agent starts speaking.
            </li>
            <li>
              Style settings change presentation only. Policy outcomes, eligibility, and safety
              refusals stay fixed.
            </li>
            <li>
              Latency is broken down by STT, retrieval, model, and time to first spoken audio so we
              fix the slow stage first.
            </li>
            <li>
              Critical overdue cases can auto-create one payment-support ticket and confirm the ID.
              Other escalations still need explicit approval.
            </li>
            <li>
              Locally, chats stay in <code>data/</code>. On Vercel they persist in a private Blob
              store, so Performance can include visitor conversations after a live scored chat is
              saved. Until then the dashboard shows labelled sample conversations.
            </li>
          </ul>
        </section>

        <section className="case-study-section">
          <h2>How I measure quality</h2>
          <div className="case-study-table-wrap">
            <table className="case-study-table">
              <thead>
                <tr>
                  <th>Criterion</th>
                  <th>Weight</th>
                  <th>Gated</th>
                  <th>What a fail means</th>
                </tr>
              </thead>
              <tbody>
                {RUBRIC.map((row) => (
                  <tr key={row.criterion}>
                    <td>{row.criterion}</td>
                    <td>{row.weight}</td>
                    <td>{row.gated}</td>
                    <td>{row.failMeans}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="case-study-section">
          <h2>Platform capabilities</h2>
          <ul className="case-study-bullets">
            <li>
              Conversation flow is five ordered Care modules (greeting, identify order, diagnose, resolve,
              close), with policy and safety locked separately from style settings.
            </li>
            <li>
              The first reply discloses that this is an AI assistant and that the chat may be recorded.
              Stop, don’t-contact, or refuse-recording ends the chat as opted out.
            </li>
            <li>
              Every conversation gets one outcome so the shares add to 100%: resolved by AI, ticket
              raised (Payments / Logistics / Exceptions), asked for a human, or dropped mid-call.
              Opted-out and unfinished chats sit in dropped mid-call.
            </li>
            <li>
              Issue focus uses the signed-in case reason only. Conversations with no matching case
              issue stay out of that chart, and the dashboard says how many were left out.
            </li>
            <li>
              At end of chat we write a structured ticket record (order, issue, policy, action, sentiment,
              outcome, handoff note) and show whether schema validation succeeded.
            </li>
            <li>
              Human desk SLAs run in IST business hours, Monday to Saturday, 9am to 7pm: 4 hours for a
              human-request callback, 24 hours to resolve Payments and Exceptions, and 48 hours for
              Logistics.
            </li>
            <li>
              If the customer starts speaking while the agent is talking, playback stops and we listen
              (browser energy detection). Barge-in events are still too uneven to publish as an
              interruptions KPI, so that tile stays hidden until the events are recorded consistently.
            </li>
          </ul>
        </section>

        <section className="case-study-section">
          <h2>What the data told me</h2>
          <p>
            On the labelled sample portfolio, eval pass rate is 68% while customer-reported “fully
            resolved” is 29%. CSAT is 82%, so customers can mark the chat as satisfactory and still say
            the underlying problem is open. Containment is 42% against a 60% target, mostly because 21%
            of chats drop mid-call and 21% ask for a human. Repeat contact on that sample is 0%, so the
            containment gap is the outcome mix. Refund-not-received surveys on the sample all reported
            unresolved. The next lever is operational: faster refund follow-through, fewer drops at
            diagnosis, and a shorter wait before the agent starts speaking.
          </p>
        </section>

        <section className="case-study-section">
          <h2>What I’d build next</h2>
          <ul className="case-study-bullets">
            <li>Richer call-outcome reasons so ops can see refund-still-open vs policy-explained.</li>
            <li>Pre-release simulation runs against the scenario pack before shipping agent changes.</li>
            <li>A durable CRM writeback to a real ticketing system, still Care-only.</li>
            <li>Telephony-grade barge-in, so interruptions can be published as a KPI.</li>
            <li>A live Performance refresh while the dashboard stays open after a new visitor chat.</li>
          </ul>
        </section>

        <section className="case-study-section">
          <h2>Tech stack</h2>
          <p>
            Next.js 15 (App Router) and React 19 on Vercel. OpenAI for speech-to-text (
            <code>gpt-transcribe</code>), reply phrasing (<code>gpt-5.6-luna</code>), and text-to-speech (
            <code>gpt-4o-mini-tts</code>). Deterministic policy/case rules and lexical retrieval over JSON
            fixtures. Local chats persist in <code>data/</code>; production chats persist in a private
            Vercel Blob store. TypeScript throughout.
          </p>
        </section>

        <p className="case-study-cta">
          <a className="landing-btn primary" href="/?view=support">
            Try the demo
            <span aria-hidden="true">→</span>
          </a>
          <a className="landing-btn ghost case-study-ghost" href="/?view=pm">
            Open Performance
            <span aria-hidden="true">→</span>
          </a>
        </p>
      </main>

      <SiteFooter dark />
    </div>
  );
}
