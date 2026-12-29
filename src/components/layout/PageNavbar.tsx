"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { SignInButton, UserButton, useAuth } from "@clerk/nextjs";
import { PageContainer } from "@/components/layout/PageContainer";
import { buttonClass } from "@/components/ui/Button";
import { LanguageSelector } from "@/components/ui/LanguageSelector";
import { cn } from "@/lib/utils/cn";

type PageKey = "home" | "changelog" | "feedback" | "explore" | "dashboard" | "compare" | "privacy" | "terms" | "creator" | "champions";

interface PageNavbarProps {
  darkMode: boolean;
  onToggleDarkMode: () => void;
  activePage?: PageKey;
}

const SIGN_IN = buttonClass({ variant: "secondary", className: "px-3 sm:px-4" });

const ICONS = {
  create: "M12 5v14M5 12h14",
  explore: "M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z",
  champions: "M13 10V3L4 14h7v7l9-11h-7z",
  compare: "M18 20V10M12 20V4M6 20v-6",
  changelog: "M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2",
  feedback: "M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z",
  dashboard: "M4 6h16M4 12h16M4 18h7",
} as const;

/** The four jobs people come for. Everything else lives in "More" and the footer. */
const PRIMARY_LINKS = [
  { href: "/", label: "Create", key: "home", icon: ICONS.create },
  { href: "/explore", label: "Explore", key: "explore", icon: ICONS.explore },
  { href: "/champions", label: "Champions", key: "champions", icon: ICONS.champions },
  { href: "/compare", label: "Compare", key: "compare", icon: ICONS.compare },
] as const;

const MORE_LINKS = [
  { href: "/changelog", label: "Updates", key: "changelog", icon: ICONS.changelog },
  { href: "/feedback", label: "Feedback", key: "feedback", icon: ICONS.feedback },
] as const;

function NavIcon({ d, size = 16, strokeWidth = 2 }: { d: string; size?: number; strokeWidth?: number | string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

/** Wordmark plus a six-slot mark: a team is six Pokémon, a report lays them out. */
function Wordmark() {
  return (
    <Link href="/" aria-label="VGC Team Report home" className="group flex min-h-11 flex-shrink-0 items-center gap-2 rounded-lg">
      <span aria-hidden="true" className="grid grid-cols-3 gap-[3px] rounded-lg bg-text-primary p-[5px] transition-transform duration-200 group-hover:scale-105 group-active:scale-95">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <span key={i} className={`h-[5px] w-[5px] rounded-[1.5px] ${i === 0 ? "bg-accent" : "bg-background"}`} />
        ))}
      </span>
      <span data-nav-label className="text-sm min-[420px]:text-base font-extrabold tracking-tight leading-none whitespace-nowrap">
        <span className="text-text-primary">VGC Team</span>
        <span className="text-accent"> Report</span>
      </span>
    </Link>
  );
}

