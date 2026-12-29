"use client";

import Link from "next/link";
import { buttonClass } from "@/components/ui/Button";
import { usePostHog } from "@/components/providers/PostHogProvider";

/** The usage hub's one primary CTA: send browsers into making their own report. */
export function UsageHubCTA() {
  const posthog = usePostHog();
  return (
    <Link
      href="/"
      onClick={() => posthog?.capture("usage_hub_cta_clicked")}
      className={buttonClass()}
    >
      Make your own team report
    </Link>
  );
}
