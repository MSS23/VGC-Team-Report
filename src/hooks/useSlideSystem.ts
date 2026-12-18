"use client";

import { useMemo, useCallback, useLayoutEffect, useRef } from "react";
import { useSlideNavigation } from "@/hooks/useSlideNavigation";
import type { TeamAnalysis } from "@/lib/types/analysis";
import type { MatchupPlan } from "@/hooks/useMatchupPlans";
import type { TranslationKeys } from "@/lib/i18n/translations/en";

interface SlideSystemOptions {
  analysis: TeamAnalysis | null;
  speciesKeys: string[];
  plans: MatchupPlan[];
  hiddenSlides: Set<string>;
  isHidden: (key: string) => boolean;
  toggleSlide: (key: string) => void;
  togglePlanSlide: (planId: string) => void;
  creatorMode: boolean;
  presentationMode: boolean;
  paste: string;
  darkMode: boolean;
  setDarkMode: (v: boolean) => void;
  setPresentationMode: (v: boolean) => void;
  setShowShortcutHint: (fn: (v: boolean) => boolean) => void;
  handleUndo: () => void;
  handleRedo: () => void;
  setCreatorMode: (v: boolean) => void;
  onMoveSlideUp?: () => void;
  onMoveSlideDown?: () => void;
  t: TranslationKeys;
}

export function useSlideSystem(opts: SlideSystemOptions) {
  const {
    // hiddenSlides stays in SlideSystemOptions (visibility is read via
    // isHidden) but the raw Set is unused here, so it is left undestructured.
    analysis, speciesKeys, plans,
    isHidden, toggleSlide, togglePlanSlide,
    creatorMode, presentationMode, paste,
    darkMode, setDarkMode, setPresentationMode, setShowShortcutHint,
    handleUndo, handleRedo, setCreatorMode, onMoveSlideUp, onMoveSlideDown, t,
  } = opts;

  // Build ALL slide keys and labels
  const { allSlideKeys, allSlideLabels } = useMemo(() => {
    if (!analysis) return { allSlideKeys: [] as string[], allSlideLabels: [] as string[] };
    const keys: string[] = [
      "overview",
      "common-modes",
      ...speciesKeys,
      "speed-tiers",
      "offensive-coverage",
      "defensive-coverage",
      ...plans.map((p) => `matchup-${p.id}`),
      "matchup-sheet",
    ];
    const labels: string[] = [
      t.overview,
      (t as unknown as Record<string, string | undefined>).commonModesTitle ?? "Common Modes",
      ...analysis.pokemon.map((mon) => mon.parsed.species),
      t.teamAnalysisLabel,
      "Offensive",
      "Defensive",
      ...plans.map((p) => `vs. ${p.opponentLabel}`),
      t.matchupsLabel,
    ];
    return { allSlideKeys: keys, allSlideLabels: labels };
  }, [analysis, speciesKeys, plans, t]);

  const isSlideHiddenAt = useCallback((physicalIndex: number) => {
    const key = allSlideKeys[physicalIndex];
    if (!key) return false;
    if (key.startsWith("matchup-") && key !== "matchup-sheet") {
      const planId = key.slice("matchup-".length);
      const plan = plans.find((p) => p.id === planId);
      return plan?.showSlide === false;
    }
    return isHidden(key);
  }, [allSlideKeys, plans, isHidden]);

  const visibleIndices = useMemo(() => {
    const all = allSlideKeys.map((_, i) => i);
    if (creatorMode && !presentationMode) return all;
    return all.filter((i) => !isSlideHiddenAt(i));
  }, [allSlideKeys, creatorMode, presentationMode, isSlideHiddenAt]);

  const totalSlides = visibleIndices.length;

  const toggleFullscreen = useCallback(() => {
    if (document.fullscreenElement) {
      document.exitFullscreen();
    } else {
      document.documentElement.requestFullscreen();
    }
  }, []);

  const {
    currentSlide, goToSlide, nextSlide, prevSlide, isFirst, isLast,
  } = useSlideNavigation({
    totalSlides,
    enabled: !!analysis,
    // Applying an investment-only edit should keep the builder and keyboard
    // focus on the current Pokémon. Other team edits still reset navigation.
    resetKey: paste.replace(/\r/g, "").split("\n").filter((line) => !/^\s*(?:EVs|SPs?|Stat Points):/i.test(line)).join("\n"),
    bypassFocusGuard: presentationMode,
    onEscape: presentationMode ? () => setPresentationMode(false) : undefined,
    onToggleDarkMode: () => setDarkMode(!darkMode),
    onToggleFullscreen: toggleFullscreen,
    onShowHelp: () => setShowShortcutHint((v: boolean) => !v),
    onTogglePresentation: () => setPresentationMode(!presentationMode),
    onUndo: handleUndo,
    onRedo: handleRedo,
    onToggleCreatorMode: () => setCreatorMode(!creatorMode),
    onToggleHideSlide: creatorMode ? () => {
      const key = allSlideKeys[physicalSlideRef.current ?? 0];
      if (key) {
        if (key.startsWith("matchup-")) {
          const planId = key.replace("matchup-", "");
          togglePlanSlide(planId);
        } else {
          toggleSlide(key);
        }
      }
    } : undefined,
    onMoveSlideUp: creatorMode ? onMoveSlideUp : undefined,
    onMoveSlideDown: creatorMode ? onMoveSlideDown : undefined,
  });

  const physicalSlide = visibleIndices[currentSlide] ?? 0;
  const physicalSlideRef = useRef(physicalSlide);
  useLayoutEffect(() => {
    physicalSlideRef.current = physicalSlide;
  });

  // Preserve physical slide position when visibleIndices changes
  const prevVisibleRef = useRef(visibleIndices);
  useLayoutEffect(() => {
    const prevVisible = prevVisibleRef.current;
    prevVisibleRef.current = visibleIndices;
    if (prevVisible === visibleIndices) return;
    const oldPhysical = prevVisible[currentSlide] ?? 0;
    const newVirtual = visibleIndices.indexOf(oldPhysical);
    if (newVirtual >= 0 && newVirtual !== currentSlide) {
      goToSlide(newVirtual);
    } else if (newVirtual < 0) {
      let closest = 0;
      let minDist = Infinity;
      for (let i = 0; i < visibleIndices.length; i++) {
        const dist = Math.abs(visibleIndices[i] - oldPhysical);
        if (dist < minDist) { minDist = dist; closest = i; }
      }
      goToSlide(closest);
    }
  }, [visibleIndices, currentSlide, goToSlide]);

  const slideLabels = useMemo(
    () => visibleIndices.map((i) => allSlideLabels[i]),
    [visibleIndices, allSlideLabels],
  );

  const slideHiddenStates = useMemo(
    () => visibleIndices.map((i) => isSlideHiddenAt(i)),
    [visibleIndices, isSlideHiddenAt],
  );

  const handleToggleCurrentSlide = useCallback(() => {
    const physIdx = visibleIndices[currentSlide];
    if (physIdx === undefined) return;
    const key = allSlideKeys[physIdx];
    if (!key) return;
    if (key.startsWith("matchup-") && key !== "matchup-sheet") {
      togglePlanSlide(key.slice("matchup-".length));
    } else {
      toggleSlide(key);
    }
  }, [currentSlide, visibleIndices, allSlideKeys, togglePlanSlide, toggleSlide]);

  return {
    currentSlide, goToSlide, nextSlide, prevSlide, isFirst, isLast,
    totalSlides, physicalSlide, slideLabels, slideHiddenStates,
    isSlideHiddenAt, handleToggleCurrentSlide, visibleIndices,
    allSlideKeys,
  };
}
