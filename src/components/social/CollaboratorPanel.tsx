"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { Button, buttonClass } from "@/components/ui/Button";
import { useAuth } from "@clerk/nextjs";
import { useTranslation } from "@/lib/i18n";
import type { TranslationKeys } from "@/lib/i18n/translations/en";

interface Collaborator {
  userId: string;
  name: string;
  addedAt: string;
  status?: string;
}

interface SearchResult {
  id: string;
  name: string;
  imageUrl: string;
}

interface CollaboratorPanelProps {
  shareId: string;
  panelId?: string;
}

export function CollaboratorPanel({ shareId, panelId = "manage-access" }: CollaboratorPanelProps) {
  const { userId } = useAuth();
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [collaborators, setCollaborators] = useState<Collaborator[]>([]);
  const [ownerId, setOwnerId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchNote, setSearchNote] = useState<keyof TranslationKeys | null>(null);
  const [adding, setAdding] = useState<string | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fetchedRef = useRef(false);
  const collaboratorsRef = useRef<Collaborator[]>(collaborators);

  const isOriginalOwner = !!ownerId && userId === ownerId;

  // Keep a ref to the latest collaborators so the search effect can read it
  // without depending on the array (a new reference every fetch/add/remove
  // would otherwise retrigger the debounce and churn the UI).
  useEffect(() => {
    collaboratorsRef.current = collaborators;
  }, [collaborators]);

  const fetchCollaborators = useCallback(async () => {
    setLoading(true);
    setLoadFailed(false);
    try {
      const res = await fetch(`/api/share/${shareId}/collaborators`);
      if (!res.ok) setLoadFailed(true);
      else {
        const data = await res.json();
        setCollaborators(data.collaborators ?? []);
        if (data.ownerId) setOwnerId(data.ownerId);
      }
    } catch {
      setLoadFailed(true);
    } finally {
      setLoading(false);
    }
  }, [shareId]);

  // Fetch exactly once per open. Guarding on collaborators.length caused a
  // re-fetch loop for shares with zero collaborators (the GET legitimately
  // returns []), which flipped `loading` repeatedly and flashed the
  // spinner ↔ content swap. A ref tracks whether we've already fetched.
  useEffect(() => {
    if (open && !fetchedRef.current) {
      fetchedRef.current = true;
      fetchCollaborators();
    }
    if (!open) fetchedRef.current = false; // allow a fresh fetch on reopen
  }, [open, fetchCollaborators]);

  // Debounced user search
  useEffect(() => {
    if (searchTimer.current) clearTimeout(searchTimer.current);
    setSearchNote(null);
    if (query.trim().length < 2) {
      setResults([]);
      return;
    }
    let stale = false;
    searchTimer.current = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await fetch(
          `/api/user/search?q=${encodeURIComponent(query.trim())}`,
        );
        if (stale) return;
        if (!res.ok) {
          setResults([]);
          setSearchNote("collabSearchFailed");
        } else {
          const data = await res.json();
          if (stale) return;
          const users: SearchResult[] = data.users ?? [];
          const existingIds = new Set(
            collaboratorsRef.current.map((c) => c.userId),
          );
          const invitable = users.filter((u) => !existingIds.has(u.id));
          setResults(invitable);
          if (users.length === 0) setSearchNote("collabNoAccount");
          else if (invitable.length === 0) setSearchNote("collabAllInvited");
        }
      } catch {
        if (stale) return;
        setResults([]);
        setSearchNote("collabSearchFailed");
      } finally {
        setSearching(false);
      }
    }, 400);
    return () => {
      stale = true;
      if (searchTimer.current) clearTimeout(searchTimer.current);
    };
  }, [query]);

  const handleAdd = async (user: SearchResult) => {
    setAdding(user.id);
    setActionError(null);
    try {
      const res = await fetch(`/api/share/${shareId}/collaborators`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: user.id }),
      });
      if (res.ok) {
        const data = await res.json();
        setCollaborators((prev) => [
          ...prev,
          {
            userId: data.collaborator.userId,
            name: data.collaborator.name,
            addedAt: new Date().toISOString(),
            status: "pending",
          },
        ]);
        setResults((prev) => prev.filter((r) => r.id !== user.id));
        setQuery("");
      } else {
        const data = await res.json().catch(() => null) as { error?: string } | null;
        setActionError(data?.error ?? t.collabInviteFailed);
      }
    } catch {
      setActionError(t.collabInviteOffline);
    } finally {
      setAdding(null);
    }
  };

  const handleRemove = async (targetUserId: string) => {
    setRemoving(targetUserId);
    setActionError(null);
    try {
      const res = await fetch(`/api/share/${shareId}/collaborators`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: targetUserId }),
      });
      if (res.ok) {
        setCollaborators((prev) =>
          prev.filter((c) => c.userId !== targetUserId),
        );
      } else {
        setActionError(t.collabRemoveFailed);
      }
    } catch {
      setActionError(t.collabRemoveOffline);
    } finally {
      setRemoving(null);
    }
  };

  return (
    <div className="mt-3" id={panelId}>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className="inline-flex min-h-11 items-center gap-2 px-3 py-2 text-sm font-bold rounded-lg border bg-surface border-border text-text-secondary hover:border-accent/30 hover:text-accent active:scale-[0.98] transition-all cursor-pointer"
      >
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <path d="M23 21v-2a4 4 0 00-3-3.87" />
          <path d="M16 3.13a4 4 0 010 7.75" />
        </svg>
        {t.collabManageAccess}
        {collaborators.length > 0 && (
          <span className="ml-1 px-2 py-1 text-xs font-extrabold bg-accent-surface text-accent rounded-full">
            {collaborators.length}
          </span>
        )}
        <svg
          width="12"
          height="12"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={`transition-transform ${open ? "rotate-180" : ""}`}
          aria-hidden="true"
        >
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </button>

      {open && (
        <div className="mt-3 border border-border rounded-xl bg-surface overflow-hidden animate-fade-in">
          {/* Search input (owner only) */}
          {isOriginalOwner && (
            <div className="p-3 border-b border-border">
              <div className="relative">
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={t.collabSearchPlaceholder}
                  aria-label={t.collabSearchPlaceholder}
                  className="w-full min-h-11 pl-8 pr-3 py-2 text-sm bg-surface-alt border border-border rounded-lg text-text-primary placeholder:text-text-tertiary focus:outline-none focus:ring-2 focus:ring-accent/40 focus:border-accent"
                />
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="absolute left-2.5 top-1/2 -translate-y-1/2 text-text-tertiary"
                  aria-hidden="true"
                >
                  <circle cx="11" cy="11" r="8" />
                  <line x1="21" y1="21" x2="16.65" y2="16.65" />
                </svg>
                {searching && (
                  <span className="absolute right-2.5 top-1/2 -translate-y-1/2 w-3 h-3 border-[1.5px] border-accent/30 border-t-accent rounded-full animate-spin" />
                )}
              </div>

              {searchNote && (
                <p role="status" className="mt-2 text-sm text-text-secondary">{t[searchNote]}</p>
              )}

              {results.length > 0 && (
                <div className="mt-2 space-y-1">
                  {results.map((user) => (
                    <div
                      key={user.id}
                      className="flex items-center gap-2 px-2 py-2 rounded-lg hover:bg-surface-alt/50"
                    >
                      <img
                        src={user.imageUrl}
                        alt=""
                        className="w-6 h-6 rounded-full object-cover"
                      />
                      <span className="text-xs font-bold text-text-primary flex-1 truncate">
                        {user.name}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleAdd(user)}
                        disabled={adding === user.id}
                        className={buttonClass({ className: "min-w-14" })}
                      >
                        {adding === user.id ? "..." : t.add}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* People with access */}
          {loading ? (
            <div className="px-4 py-6 text-center">
              <span className="inline-block w-4 h-4 border-2 border-accent/30 border-t-accent rounded-full animate-spin" />
            </div>
          ) : loadFailed ? (
            <div role="alert" className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
              <p className="text-sm text-text-secondary">{t.collabLoadFailed}</p>
              <Button variant="secondary" size="sm" onClick={fetchCollaborators}>{t.tryAgain}</Button>
            </div>
          ) : (
            <div className="divide-y divide-border">
              {/* Owner row (always shown) */}
              <div className="flex items-center gap-2 px-4 py-3">
                <div className="w-7 h-7 rounded-full bg-accent/15 flex items-center justify-center flex-shrink-0">
                  <svg
                    width="12"
                    height="12"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="text-accent"
                    aria-hidden="true"
                  >
                    <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
                  </svg>
                </div>
                <div className="flex-1 min-w-0">
                  {isOriginalOwner && (
                    <span className="text-xs font-bold text-text-primary block">
                      {t.collabYou}
                    </span>
                  )}
                  <span className="text-xs text-accent font-semibold">
                    {t.collabOwner}
                  </span>
                </div>
              </div>

              {/* Collaborators */}
              {collaborators.map((collab) => (
                <div
                  key={collab.userId}
                  className="flex items-center gap-2 px-4 py-3"
                >
                  {/* Initials avatar — decorative since the name is shown in the adjacent span */}
                  <div
                    className="w-7 h-7 rounded-full bg-surface-alt flex items-center justify-center flex-shrink-0"
                    aria-hidden="true"
                  >
                    <span className="text-xs font-extrabold text-text-secondary">
                      {collab.name.charAt(0).toUpperCase()}
                    </span>
                  </div>
                  <div className="flex-1 min-w-0">
                    <span className="text-xs font-bold text-text-primary truncate block">
                      {collab.name}
                      {collab.status === "pending" && (
                        <span className="ml-2 px-2 py-1 text-xs font-semibold rounded-lg bg-amber-500/10 text-warning">
                          {t.collabPending}
                        </span>
                      )}
                    </span>
                    <span className="text-xs text-text-tertiary">
                      {collab.status === "pending" ? t.collabInviteSent : t.collabCanEdit}{" "}
                      &middot;{" "}
                      {t.collabAdded.replace("{date}", new Date(collab.addedAt).toLocaleDateString(undefined, {
                        month: "short",
                        day: "numeric",
                      }))}
                    </span>
                  </div>
                  {isOriginalOwner && (
                    <button
                      type="button"
                      onClick={() => handleRemove(collab.userId)}
                      disabled={removing === collab.userId}
                      aria-label={t.collabRemove.replace("{name}", () => collab.name)}
                      className="min-h-11 px-3 py-2 text-sm font-bold text-danger hover:bg-red-500/10 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                    >
                      {removing === collab.userId ? "..." : t.remove}
                    </button>
                  )}
                </div>
              ))}

              {collaborators.length === 0 && (
                <div className="px-4 py-4 text-center text-xs text-text-tertiary">
                  {t.collabEmpty}
                  {isOriginalOwner ? ` ${t.collabEmptyHint}` : ""}
                </div>
              )}
            </div>
          )}

          {actionError && (
            <div role="alert" className="border-t border-red-500/20 bg-red-500/10 px-4 py-3 text-xs font-semibold text-danger">
              {actionError}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
