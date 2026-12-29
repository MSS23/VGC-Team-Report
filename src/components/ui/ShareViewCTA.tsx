"use client";

import { SignInButton } from "@clerk/nextjs";
import { buttonClass } from "@/components/ui/Button";

interface ShareViewCTAProps {
  /** Signed-in viewers fork directly. Signed-out viewers see a SignIn modal first. */
  isSignedIn: boolean;
  /** Fork this team into the viewer's account. Only invoked for signed-in users. */
  onDuplicate: () => void;
  /** Fired when a signed-out viewer clicks Duplicate, before the sign-in modal opens.
   *  Used to track the anonymous-view → signup funnel (VGC-140). */
  onAnonymousIntent?: () => void;
  /** Dismiss callback — parent owns the dismissed state so sibling
   *  components (e.g. the floating Display pill) can react to it and
   *  drop their collision-avoidance offset when the CTA goes away. */
  onDismiss: () => void;
  /** Disable while a fork is in flight. */
  busy?: boolean;
}

export function ShareViewCTA({
  isSignedIn,
  onDuplicate,
  onAnonymousIntent,
  onDismiss,
  busy,
}: ShareViewCTAProps) {
  const buttonClasses = buttonClass({ className: "disabled:cursor-wait" });

  return (
    <div className="fixed bottom-[var(--slide-bar-height)] inset-x-0 z-30 pointer-events-none">
      <div className="page-container pb-2">
        <div className="pointer-events-auto bg-surface/95 backdrop-blur-xl border border-border rounded-xl shadow-lg px-3 py-3 sm:px-6 sm:py-4 flex items-center justify-between gap-2 sm:gap-3 animate-fade-in">
          <div className="min-w-0">
            <p className="text-sm font-bold text-text-primary tracking-tight">
              Like this team? Duplicate it to your account
            </p>
            <p className="text-sm text-text-tertiary mt-1 hidden sm:block">
              You&apos;ll get an editable copy — change spreads, add notes, share your version with the community.
            </p>
            {/* Secondary, no-auth escape hatch for signed-out mobile viewers.
                Duplicate stays the single primary CTA; this is a plain text
                link. Desktop already surfaces "Build Your Own" in the navbar
                (hidden sm:inline-flex there), so this is mobile-only to avoid
                duplicating it. */}
            {!isSignedIn && (
              // eslint-disable-next-line @next/next/no-html-link-for-pages -- shared reports render on "/?s=…", so going home needs a full load to reset the report state
              <a
                href="/"
                aria-label="Build your own team report"
                className="sm:hidden inline-flex items-center gap-1 min-h-[44px] -mt-1 -mb-2 text-sm font-semibold text-text-secondary underline underline-offset-2 hover:text-text-primary transition-colors"
              >
                Build your own
                <svg
                  aria-hidden="true"
                  width="12"
                  height="12"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="flex-shrink-0"
                >
                  <line x1="5" y1="12" x2="19" y2="12" />
                  <polyline points="12 5 19 12 12 19" />
                </svg>
              </a>
            )}
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            {isSignedIn ? (
              <button
                type="button"
                onClick={onDuplicate}
                disabled={busy}
                className={buttonClasses}
              >
                {busy ? "Duplicating…" : "Duplicate"}
              </button>
            ) : (
              <SignInButton mode="modal">
                <button
                  type="button"
                  onClick={onAnonymousIntent}
                  className={buttonClasses}
                >
                  Duplicate
                </button>
              </SignInButton>
            )}
            <button
              type="button"
              onClick={onDismiss}
              className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-text-tertiary hover:text-text-primary hover:bg-surface-alt transition-colors cursor-pointer"
              aria-label="Dismiss"
            >
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
