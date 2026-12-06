import type { ApplicationStatus, Database } from "@/lib/db/types";

type ApplicationRow = Pick<
  Database["public"]["Tables"]["user_applications"]["Row"],
  "id" | "status" | "deadline"
>;

export const APPLICATION_STATUS_LABELS: Record<ApplicationStatus, string> = {
  not_applying: "Not Applying",
  not_started: "Not Started",
  researching: "Researching",
  in_progress: "In Progress",
  submitted: "Submitted",
  offer_received: "Offer Received",
  waitlisted: "Waitlisted",
  rejected: "Rejected",
};

/**
 * Enforces the `Not Applying` invariant:
 * excludes `not_applying` tracks from active application views, counts, progress bars, and deadline alerts.
 */
export function filterActiveApplications<T extends ApplicationRow>(rows: T[]): T[] {
  return rows
    .filter((row) => row.status !== "not_applying")
    .sort((a, b) => {
      if (a.deadline && b.deadline) return a.deadline.localeCompare(b.deadline);
      if (a.deadline) return -1;
      if (b.deadline) return 1;
      return 0;
    });
}

export function computeChecklistProgress(items: Array<{ is_done: boolean }>): {
  done: number;
  total: number;
  percent: number;
} {
  const total = items.length;
  if (total === 0) return { done: 0, total: 0, percent: 0 };
  const done = items.filter((item) => item.is_done).length;
  return {
    done,
    total,
    percent: Math.round((done / total) * 100),
  };
}

export interface DeadlineUrgency {
  daysLeft: number;
  tone: "overdue" | "critical" | "soon" | "upcoming";
  label: string;
}

const TERMINAL_OR_INACTIVE_STATUSES = new Set<ApplicationStatus>([
  "not_applying",
  "submitted",
  "offer_received",
  "rejected",
]);

export function daysUntilDeadline(
  deadline: string | null | undefined,
  nowDate = new Date()
): number | null {
  if (!deadline) return null;
  const match = deadline.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const target = new Date(
    Number(match[1]),
    Number(match[2]) - 1,
    Number(match[3])
  );
  if (Number.isNaN(target.getTime())) return null;
  const today = new Date(
    nowDate.getFullYear(),
    nowDate.getMonth(),
    nowDate.getDate()
  );
  return Math.round(
    (target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24)
  );
}

export function getDeadlineUrgency(
  deadline: string | null | undefined,
  status: ApplicationStatus,
  nowDate = new Date()
): DeadlineUrgency | null {
  if (!deadline || TERMINAL_OR_INACTIVE_STATUSES.has(status)) return null;
  const daysLeft = daysUntilDeadline(deadline, nowDate);
  if (daysLeft === null) return null;

  if (daysLeft < 0) {
    return {
      daysLeft,
      tone: "overdue",
      label: `Overdue by ${Math.abs(daysLeft)}d`,
    };
  }
  if (daysLeft === 0) {
    return { daysLeft: 0, tone: "critical", label: "Due today" };
  }
  if (daysLeft <= 7) {
    return { daysLeft, tone: "critical", label: `${daysLeft}d left` };
  }
  if (daysLeft <= 30) {
    return { daysLeft, tone: "soon", label: `${daysLeft}d left` };
  }
  if (daysLeft <= 60) {
    return { daysLeft, tone: "upcoming", label: `${daysLeft}d left` };
  }
  return null;
}

export function getUpcomingDeadlineAlerts<
  T extends {
    id: string;
    status: ApplicationStatus;
    deadline: string | null;
    universityName: string;
  },
>(rows: T[], windowDays = 30, nowDate = new Date()): Array<T & { urgency: DeadlineUrgency }> {
  const alerts: Array<T & { urgency: DeadlineUrgency }> = [];
  for (const row of rows) {
    if (TERMINAL_OR_INACTIVE_STATUSES.has(row.status)) continue;
    const urgency = getDeadlineUrgency(row.deadline, row.status, nowDate);
    if (!urgency || urgency.daysLeft > windowDays) continue;
    alerts.push({ ...row, urgency });
  }
  return alerts.sort((a, b) => a.urgency.daysLeft - b.urgency.daysLeft);
}
