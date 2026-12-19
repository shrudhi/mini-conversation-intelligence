# Human desk

The Human desk is the operations queue for tickets the Care agent raises. Customer chat and the customer profile only show the ticket number, team name, status, and expected callback time. Assignee names, manager names, internal notes, and assignment reasons stay on the desk.

## Teams

When a ticket is created, the issue is classified and sent to one team:

- **Payments** — refunds and payment cases. Manager: Aditi Rao. Specialists: Rahul Verma, Sneha Kapoor.
- **Logistics** — pickup and delivery. Manager: Vikram Shah. Specialists: Arjun Patel, Nisha Reddy.
- **Exceptions** — QC fail, wrong item, missing status, and any case where the customer explicitly asks for a human. Manager: Meenal Joshi. Specialists: Kavya Menon, Imran Qureshi.

Each team card shows the manager, pending count, overdue count, and each specialist’s pending load with on-duty or off-duty status.

The ticket is assigned to one on-duty person using:

- kind of work
- priority and escalation
- seniority, with P1 / critical work going to a senior specialist
- how many pending tickets that person already has

The assignment reason is saved on the ticket, for example `P1 → senior specialist; lowest pending load`.

If the assigned specialist is off duty, the ticket is reassigned with the same logic and the reason is saved.

## Ticket lifecycle

Statuses move through:

Waiting pickup → In progress → Callback scheduled → Customer updated → Resolved.

- **Customer updated** is still open. Only **Resolved** closes a ticket.
- **Reopened**: if the same customer contacts again about the same order within 7 days of resolution, the original ticket is reopened and its priority rises by one level. A duplicate ticket is not created.
- **Callback attempts** are logged as answered or no answer. After 3 unanswered attempts, the status becomes **Unreachable – SMS sent** and the ticket stays open.

Every status change, reassignment, and note is recorded in the ticket history with the time and the person.

## SLAs

Business hours are Monday–Saturday, 9am–7pm IST. The rules live in `lib/sla-config.ts`.

- Customer asked for a human: first callback within 4 business hours.
- Payments: 24 business hours to resolve.
- Logistics: 48 business hours to resolve.
- Exceptions: 24 business hours to resolve.

Each ticket shows On track, Due soon (less than 20% of the SLA time left), or Overdue.

When a ticket becomes overdue, it is auto-escalated to the team manager. The history is tagged **Escalated to manager**.

## Desk view

The default view is all teams and all open tickets, sorted most urgent first: overdue, then due soon, then priority.

Top tiles, in order:

- Overdue (red when greater than 0)
- Pending now, with a breakdown of waiting pickup, in progress, and callbacks due
- Median time to human pickup
- Resolved today

A queue row shows ticket ID, customer and order ID, issue type, team, assignee, priority, time waiting, and SLA status. Filters cover team, assignee, status, priority, and SLA status. Clicking a team card filters the queue; clicking it again clears the filter.

Click a row to open the ticket panel: why the AI escalated, the handoff note, the policy rule, customer sentiment, a link to the AI conversation, the assignment reason, desk actions, and the full history.

Desk actions: Pick up, Log callback attempt, Schedule callback, Mark customer updated, Resolve (with a resolution reason), Reassign (with a reason), and Add internal note.

## Customer privacy

The customer-facing chat and the customer profile card show only:

- ticket number
- team name
- status
- expected callback time

They never show assignee names, manager names, internal notes, or assignment reasons.

## Metrics

The Performance dashboard includes:

- Median time from AI handoff to human pickup
- % of handoffs resolved within SLA
- Reopen rate
- Overdue tickets

## Sample data

The desk seeds 14 sample tickets from the existing sample customers and orders, labelled as sample data. The mix includes overdue tickets (one auto-escalated to a manager), in-progress work, an unreachable ticket after 3 attempts, a reopened ticket, tickets resolved today, and Sneha Kapoor off duty with her tickets reassigned.
