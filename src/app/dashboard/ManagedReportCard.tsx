"use client";

import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { FolderIcon, TrashIcon } from "@/components/ui/icons";
import { DashboardSprite } from "./DashboardSprite";
import type { CollectionData, DashboardReport } from "./dashboard-types";
import { setVisibility } from "./set-visibility";

type VisibilityChoice = "private" | "unlisted" | "public";

/** Report card with visibility/delete controls for owned reports. The card opens the report, which the owner edits there. */
export function ManagedReportCard({
  report,
  onUpdate,
  onDelete,
  collections,
}: {
  report: DashboardReport;
  onUpdate: (id: string, updates: Partial<DashboardReport>) => void;
  onDelete: (id: string) => void;
  collections?: CollectionData[];
}) {
  const [saving, setSaving] = useState<VisibilityChoice | null>(null);
  const [visibilityError, setVisibilityError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [showCollectionMenu, setShowCollectionMenu] = useState(false);
  const [addingTo, setAddingTo] = useState<string | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const binRef = useRef<HTMLButtonElement>(null);

  const addToCollection = async (collectionId: string) => {
    setAddingTo(collectionId);
    try {
      await fetch("/api/user/collections", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "add-item", collectionId, shareId: report.id }),
      });
    } catch { /* silent */ }
    finally { setAddingTo(null); setShowCollectionMenu(false); }
  };

  const visibility: VisibilityChoice = report.isPublic ? "public" : report.isUnlisted ? "unlisted" : "private";

  const changeVisibility = async (next: VisibilityChoice) => {
    if (saving) return;
    setSaving(next);
    setVisibilityError(null);
    const updates = { isPublic: next === "public", isUnlisted: next === "unlisted" };
    const error = await setVisibility(report.id, updates);
    if (error) setVisibilityError(error);
    else onUpdate(report.id, updates);
    setSaving(null);
  };

  const handleDelete = async () => {
    if (deleting) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/user/reports/${report.id}`, { method: "DELETE" });
      if (res.ok) onDelete(report.id);
    } catch { /* silent */ }
    finally { setDeleting(false); setConfirmingDelete(false); }
  };

  return (
    <div className="bg-surface rounded-xl border border-border shadow-sm overflow-hidden">
      <a href={`/s/${report.id}`} className="block hover:bg-surface-alt/30 transition-colors">
        <div className="px-3 sm:px-4 pt-3 sm:pt-4 pb-2">
          <div className="flex items-center justify-center gap-1">
            {report.species.map((species, i) => (
              <DashboardSprite key={i} species={species} />
            ))}
          </div>
        </div>
        <div className="px-3 sm:px-4 pb-2">
          <h3 className="text-sm font-bold text-text-primary leading-tight line-clamp-1">
            {report.tournamentName || report.species.join(" / ")}
          </h3>
          {report.placement && (
            <span className="inline-flex items-center px-2 py-1 text-xs font-extrabold rounded-lg tracking-wide bg-accent-surface text-accent mt-1">
              {report.placement}
            </span>
          )}
        </div>
      </a>

      {/* Management controls */}
      <div className="px-3 sm:px-4 py-2 sm:py-3 border-t border-border bg-surface-alt/30">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1 sm:gap-2 flex-wrap">
            {report.isCollab ? (
              <span className="inline-flex items-center gap-1 px-2 py-1 text-xs font-bold rounded-lg bg-blue-500/10 text-blue-700 dark:text-blue-300 border border-blue-500/20">
                Collab
              </span>
            ) : (
              <select
                value={saving ?? visibility}
                onChange={(e) => changeVisibility(e.target.value as VisibilityChoice)}
                aria-busy={saving !== null}
                aria-label="Who can see this report"
                className="min-h-11 sm:min-h-9 px-2 py-1 bg-surface border border-border rounded-lg text-sm font-semibold text-text-primary cursor-pointer aria-busy:opacity-40"
              >
                <option value="private">Private</option>
                <option value="unlisted">Unlisted (link only)</option>
                <option value="public">Public on Explore</option>
              </select>
            )}
            {collections && collections.length > 0 && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setShowCollectionMenu(!showCollectionMenu)}
                  className="min-h-11 sm:min-h-9 inline-flex items-center px-2 py-1 text-sm font-bold rounded-lg border border-border text-text-secondary hover:text-text-primary hover:bg-surface-alt transition-all cursor-pointer"
                  title="Add to collection"
                  aria-label="Add to collection"
                >
                  <span className="hidden sm:inline">+ Collection</span>
                  <FolderIcon className="sm:hidden w-3 h-3" />
                </button>
                {showCollectionMenu && (
                  <div className="absolute left-0 bottom-full mb-1 sm:bottom-auto sm:top-full sm:mt-1 z-10 bg-surface border border-border rounded-lg shadow-lg py-1 min-w-[160px]">
                    {collections.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => addToCollection(c.id)}
                        disabled={addingTo === c.id}
                        className="w-full text-left px-3 py-2 text-sm font-medium text-text-primary hover:bg-surface-alt transition-colors cursor-pointer disabled:opacity-50"
                      >
                        {addingTo === c.id ? "Adding..." : c.name}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
          {!report.isCollab && (
            confirmingDelete ? (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={handleDelete}
                  disabled={deleting}
                  className="min-h-11 sm:min-h-9 px-2 py-1 text-sm font-bold rounded-lg bg-red-600 text-white cursor-pointer"
                >
                  {deleting ? "..." : "Delete"}
                </button>
                <button
                  type="button"
                  autoFocus // the bin button that had the focus is gone
                  onClick={() => { flushSync(() => setConfirmingDelete(false)); binRef.current?.focus(); }}
                  className="min-h-11 sm:min-h-9 px-2 py-1 text-sm font-bold rounded-lg text-text-tertiary cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                ref={binRef}
                type="button"
                onClick={() => setConfirmingDelete(true)}
                className="inline-flex min-h-11 min-w-11 items-center justify-center p-2 text-text-tertiary hover:text-danger transition-colors cursor-pointer flex-shrink-0"
                title="Delete report"
                aria-label="Delete report"
              >
                <TrashIcon width="12" height="12" />
              </button>
            )
          )}
        </div>
        {visibilityError && <p role="alert" className="mt-2 text-sm text-danger">{visibilityError}</p>}
      </div>
    </div>
  );
}
