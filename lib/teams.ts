export type Seniority = "senior" | "specialist";

export type TeamMember = {
  id: string;
  name: string;
  role: string;
  seniority: Seniority;
  skills: string[];
  onDuty: boolean;
};

export type TeamRoster = {
  team: string;
  managerName: string;
  managerRole: string;
  members: TeamMember[];
};

export const TEAM_ROSTERS: TeamRoster[] = [
  {
    team: "Payments",
    managerName: "Aditi Rao",
    managerRole: "Payments manager",
    members: [
      {
        id: "pay-rahul",
        name: "Rahul Verma",
        role: "Senior payments specialist",
        seniority: "senior",
        skills: ["refund_overdue", "refund_in_window", "payment"],
        onDuty: true,
      },
      {
        id: "pay-sneha",
        name: "Sneha Kapoor",
        role: "Payments specialist",
        seniority: "specialist",
        skills: ["refund_in_window", "refund_overdue", "payment"],
        onDuty: false,
      },
    ],
  },
  {
    team: "Logistics",
    managerName: "Vikram Shah",
    managerRole: "Logistics manager",
    members: [
      {
        id: "cs-arjun",
        name: "Arjun Patel",
        role: "Senior logistics specialist",
        seniority: "senior",
        skills: ["pickup_delay", "logistics", "order_status"],
        onDuty: true,
      },
      {
        id: "cs-nisha",
        name: "Nisha Reddy",
        role: "Logistics specialist",
        seniority: "specialist",
        skills: ["pickup_delay", "logistics", "order_status"],
        onDuty: true,
      },
    ],
  },
  {
    team: "Exceptions",
    managerName: "Meenal Joshi",
    managerRole: "Exceptions manager",
    members: [
      {
        id: "care-kavya",
        name: "Kavya Menon",
        role: "Senior exceptions specialist",
        seniority: "senior",
        skills: ["qc_fail", "wrong_item", "unknown_status", "human_request"],
        onDuty: true,
      },
      {
        id: "care-imran",
        name: "Imran Qureshi",
        role: "Exceptions specialist",
        seniority: "specialist",
        skills: ["qc_fail", "unknown_status", "wrong_item", "human_request"],
        onDuty: true,
      },
    ],
  },
];

const TEAM_ALIASES: Record<string, string> = {
  "Payment team": "Payments",
  "Payments team": "Payments",
  "Customer support team": "Logistics",
  "Support team": "Logistics",
  "support team": "Logistics",
  "Care specialist": "Exceptions",
  "Care team": "Exceptions",
};

export function canonicalTeamName(team: string | null | undefined): string {
  if (!team) return "Exceptions";
  return TEAM_ALIASES[team] ?? team;
}

export function listTeamRosters(): TeamRoster[] {
  return TEAM_ROSTERS;
}

export function rosterForTeam(team: string | null | undefined): TeamRoster {
  const name = canonicalTeamName(team);
  return TEAM_ROSTERS.find((item) => item.team === name) ?? TEAM_ROSTERS[2]!;
}

export function managerForTeam(team: string | null | undefined): {
  team: string;
  name: string;
  role: string;
} {
  const roster = rosterForTeam(team);
  return { team: roster.team, name: roster.managerName, role: roster.managerRole };
}

export function memberByName(team: string | null | undefined, name: string | null | undefined): TeamMember | null {
  if (!name) return null;
  return rosterForTeam(team).members.find((member) => member.name === name) ?? null;
}

export function memberOnDuty(team: string | null | undefined, name: string | null | undefined): boolean {
  const member = memberByName(team, name);
  return Boolean(member?.onDuty);
}

export function onDutyMembers(team: string | null | undefined): TeamMember[] {
  return rosterForTeam(team).members.filter((member) => member.onDuty);
}
