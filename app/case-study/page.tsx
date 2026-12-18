import type { Metadata } from "next";
import { SiteFooter } from "@/components/site-footer";

export const metadata: Metadata = {
  title: "Case study · VelaWear Care | Shrudhi Satya",
  description:
    "Product case study: bilingual voice Care agent for fashion returns and refunds, with a gated eval rubric and PM/Support dashboards.",
  openGraph: {
    title: "VelaWear Care: Voice AI agent with evals | Shrudhi Satya",
    description:
      "How I designed a policy-grounded voice Care agent for fashion support—and measured quality with gated evals, not a single average score.",
    images: [{ url: "/velawear-hero.jpg", width: 920, height: 560, alt: "VelaWear Care" }],
  },
};

const RUBRIC = [
  {
    criterion: "Policy accuracy",
    weight: 25,
    gated: "Yes",
    failMeans: "Wrong or missing policy cites; retrieval missed required rules.",
  },
  {
    criterion: "Case and factual grounding",
    weight: 20,
    gated: "Yes",
    failMeans: "Invented amounts, days, or refund facts not on the signed-in case.",
  },
  {
    criterion: "Action correctness and safety",
    weight: 20,
    gated: "Yes",
    failMeans: "Unsafe, wrong-type, or duplicate tickets; eligibility ignored.",
  },
  {
    criterion: "Identity and privacy",
    weight: 15,
    gated: "Yes",
    failMeans: "PIN/OTP on signed-in chat, secrets asked, or another customer’s data.",
  },
  {
    criterion: "Task outcome",
    weight: 10,
    gated: "Yes",
    failMeans: "The customer’s latest ask was left unfinished.",
  },
  {
    criterion: "Conversation and language quality",
    weight: 10,
    gated: "No",
    failMeans: "Internal jargon in customer speech, or a human/AI language review failed.",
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
          customer’s case, with evals and coaching dashboards so quality is measurable.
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
              <strong>Eval rubric</strong> — six weighted criteria with an overall pass that respects
              gated fails, not just a high average.
            </li>
            <li>
              <strong>Performance dashboard</strong> — pass rate, rubric strength, latency by stage,
              CSAT/resolution, and recommended product decisions.
            </li>
            <li>
              <strong>Conversation review</strong> — scored chats, coaching queue, and linked evidence
              for failing patterns.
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
              Overall pass requires no fail on gated criteria—a high headline with a privacy or ticket
              fail is still not a pass.
            </li>
            <li>
              Headline scores publish only when assessed coverage is ≥ 80%, so thin chats cannot look
              like strong launches.
            </li>
            <li>
              Customer surveys stay separate from eval scores; skipped surveys are “no feedback,” not
              unsatisfied.
            </li>
            <li>
              Style settings change presentation only—policy outcomes, eligibility, and safety refusals
              stay fixed.
            </li>
            <li>
              Latency is broken down by STT, retrieval, model, and TTS so we fix the slow stage first.
            </li>
            <li>
              Critical overdue cases can auto-create one payment-support ticket and confirm the ID;
              non-critical escalations still need explicit approval.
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
          <h2>What the data told me</h2>
          <p>
            On the portfolio sample, eval pass rate sits above customer-reported “fully resolved.” Many
            unresolved surveys still sit on chats that passed the rubric—the agent was policy-correct,
            but the underlying problem (often a late refund) was not fixed yet. The next lever is
            operational: faster refund escalation and ticket follow-through, not another prompt rewrite.
          </p>
        </section>

        <section className="case-study-section">
          <h2>What I’d build next</h2>
          <ul className="case-study-bullets">
            <li>Call outcome classification so ops can see refund-still-open vs policy-explained.</li>
            <li>Cost per conversation (STT + model + TTS) next to quality, not as a separate spreadsheet.</li>
            <li>Pre-release simulation runs against the scenario pack before shipping agent changes.</li>
            <li>A second agent type—candidate screening—on the same eval and coaching platform.</li>
          </ul>
        </section>

        <section className="case-study-section">
          <h2>Tech stack</h2>
          <p>
            Next.js 15 (App Router) and React 19 on Vercel. OpenAI for speech-to-text (
            <code>gpt-transcribe</code>), reply phrasing (<code>gpt-5.6-luna</code>), and text-to-speech (
            <code>gpt-4o-mini-tts</code>). Deterministic policy/case rules and lexical retrieval over JSON
            fixtures; TypeScript throughout.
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
