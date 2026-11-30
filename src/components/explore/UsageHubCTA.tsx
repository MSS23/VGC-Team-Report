"use client";

import Link from "next/link";
import { usePostHog } from "@/components/providers/PostHogProvider";

/** The usage hub's one primary CTA: send browsers into making their own report. */
export function UsageHubCTA() {
  const posthog = usePostHog();
  return (
    <Link
      href="/"
      onClick={() => posthog?.capture("usage_hub_cta_clicked")}
      className="inline-flex min-h-11 items-center rounded-lg bg-accent px-5 py-2.5 text-sm font-bold text-accent-foreground transition-opacity duration-200 hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent motion-reduce:transition-none"
    >
      Make your own team report
    </Link>
  );
}
