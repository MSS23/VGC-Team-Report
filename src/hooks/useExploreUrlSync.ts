"use client";

import { useState, useEffect, useCallback, useSyncExternalStore } from "react";
import type { SearchCategory } from "@/components/explore/ExploreFilters";

export interface FilterState {
  query: string;
  sort: "newest" | "updated" | "popular" | "views";
  searchCategory: SearchCategory;
  regulation: string;
  eventType: string;
  archetype: string;
  species: string;
  excludeSpecies: string;
  placement: string;
  followingOnly: boolean;
  tournamentMode: boolean;
  hasRental: boolean;
}

interface ExploreUrlSyncResult extends FilterState {
  /** False on the server and in the first render, which do not know the filters in the URL. */
  ready: boolean;
  setQuery: (v: string) => void;
  setSort: (v: "newest" | "updated" | "popular" | "views") => void;
  setSearchCategory: (v: SearchCategory) => void;
  setRegulation: (v: string) => void;
  setEventType: (v: string) => void;
  setArchetype: (v: string) => void;
  setSpecies: (v: string) => void;
  setExcludeSpecies: (v: string) => void;
  setPlacement: (v: string) => void;
  setFollowingOnly: (v: boolean) => void;
  setTournamentMode: (v: boolean) => void;
  setHasRental: (v: boolean) => void;
}

const DEFAULTS: FilterState = {
  query: "",
  sort: "newest",
  searchCategory: "all",
  regulation: "",
  eventType: "",
  archetype: "",
  species: "",
  excludeSpecies: "",
  placement: "",
  followingOnly: false,
  tournamentMode: false,
  hasRental: false,
};

/** Pure function — parses URLSearchParams string into FilterState */
export function parseFiltersFromUrl(searchString: string): FilterState {
  const params = new URLSearchParams(searchString);

  const sort = params.get("sort") as FilterState["sort"];
  const searchCategory = params.get("searchType") as SearchCategory;

  return {
    query: params.get("q") ?? DEFAULTS.query,
    sort: sort && ["newest", "updated", "popular", "views"].includes(sort) ? sort : DEFAULTS.sort,
    searchCategory:
      searchCategory && ["all", "pokemon", "tournament", "creator"].includes(searchCategory)
        ? searchCategory
        : DEFAULTS.searchCategory,
    regulation: params.get("regulation") ?? DEFAULTS.regulation,
    eventType: params.get("eventType") ?? DEFAULTS.eventType,
    archetype: params.get("archetype") ?? DEFAULTS.archetype,
    species: params.get("species") ?? DEFAULTS.species,
    excludeSpecies: params.get("excludeSpecies") ?? DEFAULTS.excludeSpecies,
    placement: params.get("placement") ?? DEFAULTS.placement,
    followingOnly: params.get("following") === "1",
    tournamentMode: params.get("tournament") === "1",
    hasRental: params.get("hasRental") === "1",
  };
}

/** Pure function — builds URLSearchParams string from FilterState (omits defaults) */
export function buildUrlSearch(filters: FilterState): string {
  const params = new URLSearchParams();

  if (filters.query) params.set("q", filters.query);
  if (filters.sort !== DEFAULTS.sort) params.set("sort", filters.sort);
  if (filters.searchCategory !== DEFAULTS.searchCategory) params.set("searchType", filters.searchCategory);
  if (filters.regulation) params.set("regulation", filters.regulation);
  if (filters.eventType) params.set("eventType", filters.eventType);
  if (filters.archetype) params.set("archetype", filters.archetype);
  if (filters.species) params.set("species", filters.species);
  if (filters.excludeSpecies) params.set("excludeSpecies", filters.excludeSpecies);
  if (filters.placement) params.set("placement", filters.placement);
  if (filters.followingOnly) params.set("following", "1");
  if (filters.tournamentMode) params.set("tournament", "1");
  if (filters.hasRental) params.set("hasRental", "1");

  return params.toString();
}

const subscribe = () => () => {};

/**
 * Bidirectionally syncs explore filter state with browser URL search params.
 * - After hydration: reads initial state from window.location.search. The first render must match the
 *   HTML of the server, which has no filters.
 * - On every state change: updates URL via replaceState (no history pollution)
 * - Only non-default values are written to the URL (clean URLs)
 */
export function useExploreUrlSync(): ExploreUrlSyncResult {
  const ready = useSyncExternalStore(subscribe, () => true, () => false);
  const [urlFilters, setFilters] = useState(() => (typeof window === "undefined" ? DEFAULTS : parseFiltersFromUrl(window.location.search)));
  const filters = ready ? urlFilters : DEFAULTS;

  // Sync state -> URL on filter change.
  //
  // Debounced + de-duped on purpose: this used to call replaceState on every
  // keystroke in the search box. Browsers cap history.replaceState() at ~100
  // calls / 30s and throw SecurityError past that — trivially hit by typing a
  // search query. Coalescing bursts into a single write (and skipping no-op
  // writes when the URL already matches) keeps us well under the cap while
  // still landing on the correct shareable URL once the user pauses.
  useEffect(() => {
    if (!ready) return;
    const search = buildUrlSearch(filters);
    const newUrl = search ? `${window.location.pathname}?${search}` : window.location.pathname;
    if (newUrl === window.location.pathname + window.location.search) return;
    const id = window.setTimeout(() => {
      // Re-check at write time — another effect run may have already synced it.
      if (newUrl !== window.location.pathname + window.location.search) {
        window.history.replaceState({}, "", newUrl);
      }
    }, 300);
    return () => window.clearTimeout(id);
  }, [filters, ready]);

  // Setters must be identity-stable AND bail out on no-op values. The old
  // plain arrows were recreated every render and always produced a new
  // filters object — combined with ExploreFilters' debounce effect (which
  // lists onQueryChange in its deps) that formed a perpetual 300ms
  // re-render loop on /explore from mount, without any user input.
  const makeSetter = <K extends keyof FilterState>(key: K) =>
    (v: FilterState[K]) => setFilters((f) => (f[key] === v ? f : { ...f, [key]: v }));
  /* eslint-disable react-hooks/exhaustive-deps */
  const setQuery = useCallback(makeSetter("query"), []);
  const setSort = useCallback(makeSetter("sort"), []);
  const setSearchCategory = useCallback(makeSetter("searchCategory"), []);
  const setRegulation = useCallback(makeSetter("regulation"), []);
  const setEventType = useCallback(makeSetter("eventType"), []);
  const setArchetype = useCallback(makeSetter("archetype"), []);
  const setSpecies = useCallback(makeSetter("species"), []);
  const setExcludeSpecies = useCallback(makeSetter("excludeSpecies"), []);
  const setPlacement = useCallback(makeSetter("placement"), []);
  const setFollowingOnly = useCallback(makeSetter("followingOnly"), []);
  const setTournamentMode = useCallback(makeSetter("tournamentMode"), []);
  const setHasRental = useCallback(makeSetter("hasRental"), []);
  /* eslint-enable react-hooks/exhaustive-deps */

  return {
    ...filters,
    ready,
    setQuery,
    setSort,
    setSearchCategory,
    setRegulation,
    setEventType,
    setArchetype,
    setSpecies,
    setExcludeSpecies,
    setPlacement,
    setFollowingOnly,
    setTournamentMode,
    setHasRental,
  };
}
