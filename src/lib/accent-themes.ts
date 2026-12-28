/** Accent color themes unlockable via view milestones */

export interface AccentTheme {
  id: string;
  name: string;
  accent: string;
  accentLight: string;
  accentSurface: string;
  darkAccent: string;
  darkSurface: string;
}

export const ACCENT_THEMES: AccentTheme[] = [
  { id: "rose",    name: "Rose",       accent: "#DF1D47", accentLight: "#FDA4AF", accentSurface: "#FFF1F2", darkAccent: "#FB7185", darkSurface: "#3B1525" },
  { id: "ocean",   name: "Ocean Blue", accent: "#2563EB", accentLight: "#93C5FD", accentSurface: "#EFF6FF", darkAccent: "#60A5FA", darkSurface: "#172554" },
  { id: "emerald", name: "Emerald",    accent: "#04835C", accentLight: "#6EE7B7", accentSurface: "#ECFDF5", darkAccent: "#34D399", darkSurface: "#064E3B" },
  { id: "amber",   name: "Amber",      accent: "#AD5F05", accentLight: "#FCD34D", accentSurface: "#FFFBEB", darkAccent: "#FBBF24", darkSurface: "#451A03" },
  { id: "violet",  name: "Violet",     accent: "#7C3AED", accentLight: "#C4B5FD", accentSurface: "#F5F3FF", darkAccent: "#A78BFA", darkSurface: "#2E1065" },
  { id: "sunset",  name: "Sunset",     accent: "#C64B0A", accentLight: "#FDBA74", accentSurface: "#FFF7ED", darkAccent: "#FB923C", darkSurface: "#431407" },
];

/** View tiers — each tier unlocks one additional theme */
export const VIEW_TIERS = [
  { views: 0,    unlocks: 1 },  // Rose is always available
  { views: 100,  unlocks: 2 },
  { views: 500,  unlocks: 3 },
  { views: 1000, unlocks: 4 },
  { views: 5000, unlocks: 6 },  // All themes
] as const;

/** How many themes are unlocked for a given total view count */
export function getUnlockedCount(totalViews: number): number {
  let unlocked = 1;
  for (const tier of VIEW_TIERS) {
    if (totalViews >= tier.views) unlocked = tier.unlocks;
  }
  return unlocked;
}

/** Get the next tier milestone the user hasn't reached yet, or null if all unlocked */
export function getNextTier(totalViews: number): { views: number; unlocks: number } | null {
  for (const tier of VIEW_TIERS) {
    if (totalViews < tier.views) return tier;
  }
  return null;
}

/**
 * Apply a specific accent theme to the document root.
 *
 * These writes are INLINE, so they outrank every selector, `[data-dark-mode]`
 * included. That is why the mode has to be resolved HERE and the matching half
 * written: the same thing `useTheme.applyTheme` does, off the same signal
 * (`data-dark-mode` on <html>, set by `useDarkMode`/the blocking bootstrap).
 *
 * REGRESSION (VGC-427): this used to write the LIGHT half unconditionally, so
 * in dark mode the picked theme rendered its light accent on the #0B0B1A
 * background — `text-accent` measured 3.42-4.10 : 1 (violet worst) against the
 * 4.5 : 1 bar — and pinned its near-white `--accent-surface` there, where the
 * dark `--text-primary` (#F0EDE6) landed at 1.06-1.13 : 1, i.e. invisible. The
 * dark halves were already in the data (`darkAccent` / `darkSurface`); nothing
 * selected them. Dark now measures 7.16-11.68 : 1 for the accent and 8.31+ : 1
 * for text on its surface.
 *
 * `--accent-foreground` is deliberately NOT pinned any more. `globals.css`
 * already scopes it per mode (#FFFFFF on `:root`, #0B0B1A under
 * `[data-dark-mode]`), and now that the accent we write always matches the
 * live mode, the stylesheet's ink is the correct one — white on the light
 * accents is >= 4.76 : 1, #0B0B1A on the dark accents >= 7.16 : 1. Pinning
 * white survived a toggle into dark mode (2.69 : 1 on its pastel), and pinning
 * either value left the wrong ink behind for the other mode.
 *
 * STILL OPEN (not a contrast defect): a theme picked here is lost on the next
 * dark-mode toggle, because `useTheme`'s observer rewrites `--accent` from the
 * gen preset. The fallback is that preset's own correctly-moded half, so the
 * result stays legible; restoring the user's pick across a toggle needs this
 * path routed through the `--random-accent-*` data properties plus the
 * `:root[data-dark-mode][data-random-accent]` mapping that `random-accent.ts`
 * documents, which is its own change.
 */
export function applyAccentTheme(theme: AccentTheme): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  const isDark = root.hasAttribute("data-dark-mode");
  root.style.setProperty("--accent", isDark ? theme.darkAccent : theme.accent);
  // The pale tint reads on both backgrounds (every tint here clears 10 : 1 on
  // #0B0B1A), so both modes share it — as random-accent.ts and the gen presets
  // already do.
  root.style.setProperty("--accent-light", theme.accentLight);
  root.style.setProperty("--accent-surface", isDark ? theme.darkSurface : theme.accentSurface);
  // Drop a pin left by an earlier apply in this session, so the stylesheet's
  // per-mode ink always applies. (`--accent-dark` / `--accent-surface-dark`
  // were written here too and nothing ever read them.)
  for (const dead of ["--accent-foreground", "--accent-dark", "--accent-surface-dark"]) {
    root.style.removeProperty(dead);
  }
}
