"use client";

// Banners, toasts and prompts of the report page (HomePageClient.tsx).
import type { ReactNode } from "react";
import { SignInButton } from "@clerk/nextjs";
import { PageContainer } from "@/components/layout/PageContainer";
import { cn } from "@/lib/utils/cn";
import { Button, buttonClass } from "@/components/ui/Button";
import { CloseIcon, EyeOffIcon, ForkIcon, WarningTriangleIcon } from "@/components/ui/icons";
import type { ForkedFromMeta } from "@/hooks/useShareUrl";

/** A notice above the report: one neutral row. On a phone the actions go below the text. */
function NoticeStrip({ text, dismiss, children }: { text: string; dismiss?: { label: string; onClick: () => void }; children?: ReactNode }) {
  return (
    <PageContainer className="pt-2">
      <div role="status" className="flex flex-wrap items-center rounded-xl border border-border bg-surface pl-4 pr-1 animate-fade-in sm:flex-nowrap sm:py-1">
        <p className={cn("min-w-0 flex-1 py-3 text-sm text-text-primary sm:py-1", !dismiss && "max-sm:flex-none max-sm:basis-full max-sm:pb-0")}>{text}</p>
        <div className="-ml-3 flex max-sm:order-1 max-sm:w-full">{children}</div>
        {dismiss && (
          <Button variant="ghost" onClick={dismiss.onClick} aria-label={dismiss.label} className="min-w-11 px-0">
            <CloseIcon width="14" height="14" aria-hidden="true" />
          </Button>
        )}
      </div>
    </PageContainer>
  );
}

/** Shown when the paste was restored from localStorage (signed-in only). */
export function WelcomeBackBanner({ onShare, onDismiss }: { onShare: () => void; onDismiss: () => void }) {
  return (
    <NoticeStrip text="Welcome back. Your team is restored and saves to your drafts." dismiss={{ label: "Dismiss welcome back banner", onClick: onDismiss }}>
      <Button variant="ghost" className="px-3 text-accent" onClick={() => { onShare(); onDismiss(); }}>Get my link</Button>
    </NoticeStrip>
  );
}

/**
 * The guest's draft notice and the first-visit tour offer, in one strip.
 * After the offer is dismissed the tour stays in the report menu.
 */
export function EditorNotice({ signedOut, tour }: { signedOut: boolean; tour?: { onStart: () => void; onDismiss: () => void } }) {
  if (!signedOut && !tour) return null;
  return (
    <NoticeStrip
      text={signedOut ? "Saved on this device only." : "New here?"}
      dismiss={tour && { label: "Dismiss tour offer", onClick: tour.onDismiss }}
    >
      {signedOut && (
        <SignInButton mode="modal">
          <button type="button" className={buttonClass({ variant: "ghost", className: "px-3 text-accent" })}>Sign in to save</button>
        </SignInButton>
      )}
      {tour && <Button variant="ghost" className="px-3" onClick={tour.onStart}>Take the tour</Button>}
    </NoticeStrip>
  );
}

/** URL length warning. */
export function UrlWarningBanner({ message }: { message: string }) {
  return (
    <div className="page-container pt-2">
      <div className="flex items-center gap-2 px-3 py-2 bg-amber-500/10 border border-amber-500/30 rounded-xl text-sm text-warning">
        <WarningTriangleIcon width="14" height="14" className="flex-shrink-0" />
        <span>{message}</span>
      </div>
    </div>
  );
}

/** Version comparison found no differences. */
export function NoVersionDiffToast({ version, onDismiss }: { version: number; onDismiss: () => void }) {
  return (
    <div className="fixed bottom-[calc(var(--slide-bar-height)+1rem)] left-1/2 -translate-x-1/2 z-50 animate-fade-in px-4 w-full max-w-[min(calc(100vw-1rem),28rem)]">
      <div
        role="status"
        aria-live="polite"
        className="flex items-center gap-1 bg-blue-600 text-white rounded-2xl shadow-2xl shadow-blue-900/40 px-3 py-2"
      >
        {/* Info icon */}
        <span className="w-8 h-8 flex items-center justify-center flex-shrink-0" aria-hidden>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="10" />
            <line x1="12" y1="16" x2="12" y2="12" />
            <line x1="12" y1="8" x2="12.01" y2="8" />
          </svg>
        </span>

        {/* Label */}
        <div className="flex items-center gap-2 px-1 sm:px-2 min-w-0">
          <span className="text-xs font-semibold truncate">No differences with</span>
          <span className="text-xs font-bold whitespace-nowrap tabular-nums">
            v{version}
          </span>
        </div>

        {/* Divider */}
        <span className="w-px h-5 bg-white/25 mx-1" aria-hidden />

        {/* Dismiss */}
        <button
          type="button"
          onClick={onDismiss}
          className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl hover:bg-white/15 active:scale-90 transition-all cursor-pointer flex-shrink-0"
          aria-label="Exit version comparison"
        >
          <CloseIcon width="12" height="12" strokeWidth="2.5" />
        </button>
      </div>
    </div>
  );
}

