"use client";

import { useEffect } from "react";

/** Opens the answer that the address points to. A browser scrolls to a closed `<details>`, but does not open it. */
export function OpenLinkedAnswer() {
  useEffect(() => {
    const open = () => {
      const answer = document.getElementById(window.location.hash.slice(1));
      if (answer instanceof HTMLDetailsElement) answer.open = true;
    };
    open();
    window.addEventListener("hashchange", open);
    return () => window.removeEventListener("hashchange", open);
  }, []);
  return null;
}
