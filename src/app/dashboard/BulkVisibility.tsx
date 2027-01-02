"use client";

import { useRef, useState } from "react";
import type { DashboardReport } from "./dashboard-types";
import { setVisibility, type Visibility } from "./set-visibility";

const count = (n: number) => `${n} ${n === 1 ? "report" : "reports"}`;

/** Makes all own reports public or private. Publishing asks first. */
export function BulkVisibility({
  reports,
  onUpdate,
}: {
  reports: DashboardReport[];
  onUpdate: (id: string, updates: Partial<DashboardReport>) => void;
}) {
  const rowRef = useRef<HTMLDivElement>(null);
  const [confirming, setConfirming] = useState(false);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const own = reports.filter((r) => !r.isCollab);
  const toPublish = own.filter((r) => !r.isPublic);
  const toHide = own.filter((r) => r.isPublic || r.isUnlisted);

  const run = async (targets: DashboardReport[], visibility: Visibility) => {
    setConfirming(false);
    rowRef.current?.focus(); // the button that had it is gone
    setRunning(true);
    setError(null);
    const errors: string[] = [];
    for (const { id } of targets) {
      const failure = await setVisibility(id, visibility);
      if (failure) errors.push(failure);
      else onUpdate(id, visibility);
    }
    if (errors.length > 0) {
      setError(`${errors.length} of ${count(targets.length)} could not be changed. ${[...new Set(errors)].join(" ")}`);
    }
    setRunning(false);
  };

  return (
    <div className="mb-3">
      <div ref={rowRef} tabIndex={-1} role="group" aria-label="Change all reports" className="flex flex-wrap items-center gap-2">
        {confirming ? (
          <div role="group" aria-labelledby="bulk-publish-question" className="flex flex-wrap items-center gap-2">
            <span id="bulk-publish-question" className="text-sm font-semibold text-text-primary">
              Publish {count(toPublish.length)} on Explore?
            </span>
            <button
              type="button"
              onClick={() => run(toPublish, { isPublic: true, isUnlisted: false })}
              className="min-h-11 sm:min-h-9 px-3 py-1 text-sm font-bold rounded-lg bg-emerald-500/10 text-success border border-emerald-500/20 cursor-pointer hover:bg-emerald-500/20 transition-all"
            >
              Confirm
            </button>
            <button
              type="button"
              autoFocus
              onClick={() => { setConfirming(false); rowRef.current?.focus(); }}
              className="min-h-11 min-w-11 sm:min-h-9 px-2 py-1 text-sm font-bold rounded-lg text-text-tertiary cursor-pointer"
            >
              No
            </button>
          </div>
        ) : (
          <>
            <span className="text-xs font-semibold text-text-tertiary">Bulk:</span>
            <button
              type="button"
              onClick={() => { setError(null); setConfirming(true); }}
              disabled={running || toPublish.length === 0}
              className="min-h-11 sm:min-h-9 px-2 py-1 text-sm font-bold rounded-lg bg-emerald-500/10 text-success border border-emerald-500/20 cursor-pointer hover:bg-emerald-500/20 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
            >
              All public
            </button>
            <button
              type="button"
              onClick={() => run(toHide, { isPublic: false, isUnlisted: false })}
              disabled={running || toHide.length === 0}
              className="min-h-11 sm:min-h-9 px-2 py-1 text-sm font-bold rounded-lg bg-surface-alt text-text-tertiary border border-border cursor-pointer hover:bg-surface transition-all disabled:opacity-40 disabled:cursor-not-allowed"
            >
              All private
            </button>
            {running && <span role="status" className="text-sm text-text-tertiary">Saving...</span>}
          </>
        )}
      </div>
      {error && <p role="alert" className="mt-2 text-sm text-danger">{error}</p>}
    </div>
  );
}
