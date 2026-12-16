"use client";

import { useCallback, useSyncExternalStore } from "react";
import { readStorage, writeStorage, STORAGE_KEYS } from "@/lib/utils/safe-storage";

// ─── Shared external store so ALL useDarkMode() callers share state ────

const STORAGE_KEY = STORAGE_KEYS.darkMode;
const listeners = new Set<() => void>();

let darkModeValue = false;

// Load from localStorage on module init (client only)
if (typeof window !== "undefined") {
  const stored = readStorage(STORAGE_KEY);
  if (stored !== null) {
    darkModeValue = stored === "true";
  } else {
    // Respect system preference when no saved preference exists (or cannot be
    // read), which is what the blocking script in layout.tsx <head> does too.
    // Without matchMedia (jsdom, old webviews) stay light: a throw here would
    // break every module that imports this one.
    darkModeValue =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-color-scheme: dark)").matches;
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function getSnapshot(): boolean {
  return darkModeValue;
}

function getServerSnapshot(): boolean {
  return false;
}

function applyDarkMode(dark: boolean) {
  if (dark) {
    document.documentElement.setAttribute("data-dark-mode", "");
  } else {
    document.documentElement.removeAttribute("data-dark-mode");
  }
}

function setDarkModeValue(dark: boolean) {
  if (dark === darkModeValue) return;
  darkModeValue = dark;
  writeStorage(STORAGE_KEY, String(dark));
  if (typeof document !== "undefined") applyDarkMode(dark);
  listeners.forEach((fn) => fn());
}

// Dark mode is already applied by the blocking script in layout.tsx <head>,
// so no need for a redundant RAF here — that would cause a flash.

export function useDarkMode() {
  const darkMode = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const setDarkMode = useCallback((dark: boolean) => setDarkModeValue(dark), []);
  const toggleDarkMode = useCallback(() => setDarkModeValue(!darkModeValue), []);
  return { darkMode, setDarkMode, toggleDarkMode };
}
