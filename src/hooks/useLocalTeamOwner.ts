"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "@clerk/nextjs";
import { readStorage, removeStoredTeams, removeStorage, writeStorage, STORAGE_KEYS } from "@/lib/utils/safe-storage";

/**
 * The team in this browser belongs to the account that edited it. After a sign-out
 * or a switch to another account, the next person here must not get it: the stored
 * copy goes, and `onOwnerLeft` clears the one on screen in this tab. The account
 * keeps its drafts on the server. A guest's team has no owner, so it survives their sign-in.
 *
 * Returns whether the stored team may be restored now. False only while an owned
 * team waits for Clerk to say who is here.
 */
export function useLocalTeamOwner(onOwnerLeft: () => void): () => boolean {
  const { isLoaded, userId } = useAuth();
  const [checked, setChecked] = useState(false);
  const seenRef = useRef<string | null>(null);

  useEffect(() => {
    if (!isLoaded) return;
    const owner = readStorage(STORAGE_KEYS.teamOwner);
    const current = userId ?? null;
    if (owner && owner !== current) removeStoredTeams();
    if (seenRef.current && seenRef.current !== current) onOwnerLeft();
    seenRef.current = current;
    if (current) writeStorage(STORAGE_KEYS.teamOwner, current);
    else removeStorage(STORAGE_KEYS.teamOwner);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the owner check reads localStorage, after hydration
    setChecked(true);
  }, [isLoaded, userId, onOwnerLeft]);

  return useCallback(() => checked || !readStorage(STORAGE_KEYS.teamOwner), [checked]);
}
