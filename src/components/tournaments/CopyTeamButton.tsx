"use client";

import { Button } from "@/components/ui/Button";
import { useCopy } from "@/hooks/useCopy";

const LABEL = { idle: "Copy team", copied: "Copied", error: "Copy failed" };

/** Copies a tournament team as a Showdown paste. `label` names the team for a screen reader. */
export function CopyTeamButton({ paste, label }: { paste: string; label: string }) {
  const { status, copy } = useCopy();

  return (
    <>
      <Button variant="secondary" size="sm" onClick={() => copy(paste)} aria-label={`Copy ${label}`} className="min-w-26">
        {LABEL[status]}
      </Button>
      <span aria-live="polite" className="sr-only">{status === "idle" ? "" : LABEL[status]}</span>
    </>
  );
}
