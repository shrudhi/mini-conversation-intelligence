/** Business-hour SLA rules for the Human desk. Times are IST. */
export const SLA_CONFIG = {
  timeZone: "Asia/Kolkata",
  utcOffsetMinutes: 330,
  workdays: [1, 2, 3, 4, 5, 6] as const, // Monday–Saturday
  startHour: 9,
  endHour: 19,
  dueSoonRemainingShare: 0.2,
  humanRequestCallbackHours: 4,
  resolveHours: {
    Payments: 24,
    Logistics: 48,
    Exceptions: 24,
  },
  reopenWindowDays: 7,
  unansweredAttemptsBeforeSms: 3,
} as const;

export type DeskTeamName = keyof typeof SLA_CONFIG.resolveHours;
