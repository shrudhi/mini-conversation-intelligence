"use client";

import { useEffect, useState } from "react";
import { HumanDesk } from "@/components/human-desk";
import { LandingPage, type LandingCard } from "@/components/landing-page";
import { SupportQaDashboard } from "@/components/pm-dashboard";
import { PmObservability } from "@/components/pm-observability";
import { PmSettings } from "@/components/pm-settings";
import { SiteFooter } from "@/components/site-footer";
import { VoiceAgent } from "@/components/voice-agent";

type View = "landing" | "support" | "desk" | "pm" | "qa" | "settings";

function viewFromSearch(): View | null {
  if (typeof window === "undefined") return null;
  const value = new URLSearchParams(window.location.search).get("view");
  if (value === "support" || value === "desk" || value === "pm" || value === "qa" || value === "settings") return value;
  return null;
}

export function DemoApp() {
  const [view, setView] = useState<View>("landing");
  const [focusSession, setFocusSession] = useState<string | null>(null);
  const [cards, setCards] = useState<LandingCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [bootstrap, setBootstrap] = useState<{ customerId: string; orderId: string } | null>(null);

  useEffect(() => {
    const fromUrl = viewFromSearch();
    if (fromUrl) setView(fromUrl);
  }, []);

  useEffect(() => {
    if (view !== "landing") return;
    void fetch("/api/status")
      .then((response) => response.json())
      .then((payload: { cards?: LandingCard[] }) => {
        setCards(payload.cards ?? []);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, [view]);

  function openSupport() {
    if (view === "landing") {
      document.getElementById("demo-access")?.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    setView("support");
    if (!bootstrap && cards[0]) {
      setBootstrap({ customerId: cards[0].customerId, orderId: cards[0].orderId });
      setSelectedKey(`${cards[0].customerId}:${cards[0].orderId}`);
    }
  }

  function selectCustomer(customerId: string, orderId: string) {
    setSelectedKey(`${customerId}:${orderId}`);
    setBootstrap({ customerId, orderId });
    setView("support");
  }

  function Nav({ active }: { active: View }) {
    return (
      <nav className="landing-links dark" aria-label="Primary">
        <button type="button" className={active === "support" ? "landing-link active" : "landing-link"} onClick={openSupport}>
          Customer support
        </button>
        <button
          type="button"
          className={active === "desk" ? "landing-link active" : "landing-link"}
          onClick={() => setView("desk")}
        >
          Human desk
        </button>
        <button
          type="button"
          className={active === "pm" ? "landing-link active" : "landing-link"}
          onClick={() => setView("pm")}
        >
          Performance dashboard
        </button>
        <button
          type="button"
          className={active === "qa" ? "landing-link active" : "landing-link"}
          onClick={() => setView("qa")}
        >
          Conversation review
        </button>
        <button
          type="button"
          className={active === "settings" ? "landing-link active" : "landing-link"}
          onClick={() => setView("settings")}
        >
          Agent settings
        </button>
        <a className="landing-link" href="/case-study">
          Case study
        </a>
      </nav>
    );
  }

  return (
    <>
      {view === "landing" ? (
        <LandingPage
          cards={cards}
          selectedKey={selectedKey}
          loading={loading}
          onSelectCustomer={selectCustomer}
          onOpenSupport={openSupport}
          onOpenDesk={() => setView("desk")}
          onOpenDashboard={() => setView("pm")}
          onOpenSupportQa={() => setView("qa")}
          onOpenSettings={() => setView("settings")}
        />
      ) : null}

      {view === "support" ? (
        <div className="app-shell">
          <header className="app-nav">
            <div className="wrap app-nav-inner">
              <button type="button" className="landing-brand dark" onClick={() => setView("landing")}>
                VELAWEAR
              </button>
              <Nav active="support" />
            </div>
          </header>
          <main className="page wrap">
            <VoiceAgent
              bootstrap={bootstrap}
              onSignOut={() => {
                setBootstrap(null);
                setView("landing");
              }}
              onOpenDashboard={(sessionId) => {
                setFocusSession(sessionId);
                setView("qa");
              }}
            />
          </main>
          <SiteFooter dark />
        </div>
      ) : null}

      {view === "desk" ? (
        <div className="app-shell">
          <header className="app-nav">
            <div className="wrap app-nav-inner">
              <button type="button" className="landing-brand dark" onClick={() => setView("landing")}>
                VELAWEAR
              </button>
              <Nav active="desk" />
            </div>
          </header>
          <main className="page wrap">
            <HumanDesk
              onOpenConversation={(sessionId) => {
                setFocusSession(sessionId);
                setView("qa");
              }}
            />
          </main>
          <SiteFooter dark />
        </div>
      ) : null}

      {view === "pm" ? (
        <div className="app-shell">
          <header className="app-nav">
            <div className="wrap app-nav-inner">
              <button type="button" className="landing-brand dark" onClick={() => setView("landing")}>
                VELAWEAR
              </button>
              <Nav active="pm" />
            </div>
          </header>
          <main className="page wrap">
            <PmObservability onOpenSupportQa={() => setView("qa")} onOpenDesk={() => setView("desk")} />
          </main>
          <SiteFooter dark />
        </div>
      ) : null}

      {view === "qa" ? (
        <div className="app-shell">
          <header className="app-nav">
            <div className="wrap app-nav-inner">
              <button type="button" className="landing-brand dark" onClick={() => setView("landing")}>
                VELAWEAR
              </button>
              <Nav active="qa" />
            </div>
          </header>
          <main className="page wrap">
            <SupportQaDashboard focusSession={focusSession} />
          </main>
          <SiteFooter dark />
        </div>
      ) : null}

      {view === "settings" ? (
        <div className="app-shell">
          <header className="app-nav">
            <div className="wrap app-nav-inner">
              <button type="button" className="landing-brand dark" onClick={() => setView("landing")}>
                VELAWEAR
              </button>
              <Nav active="settings" />
            </div>
          </header>
          <main className="page wrap">
            <PmSettings />
          </main>
          <SiteFooter dark />
        </div>
      ) : null}
    </>
  );
}
