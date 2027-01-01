import { useCallback, useEffect, useRef, useState } from "react";
import { copyText } from "@/lib/utils/copy-text";

export type CopyStatus = "idle" | "copied" | "error";

/** The state of one copy button. "copied" lasts 2 seconds, "error" stays until the next attempt. */
export function useCopy(initial: CopyStatus = "idle") {
  const [status, setStatus] = useState(initial);
  const resetTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(resetTimer.current), []);

  const copy = useCallback(async (text: string) => {
    setStatus("idle"); // a second failure is announced again
    const copied = await copyText(text);
    clearTimeout(resetTimer.current);
    setStatus(copied ? "copied" : "error");
    if (copied) resetTimer.current = setTimeout(() => setStatus("idle"), 2000);
    return copied;
  }, []);

  return { status, copy };
}
