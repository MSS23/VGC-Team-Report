"use client";

import { useEffect, useRef } from "react";
import { SignInButton } from "@clerk/nextjs";
import { QuickShare } from "@/components/input/QuickShare";
import { CloseIcon } from "@/components/ui/icons";
import { applyPrivateFieldRedaction } from "@/lib/sharing/redact-paste";

/** The editor's Share button for signed-out users: a 30-day guest link, or sign in to keep the report. */
export function GuestShareDialog({ paste, privateFields, onClose }: { paste: string; privateFields: string[]; onClose: () => void }) {
  // Redact before sending: a guest link stores one paste that anyone can read.
  const { data, redactedFields } = applyPrivateFieldRedaction({ paste, privateFields });
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  // close() returns focus to the Share button; its close event then unmounts this.
  const close = () => ref.current?.close();

  return (
    <dialog
      ref={ref}
      aria-labelledby="guest-share-title"
      onClose={onClose}
      onClick={(e) => { if (e.target === e.currentTarget) close(); }}
      // The report listens for arrow keys and Escape on window.
      onKeyDown={(e) => e.stopPropagation()}
      className="m-auto w-[calc(100vw-2rem)] max-w-md rounded-2xl border border-border bg-surface p-0 text-text-primary shadow-2xl backdrop:bg-black/50"
    >
      <div className="space-y-4 p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="guest-share-title" className="text-lg font-extrabold tracking-tight">Share without an account</h2>
            <p className="mt-1 text-sm leading-relaxed text-text-secondary">
              Anyone with the link can view your team. <strong className="text-text-primary">It expires after 30 days.</strong> It shows the team paste only, not your notes, calcs or matchup plans.{redactedFields.length > 0 && " The fields you hid are left out."}
            </p>
          </div>
          <button type="button" onClick={close} aria-label="Close" className="-mr-2 -mt-2 flex size-11 flex-none cursor-pointer items-center justify-center rounded-lg text-text-tertiary hover:bg-surface-alt hover:text-text-primary focus-visible:outline-2 focus-visible:outline-accent">
            <CloseIcon width="14" height="14" aria-hidden="true" />
          </button>
        </div>
        <QuickShare paste={data.paste as string} source="editor" />
        <div className="border-t border-border pt-4">
          <p className="text-sm text-text-secondary">Want to keep the full report with its notes?</p>
          <SignInButton mode="modal">
            {/* A modal <dialog> sits above everything, so close it before Clerk opens. */}
            <button type="button" onClick={close} className="mt-2 inline-flex min-h-11 w-full cursor-pointer items-center justify-center rounded-lg border border-border px-4 text-sm font-semibold hover:bg-surface-alt transition-colors focus-visible:outline-2 focus-visible:outline-accent">
              Sign in to save permanently
            </button>
          </SignInButton>
        </div>
      </div>
    </dialog>
  );
}
