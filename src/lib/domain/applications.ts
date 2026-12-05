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
