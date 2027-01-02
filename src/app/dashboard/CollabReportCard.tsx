"use client";

import { useState } from "react";
import { CheckIcon } from "@/components/ui/icons";
import { DashboardSprite } from "./DashboardSprite";
import type { CollabReport } from "./dashboard-types";

/** Card for collaboration invites with accept/decline controls */
export function CollabReportCard({
  report,
  onAccept,
  onDecline,
}: {
  report: CollabReport;
  onAccept: (id: string) => void;
  onDecline: (id: string) => void;
}) {
  const [acting, setActing] = useState<"accept" | "decline" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const species = report.species ?? [];
  const isPending = report.collabStatus === "pending";

  const handleAction = async (action: "accept" | "decline") => {
    setActing(action);
    setError(null);
    const failed = `Could not ${action} this invite. Try again.`;
    try {
      const res = await fetch("/api/user/collaborations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ shareId: report.id, action }),
      });
      if (res.ok) {
        if (action === "accept") onAccept(report.id);
        else onDecline(report.id);
      } else {
        const data = await res.json().catch(() => null) as { error?: string } | null;
        setError(data?.error ?? failed);
      }
    } catch { setError(failed); }
    finally { setActing(null); }
  };

  return (
    <div className={`bg-surface rounded-xl border shadow-sm overflow-hidden ${isPending ? "border-accent/40" : "border-border"}`}>
      <a href={isPending ? undefined : `/s/${report.id}`} className={`block ${isPending ? "" : "hover:bg-surface-alt/30"} transition-colors`}>
        {species.length > 0 && (
          <div className="px-3 sm:px-4 pt-3 sm:pt-4">
            <div className="flex items-center justify-center gap-1">
              {species.map((name, i) => (
                <DashboardSprite key={i} species={name} />
              ))}
            </div>
          </div>
        )}
        <div className="px-3 sm:px-4 pt-2 pb-2">
          <h3 className="text-sm font-bold text-text-primary leading-tight line-clamp-1">
            {report.tournamentName || species.join(" / ") || "Untitled team report"}
          </h3>
          {report.creatorName && (
            <p className="text-sm text-text-secondary mt-1">by {report.creatorName}</p>
          )}
        </div>
      </a>

      <div className="px-3 sm:px-4 py-2 sm:py-3 border-t border-border bg-surface-alt/30">
        {isPending ? (
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-accent">Pending invite</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleAction("accept")}
                disabled={acting !== null}
                className="min-h-11 sm:min-h-9 px-3 py-1 text-sm font-bold rounded-lg bg-emerald-500/10 text-success border border-emerald-500/20 cursor-pointer hover:bg-emerald-500/20 transition-all disabled:opacity-40"
              >
                {acting === "accept" ? "..." : "Accept"}
              </button>
              <button
                type="button"
                onClick={() => handleAction("decline")}
                disabled={acting !== null}
                className="min-h-11 sm:min-h-9 px-3 py-1 text-sm font-bold rounded-lg text-text-tertiary border border-border cursor-pointer hover:text-danger hover:border-red-500/20 transition-all disabled:opacity-40"
              >
                {acting === "decline" ? "..." : "Decline"}
              </button>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-success flex items-center gap-1">
              <CheckIcon width="10" height="10" />
              Collaborator
            </span>
            <a href={`/s/${report.id}`} className="text-sm font-bold text-accent hover:underline">
              View
            </a>
          </div>
        )}
        {error && <p role="alert" className="mt-2 text-sm text-danger">{error}</p>}
      </div>
    </div>
  );
}
