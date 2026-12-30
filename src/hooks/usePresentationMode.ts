"use client";

import { useState, useEffect, useCallback } from "react";

export function usePresentationMode() {
  const [presentationMode, setPresentationMode] = useState(false);

  // Set data attribute on <html> for CSS variant
  useEffect(() => {
    if (!presentationMode) return;
    document.documentElement.setAttribute("data-presentation-mode", "");
    // Also when the report unmounts: the next page needs its site header.
    return () => document.documentElement.removeAttribute("data-presentation-mode");
  }, [presentationMode]);

  // Fullscreen API integration
  const enterFullscreen = useCallback(() => {
    document.documentElement.requestFullscreen?.().catch(() => {
      // Fullscreen not supported or blocked — presentation mode still works
    });
  }, []);

  const exitFullscreen = useCallback(() => {
    if (document.fullscreenElement) {
      document.exitFullscreen?.().catch(() => {});
    }
  }, []);

  // Auto-fullscreen when entering/exiting presentation mode
  useEffect(() => {
    if (presentationMode) {
      enterFullscreen();
    } else {
      exitFullscreen();
    }
  }, [presentationMode, enterFullscreen, exitFullscreen]);

  // Sync state when user exits fullscreen via Escape
  useEffect(() => {
    const handler = () => {
      if (!document.fullscreenElement && presentationMode) {
        setPresentationMode(false);
      }
    };
    document.addEventListener("fullscreenchange", handler);
    return () => document.removeEventListener("fullscreenchange", handler);
  }, [presentationMode]);

  // F5 keyboard shortcut to toggle presentation mode
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key !== "F5") return;
      // Don't hijack refresh while the user is typing in a field.
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
      e.preventDefault();
      setPresentationMode((prev) => !prev);
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  return { presentationMode, setPresentationMode };
}