/** Fork attribution banner — shown on any report that was forked from another. */
export function ForkAttributionBanner({ forkedFrom }: { forkedFrom: ForkedFromMeta }) {
  return (
    <div className="flex items-center gap-3 px-4 py-3 mb-6 bg-accent/8 border border-accent/25 rounded-2xl animate-fade-in">
      <div className="flex-shrink-0 w-9 h-9 rounded-full bg-accent/15 flex items-center justify-center text-accent">
        <ForkIcon width="18" height="18" aria-hidden="true" />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold text-text-primary">
          Forked from{" "}
          {forkedFrom.deleted ? (
            <span className="text-text-tertiary italic">a deleted report</span>
          ) : (
            <a
              href={`/s/${forkedFrom.id}`}
              className="text-accent hover:underline font-bold"
            >
              {forkedFrom.tournamentName
                || (forkedFrom.creatorName ? `${forkedFrom.creatorName}'s team` : null)
                || (forkedFrom.species.length > 0 ? forkedFrom.species.slice(0, 3).join(" / ") : "the original report")}
            </a>
          )}
        </p>
        <p className="text-sm text-text-tertiary mt-1 truncate">
          {forkedFrom.deleted
            ? "The original report is no longer available."
            : forkedFrom.creatorName
              ? `Original team by ${forkedFrom.creatorName}${forkedFrom.species.length > 0 ? ` — ${forkedFrom.species.slice(0, 6).join(", ")}` : ""}`
              : forkedFrom.species.length > 0
                ? forkedFrom.species.slice(0, 6).join(", ")
                : "View the original to compare changes."}
        </p>
      </div>
      {!forkedFrom.deleted && (
        <a
          href={`/s/${forkedFrom.id}`}
          className="inline-flex items-center justify-center min-h-11 flex-shrink-0 px-3 py-2 rounded-lg text-sm font-semibold bg-accent/15 text-accent hover:bg-accent/25 transition-colors border border-accent/20"
        >
          View original
        </a>
      )}
    </div>
  );
}

/** Hidden slide banner for the creator. */
export function HiddenSlideBanner({ title, description, showLabel, onShow }: { title: string; description: string; showLabel: string; onShow: () => void }) {
  return (
    <div className="flex items-center gap-3 px-4 py-3 mb-6 bg-amber-500/8 border border-amber-500/25 rounded-2xl animate-fade-in">
      <div className="flex-shrink-0 w-8 h-8 rounded-full bg-amber-500/15 flex items-center justify-center">
        <EyeOffIcon width="16" height="16" className="text-warning" />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold text-warning">{title}</p>
        <p className="text-sm text-warning mt-1">{description}</p>
      </div>
      <button
        type="button"
        onClick={onShow}
        className="min-h-11 sm:min-h-9 flex-shrink-0 px-3 py-2 rounded-lg text-sm font-semibold bg-amber-500/15 text-warning hover:bg-amber-500/25 transition-colors border border-amber-500/20"
      >
        {showLabel}
      </button>
    </div>
  );
}

/** An action failed, and the dialog that would show why is not open. */
export function ErrorToast({ message, onDismiss, aboveDuplicateBar }: { message: string; onDismiss: () => void; aboveDuplicateBar?: boolean }) {
  return (
    <div
      role="alert"
      className={`fixed ${aboveDuplicateBar ? "bottom-[calc(var(--slide-bar-height)+5.5rem)]" : "bottom-[calc(var(--slide-bar-height)+1rem)]"} left-1/2 -translate-x-1/2 z-[110] w-max max-w-[min(24rem,calc(100vw-2rem))] pl-4 pr-2 py-2 flex items-center gap-2 rounded-xl bg-danger text-white dark:text-background text-sm font-bold shadow-2xl animate-fade-in`}
    >
      <span className="min-w-0 break-words">{message}</span>
      <button
        type="button"
        onClick={onDismiss}
        className="flex-shrink-0 min-h-11 px-2 underline decoration-current decoration-2 underline-offset-2"
      >
        Dismiss
      </button>
    </div>
  );
}
