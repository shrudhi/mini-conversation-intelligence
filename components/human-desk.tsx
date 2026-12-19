"use client";

import { useEffect, useMemo, useState } from "react";

type FollowUpStatus =
  | "queued"
  | "waiting_pickup"
  | "callback_scheduled"
  | "in_progress"
  | "customer_updated"
  | "resolved"
  | "unreachable"
  | "reopened";

type TicketAction = {
  at: string;
  actor: string;
  action: string;
  note: string;
};

type DeskTicket = {
  ticket_id: string;
  order_id: string;
  customerName: string;
  product: string;
  assigned_team?: string;
  manager_name?: string;
  manager_role?: string;
  assignee_name?: string;
  assignee_role?: string;
  assignment_reason?: string;
  priority?: string;
  problem_label?: string;
  intent?: string;
  escalation?: string;
  summary?: string;
  follow_up_status?: FollowUpStatus;
  pending: boolean;
  pendingLabel: string;
  waitLabel: string;
  slaStatus: string;
  slaLabel: string;
  slaDueAt: string;
  created_at: string;
  action_log?: TicketAction[];
  handoff_reason?: string;
  handoff_note?: string;
  policy_rule?: string;
  customer_sentiment?: string;
  session_id?: string | null;
  escalated_to_manager?: boolean;
  callback_attempts?: Array<{ at: string; actor: string; outcome: string }>;
};

type DeskMember = {
  id: string;
  name: string;
  role: string;
  seniority: "senior" | "specialist";
  onDuty: boolean;
  pending: number;
};

type DeskTeam = {
  team: string;
  managerName: string;
  managerRole: string;
  pending: number;
  overdue: number;
  members: DeskMember[];
};

type DeskPayload = {
  sampleData?: boolean;
  teams: DeskTeam[];
  tickets: DeskTicket[];
  filters: {
    teams: string[];
    assignees: string[];
    statuses: string[];
    priorities: string[];
    slaStatuses: string[];
  };
  counts: {
    pending: number;
    overdue: number;
    waitingPickup: number;
    inProgress: number;
    callbacksDue: number;
    resolvedToday: number;
    medianPickupLabel: string;
  };
};

const RESOLUTION_REASONS = [
  { id: "refund_processed", label: "Refund processed" },
  { id: "pickup_rebooked", label: "Pickup rebooked" },
  { id: "replacement_sent", label: "Replacement sent" },
  { id: "no_action_needed", label: "No action needed" },
  { id: "other", label: "Other" },
];

