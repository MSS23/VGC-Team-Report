import type { DashboardReport } from "./dashboard-types";

export type Visibility = Required<Pick<DashboardReport, "isPublic" | "isUnlisted">>;

/** Saves who can see a report. Gives null when the server confirmed it, or the message to show. */
export async function setVisibility(id: string, visibility: Visibility): Promise<string | null> {
  try {
    const res = await fetch(`/api/user/reports/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(visibility),
    });
    if (res.ok) return null;
    const data = await res.json().catch(() => null) as { error?: string } | null;
    return data?.error ?? "Could not change who can see this report. Try again.";
  } catch {
    return "Could not change who can see this report. Check your connection and try again.";
  }
}
