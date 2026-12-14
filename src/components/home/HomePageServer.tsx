import { Suspense } from "react";
import { I18nProvider } from "@/lib/i18n";
import HomePageClient from "./HomePageClient";
import { LandingAbout, LandingFeedback, LandingShell, LandingSprites, LandingSteps } from "./LandingShell";

// These static sections travel as server-rendered slots. Locale-dependent copy,
// form controls, draft recovery and the report editor remain interactive.
export function HomePageServer() {
  // No FAQPage / HowTo JSON-LD here (VGC-317): neither the Q&A nor the
  // how-to steps are rendered on this page, and Google's structured-data
  // policy requires the described content to be visible. /faq owns the
  // visible Q&A and the HowTo steps, and carries the matching schema.
  //
  // The fallback is the real landing content, not a spinner: `HomePageClient`
  // calls `useSearchParams()`, which bails this boundary out during static
  // prerender, so the fallback *is* the HTML a crawler receives for `/`. See
  // `LandingShell` for the full reasoning.
  return <I18nProvider>
    <Suspense fallback={<LandingShell />}>
      <HomePageClient
        sprites={<LandingSprites />}
        steps={<LandingSteps />}
        // `LandingAbout` rides the feedback slot so it renders after hydration
        // on the landing screen only — `/?s=…` renders a shared report and must
        // not grow an explainer underneath it.
        feedback={<><LandingFeedback /><LandingAbout /></>}
      />
    </Suspense>
  </I18nProvider>;
}