export function HumanDesk({ onOpenConversation }: { onOpenConversation?: (sessionId: string) => void }) {
  const [data, setData] = useState<DeskPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [team, setTeam] = useState("all");
  const [assignee, setAssignee] = useState("all");
  const [status, setStatus] = useState("open");
  const [priority, setPriority] = useState("all");
  const [sla, setSla] = useState("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [callbackOutcome, setCallbackOutcome] = useState<"answered" | "no_answer">("no_answer");
  const [callbackAt, setCallbackAt] = useState("");
  const [resolutionReason, setResolutionReason] = useState("");
  const [reassignTo, setReassignTo] = useState("");
  const [reassignReason, setReassignReason] = useState("");
  const [note, setNote] = useState("");

  async function load() {
    const response = await fetch("/api/desk");
    const payload = (await response.json()) as DeskPayload & { error?: string };
    if (!response.ok) {
      setError(payload.error || "The human desk could not be loaded.");
      return;
    }
    setError(null);
    setData(payload);
  }

  useEffect(() => {
    void load().catch(() => setError("The human desk could not be loaded."));
  }, []);

  const assigneeOptions = useMemo(() => {
    const teams = data?.teams ?? [];
    return team === "all" ? teams.flatMap((item) => item.members) : teams.find((item) => item.team === team)?.members ?? [];
  }, [data, team]);

  const visible = useMemo(() => {
    const tickets = data?.tickets ?? [];
    return tickets.filter((ticket) => {
      if (team !== "all" && ticket.assigned_team !== team) return false;
      if (assignee !== "all" && ticket.assignee_name !== assignee) return false;
      if (priority !== "all" && ticket.priority !== priority) return false;
      if (sla !== "all" && ticket.slaLabel !== sla) return false;
      if (status === "open") return ticket.pending;
      if (status !== "all" && ticket.pendingLabel !== status) return false;
      return true;
    });
  }, [data, team, assignee, status, priority, sla]);

  const selected = visible.find((ticket) => ticket.ticket_id === selectedId) ?? data?.tickets.find((ticket) => ticket.ticket_id === selectedId) ?? null;

  function selectTeam(next: string) {
    setTeam((current) => (current === next ? "all" : next));
    setAssignee("all");
  }

  async function takeAction(body: Record<string, unknown>) {
    if (!selected) return;
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/tickets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ticketId: selected.ticket_id, ...body }),
      });
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) {
        setError(payload.error || "The action could not be saved.");
        return;
      }
      setNote("");
      setReassignReason("");
      await load();
    } catch {
      setError("The action could not be saved.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="dashboard desk-dash">
      <div className="pm-head">
        <div>
          <h1 className="pm-title">Human desk</h1>
          <p className="muted">
            Operations queue for Payments, Logistics, and Exceptions. Open tickets stay with a named specialist until they
            are resolved.
          </p>
        </div>
      </div>

      {data?.sampleData ? (
        <div className="banner banner-amber">
          <strong>Sample data</strong>
          <p>These tickets are labelled sample desk work for the portfolio demo, using the same customers and orders as the Care conversations.</p>
        </div>
      ) : null}

      {error ? <div className="banner banner-danger">{error}</div> : null}

      <div className="pm-kpi-row desk-kpi-row">
        <Kpi
          label="Overdue"
          value={data?.counts.overdue ?? "—"}
          hint="Past the SLA clock"
          tone={Number(data?.counts.overdue) > 0 ? "danger" : undefined}
        />
        <Kpi
          label="Pending now"
          value={data?.counts.pending ?? "—"}
          hint={
            data
              ? `${data.counts.waitingPickup} waiting pickup · ${data.counts.inProgress} in progress · ${data.counts.callbacksDue} callback${data.counts.callbacksDue === 1 ? "" : "s"} due`
              : "Open work on the desk"
          }
        />
        <Kpi label="Median time to human pickup" value={data?.counts.medianPickupLabel ?? "—"} hint="From AI handoff to pickup" />
        <Kpi label="Resolved today" value={data?.counts.resolvedToday ?? "—"} hint="Closed during this IST day" />
      </div>

      <section className="panel">
        <div className="panel-head">
          <h2>Teams on duty</h2>
          <p>Click a team to filter the queue. Click the same team again to show every team.</p>
        </div>
        <div className="desk-managers">
          {(data?.teams ?? []).map((item) => (
            <button
              key={item.team}
              type="button"
              className={team === item.team ? "desk-manager selected" : "desk-manager"}
              onClick={() => selectTeam(item.team)}
            >
              <strong>{item.team}</strong>
              <span>
                Manager: {item.managerName} · {item.managerRole}
              </span>
              <small>
                {item.pending} pending · {item.overdue} overdue
              </small>
              <ul className="desk-members">
                {item.members.map((member) => (
                  <li key={member.id}>
                    {member.name} · {member.pending} pending · {member.onDuty ? "On duty" : "Off duty"}
                  </li>
                ))}
              </ul>
            </button>
          ))}
        </div>
      </section>

      <div className="desk-layout">
        <section className="panel">
          <div className="panel-head">
            <h2>Issue queue</h2>
            <p>
              {visible.length} issue{visible.length === 1 ? "" : "s"}
              {team !== "all" ? ` on ${team}` : " across teams"} · most urgent first
            </p>
          </div>
          <div className="desk-filter-row desk-filter-row-5">
            <label>
              Team
              <select
                value={team}
                onChange={(event) => {
                  setTeam(event.target.value);
                  setAssignee("all");
                }}
              >
                <option value="all">All teams</option>
                {(data?.filters.teams ?? []).map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Assignee
              <select value={assignee} onChange={(event) => setAssignee(event.target.value)}>
                <option value="all">Anyone on the team</option>
                {assigneeOptions.map((member) => (
                  <option key={member.id} value={member.name}>
                    {member.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Status
              <select value={status} onChange={(event) => setStatus(event.target.value)}>
                <option value="open">All open</option>
                <option value="all">All tickets</option>
                {(data?.filters.statuses ?? []).map((label) => (
                  <option key={label} value={label}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Priority
              <select value={priority} onChange={(event) => setPriority(event.target.value)}>
                <option value="all">All priorities</option>
                {(data?.filters.priorities ?? []).map((level) => (
                  <option key={level} value={level}>
                    {level}
                  </option>
                ))}
              </select>
            </label>
            <label>
              SLA status
              <select value={sla} onChange={(event) => setSla(event.target.value)}>
                <option value="all">All SLA states</option>
                {(data?.filters.slaStatuses ?? []).map((label) => (
                  <option key={label} value={label}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {visible.length === 0 ? (
            <p className="muted">No issues match this view.</p>
          ) : (
            <div className="pm-table-wrap">
              <table className="pm-table desk-table">
                <thead>
                  <tr>
                    <th>Ticket</th>
                    <th>Customer</th>
                    <th>Issue</th>
                    <th>Team</th>
                    <th>Assignee</th>
                    <th>Priority</th>
                    <th>Waiting</th>
                    <th>SLA</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((ticket) => (
                    <tr
                      key={ticket.ticket_id}
                      className={selected?.ticket_id === ticket.ticket_id ? "pm-row-active" : undefined}
                      tabIndex={0}
                      role="button"
                      aria-label={`Open ${ticket.ticket_id} for ${ticket.customerName}`}
                      onClick={() => setSelectedId(ticket.ticket_id)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          setSelectedId(ticket.ticket_id);
                        }
                      }}
                    >
                      <td className="mono">{ticket.ticket_id}</td>
                      <td>
                        {ticket.customerName}
                        <small>{ticket.order_id}</small>
                      </td>
                      <td>{ticket.problem_label || ticket.intent || "Support issue"}</td>
                      <td>{ticket.assigned_team}</td>
                      <td>
                        {ticket.assignee_name || "—"}
                        <small>{ticket.assignee_role}</small>
                      </td>
                      <td>{ticket.priority || "—"}</td>
                      <td>{ticket.waitLabel}</td>
                      <td>
                        <span className={slaClass(ticket.slaStatus)}>{ticket.slaLabel}</span>
                        {ticket.escalated_to_manager ? <small>Escalated to manager</small> : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <aside className="panel desk-detail">
          {selected ? (
            <>
              <div className="panel-head">
                <h2>{selected.ticket_id}</h2>
                <p>
                  {selected.customerName} · {selected.order_id} · {selected.product}
                </p>
              </div>
              <p>
                <strong>{selected.problem_label}</strong>
              </p>
              <p className="muted">
                {selected.pendingLabel} · {selected.priority} · {selected.slaLabel}
              </p>
              <h3>Why the AI escalated</h3>
              <p>{selected.handoff_reason || selected.summary}</p>
              <p className="muted">{selected.handoff_note || selected.summary}</p>
              <p>
                <strong>Policy rule</strong>
                <br />
                {selected.policy_rule || "Recorded on the case decision."}
              </p>
              <p>
                <strong>Customer sentiment</strong> · {selected.customer_sentiment || "Not recorded"}
              </p>
              {selected.session_id ? (
                <button
                  className="ghost"
                  type="button"
                  onClick={() => onOpenConversation?.(selected.session_id!)}
                >
                  Open AI conversation
                </button>
              ) : null}
              <h3>Assignment</h3>
              <p>
                {selected.assigned_team} · {selected.assignee_name}, {selected.assignee_role}
              </p>
              <p className="muted">Manager: {selected.manager_name}</p>
              {selected.assignment_reason ? <p className="muted">{selected.assignment_reason}</p> : null}

              <div className="desk-actions">
                <button className="ghost" type="button" disabled={busy || !selected.pending} onClick={() => void takeAction({ action: "pickup" })}>
                  Pick up
                </button>
                <label>
                  Callback attempt
                  <select
                    value={callbackOutcome}
                    onChange={(event) => setCallbackOutcome(event.target.value as "answered" | "no_answer")}
                  >
                    <option value="answered">Answered</option>
                    <option value="no_answer">No answer</option>
                  </select>
                </label>
                <button
                  className="ghost"
                  type="button"
                  disabled={busy || !selected.pending}
                  onClick={() => void takeAction({ action: "callback_attempt", outcome: callbackOutcome })}
                >
                  Log callback attempt
                </button>
                <label>
                  Callback time
                  <input type="datetime-local" value={callbackAt} onChange={(event) => setCallbackAt(event.target.value)} />
                </label>
                <button
                  className="ghost"
                  type="button"
                  disabled={busy || !selected.pending}
                  onClick={() =>
                    void takeAction({
                      action: "schedule_callback",
                      callbackAt: callbackAt ? new Date(callbackAt).toISOString() : null,
                    })
                  }
                >
                  Schedule callback
                </button>
                <button
                  className="ghost"
                  type="button"
                  disabled={busy || !selected.pending}
                  onClick={() => void takeAction({ action: "customer_updated" })}
                >
                  Mark customer updated
                </button>
                <label>
                  Resolution reason
                  <select value={resolutionReason} onChange={(event) => setResolutionReason(event.target.value)}>
                    <option value="">Pick a reason</option>
                    {RESOLUTION_REASONS.map((reason) => (
                      <option key={reason.id} value={reason.id}>
                        {reason.label}
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  className="ghost"
                  type="button"
                  disabled={busy || !selected.pending || !resolutionReason}
                  onClick={() => void takeAction({ action: "resolve", resolutionReason })}
                >
                  Resolve
                </button>
                <label>
                  Reassign to
                  <select value={reassignTo} onChange={(event) => setReassignTo(event.target.value)}>
                    <option value="">Use assignment logic</option>
                    {(data?.teams.find((item) => item.team === selected.assigned_team)?.members ?? [])
                      .filter((member) => member.onDuty)
                      .map((member) => (
                        <option key={member.id} value={member.name}>
                          {member.name}
                        </option>
                      ))}
                  </select>
                </label>
                <label>
                  Reassign reason
                  <input value={reassignReason} onChange={(event) => setReassignReason(event.target.value)} />
                </label>
                <button
                  className="ghost"
                  type="button"
                  disabled={busy || !selected.pending || !reassignReason.trim()}
                  onClick={() =>
                    void takeAction({
                      action: "reassign",
                      assigneeName: reassignTo || null,
                      reason: reassignReason,
                    })
                  }
                >
                  Reassign
                </button>
                <label>
                  Internal note
                  <input value={note} onChange={(event) => setNote(event.target.value)} />
                </label>
                <button
                  className="ghost"
                  type="button"
                  disabled={busy || !note.trim()}
                  onClick={() => void takeAction({ action: "note", note })}
                >
                  Add internal note
                </button>
              </div>

              <h3>History</h3>
              <ol className="desk-history">
                {(selected.action_log ?? []).map((entry) => (
                  <li key={`${entry.at}-${entry.action}-${entry.note}`}>
                    <strong>{entry.action}</strong>
                    <span>
                      {formatWhen(entry.at)} · {entry.actor}
                    </span>
                    <small>{entry.note}</small>
                  </li>
                ))}
              </ol>
            </>
          ) : (
            <p className="muted">Select a ticket to see the handoff, assignment reason, actions, and history.</p>
          )}
        </aside>
      </div>
    </div>
  );
}

function Kpi({
  label,
  value,
  hint,
  tone,
}: {
  label: string;
  value: number | string;
  hint: string;
  tone?: "danger";
}) {
  return (
    <div className={tone === "danger" ? "pm-kpi desk-kpi-danger" : "pm-kpi"}>
      <div>
        <small>{label}</small>
        <b>{value}</b>
        <span>{hint}</span>
      </div>
    </div>
  );
}

function slaClass(status: string): string {
  if (status === "overdue" || status === "missed") return "pill pill-fail";
  if (status === "due_soon") return "pill pill-partial";
  if (status === "met") return "pill pill-pass";
  return "pill";
}

function formatWhen(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
}