export function PageNavbar({ darkMode, onToggleDarkMode, activePage }: PageNavbarProps) {
  const { isLoaded, isSignedIn } = useAuth();
  const [moreOpen, setMoreOpen] = useState(false);
  const moreMenuRef = useRef<HTMLDivElement>(null);

  // Wait for Clerk to load before showing auth UI to prevent flash
  const showSignIn = isLoaded && !isSignedIn;
  const showUser = isLoaded && isSignedIn;
  const moreActive = MORE_LINKS.some((link) => link.key === activePage);

  useEffect(() => {
    if (!moreOpen) return;
    const close = (event: MouseEvent) => {
      if (!moreMenuRef.current?.contains(event.target as Node)) setMoreOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMoreOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [moreOpen]);

  const linkClass = (active: boolean) =>
    `relative inline-flex min-h-11 items-center px-3 text-sm font-semibold rounded-lg transition-colors duration-150 ${
      active ? "text-text-primary" : "text-text-secondary hover:text-text-primary hover:bg-surface-alt"
    }`;
  const activeBar = <span aria-hidden="true" className="absolute inset-x-3 -bottom-[9px] sm:-bottom-[11px] h-[2px] rounded-full bg-accent" />;

  return (
    <>
      <header className="sticky top-0 z-40 backdrop-blur-xl backdrop-saturate-150 bg-surface/85 border-b border-border/70 sticky-header-standalone">
        <PageContainer className="h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-4">
          <Wordmark />

          {/* Desktop: the four jobs, then More */}
          <nav className="hidden sm:flex items-center gap-1" aria-label="Primary navigation">
            {PRIMARY_LINKS.map((link) => {
              const active = activePage === link.key;
              return (
                <Link
                  key={link.key}
                  href={link.href}
                  aria-current={active ? "page" : undefined}
                  className={`${linkClass(active)} ${link.key === "compare" ? "hidden lg:inline-flex" : ""}`}
                >
                  {link.label}
                  {active && activeBar}
                </Link>
              );
            })}
            <div className="relative" ref={moreMenuRef}>
              <button
                type="button"
                onClick={() => setMoreOpen((open) => !open)}
                aria-expanded={moreOpen}
                aria-controls="nav-more-menu"
                className={`${linkClass(moreOpen || moreActive)} gap-1 cursor-pointer`}
              >
                More
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={`transition-transform duration-200 ${moreOpen ? "rotate-180" : ""}`}>
                  <polyline points="6 9 12 15 18 9" />
                </svg>
              </button>
              {/* Kept in the DOM (hidden) so every link is in the prerendered HTML. */}
              <div
                id="nav-more-menu"
                aria-label="More navigation"
                hidden={!moreOpen}
                className="absolute right-0 top-full z-50 mt-2 w-52 rounded-xl border border-border bg-surface p-2 shadow-xl shadow-black/5 animate-fade-in"
              >
                <Link
                  href="/compare"
                  onClick={() => setMoreOpen(false)}
                  className={`lg:hidden flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-semibold transition-colors ${
                    activePage === "compare" ? "bg-accent-surface text-accent" : "text-text-secondary hover:bg-surface-alt hover:text-text-primary"
                  }`}
                >
                  <NavIcon d={ICONS.compare} />
                  Compare
                </Link>
                {MORE_LINKS.map((link) => (
                  <Link
                    key={link.key}
                    href={link.href}
                    onClick={() => setMoreOpen(false)}
                    className={`flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-semibold transition-colors ${
                      activePage === link.key ? "bg-accent-surface text-accent" : "text-text-secondary hover:bg-surface-alt hover:text-text-primary"
                    }`}
                  >
                    <NavIcon d={link.icon} />
                    {link.label}
                  </Link>
                ))}
              </div>
            </div>
          </nav>

          {/* Right: preferences (quiet), then account */}
          <div className="flex flex-shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={onToggleDarkMode}
              className="min-w-11 min-h-11 flex items-center justify-center rounded-lg text-text-secondary hover:text-text-primary hover:bg-surface-alt transition-colors cursor-pointer"
              aria-label={darkMode ? "Switch to light mode" : "Switch to dark mode"}
            >
              {darkMode ? (
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="5" /><line x1="12" y1="1" x2="12" y2="3" /><line x1="12" y1="21" x2="12" y2="23" /><line x1="4.22" y1="4.22" x2="5.64" y2="5.64" /><line x1="18.36" y1="18.36" x2="19.78" y2="19.78" /><line x1="1" y1="12" x2="3" y2="12" /><line x1="21" y1="12" x2="23" y2="12" /><line x1="4.22" y1="19.78" x2="5.64" y2="18.36" /><line x1="18.36" y1="5.64" x2="19.78" y2="4.22" /></svg>
              ) : (
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z" /></svg>
              )}
            </button>
            <LanguageSelector />
            {/* Holds the button's place until Clerk answers, so the links do not move. */}
            {!isLoaded && <span aria-hidden="true" className={cn(SIGN_IN, "invisible")}>Sign in</span>}
            {showSignIn && (
              <SignInButton mode="modal">
                <button type="button" data-nav-label className={SIGN_IN}>Sign in</button>
              </SignInButton>
            )}
            {showUser && (
              <>
                <Link
                  href="/dashboard"
                  aria-current={activePage === "dashboard" ? "page" : undefined}
                  className={`hidden lg:inline-flex ${linkClass(activePage === "dashboard")}`}
                >
                  Dashboard
                </Link>
                <UserButton appearance={{ elements: { userButtonTrigger: "min-w-11 min-h-11", avatarBox: "w-8 h-8" } }} />
              </>
            )}
          </div>
        </PageContainer>
      </header>

      {/* Mobile bottom tab bar — always render all 5 tabs to prevent layout shift */}
      <nav className="sm:hidden fixed bottom-0 left-0 right-0 z-50 bg-surface/95 backdrop-blur-xl backdrop-saturate-150 border-t border-border/70 safe-bottom safe-x" aria-label="Mobile navigation">
        <div className="flex items-stretch justify-around px-1 pt-1 pb-1">
          {[...PRIMARY_LINKS, { href: "/dashboard", label: "You", key: "dashboard" as const, icon: ICONS.dashboard }].map((link) => {
            const isActive = activePage === link.key;
            return (
              <Link
                key={link.key}
                href={link.href}
                aria-current={isActive ? "page" : undefined}
                className={`relative flex min-h-12 flex-1 flex-col items-center justify-center gap-1 rounded-xl px-1 transition-colors duration-150 active:bg-surface-alt ${
                  isActive ? "text-accent" : "text-text-secondary"
                }`}
              >
                {isActive && <span aria-hidden="true" className="absolute top-0 left-1/2 -translate-x-1/2 w-6 h-[2px] rounded-full bg-accent" />}
                <NavIcon d={link.icon} size={20} strokeWidth={isActive ? 2.4 : 1.8} />
                <span className="text-xs leading-none font-semibold">{link.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}
