"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";

const LABEL = { idle: "Copy team", copied: "Copied", error: "Copy failed" };

/** Copies a tournament team as a Showdown paste. `label` names the team for a screen reader. */
export function CopyTeamButton({ paste, label }: { paste: string; label: string }) {
  const [status, setStatus] = useState<keyof typeof LABEL>("idle");
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const copy = async () => {
    clearTimeout(timer.current);
    try {
      await navigator.clipboard.writeText(paste);
      setStatus("copied");
      timer.current = setTimeout(() => setStatus("idle"), 2000);
    } catch {
      setStatus("error");
    }
  };

  return (
    <>
      <Button variant="secondary" size="sm" onClick={copy} aria-label={`Copy ${label}`} className="min-w-26">
        {LABEL[status]}
      </Button>
      <span aria-live="polite" className="sr-only">{status === "idle" ? "" : LABEL[status]}</span>
    </>
  );
}
