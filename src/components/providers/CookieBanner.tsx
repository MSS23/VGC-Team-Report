"use client";

import { useEffect } from "react";
import * as CookieConsent from "vanilla-cookieconsent";
import "vanilla-cookieconsent/dist/cookieconsent.css";
import { CONSENT_PENDING_ATTR, notifyConsentChange } from "@/lib/consent";

/**
 * Initialises vanilla-cookieconsent on mount.
 * Listens for the "open-cookie-settings" CustomEvent dispatched by PageFooter.
 * GDPR-compliant: Accept All and Reject All have equal visual weight.
 * No dark patterns: rejection is exactly one click from the initial banner.
 */
export function CookieBanner() {
  useEffect(() => {
    const setPending = (pending: boolean) => document.documentElement.toggleAttribute(CONSENT_PENDING_ATTR, pending);
    // The library skips bots, and content blockers hide the notice. Release the
    // reserved strip, and the prompts waiting on it, when nothing is showing.
    const releaseIfHidden = () => {
      if (!document.querySelector<HTMLElement>("#cookie-banner .cm")?.offsetHeight) setPending(false);
    };
    // Also catches a blocker that hides or removes the notice after it opened.
    const noticeSize = new ResizeObserver(releaseIfHidden);
    void CookieConsent.run({
      // In the page flow at the top (see globals.css), so it never covers content.
      root: "#cookie-banner",
      onModalShow: ({ modalName }) => {
        if (modalName !== "consentModal") return;
        setPending(true);
        releaseIfHidden();
        const notice = document.querySelector("#cookie-banner .cm");
        if (notice) noticeSize.observe(notice);
      },
      onModalHide: ({ modalName }) => { if (modalName === "consentModal") setPending(false); },
      cookie: {
        name: "cc_cookie",
        expiresAfterDays: 365,
      },
      guiOptions: {
        consentModal: {
          layout: "bar inline",
          position: "top",
          equalWeightButtons: true,
          flipButtons: false,
        },
        preferencesModal: {
          layout: "box",
          equalWeightButtons: true,
          flipButtons: false,
        },
      },
      onFirstConsent: ({ cookie }) => {
        const accepted = Array.isArray(cookie.categories) && cookie.categories.includes("analytics");
        notifyConsentChange(accepted);
      },
      onConsent: ({ cookie }) => {
        const accepted = Array.isArray(cookie.categories) && cookie.categories.includes("analytics");
        notifyConsentChange(accepted);
      },
      onChange: ({ cookie }) => {
        const accepted = Array.isArray(cookie.categories) && cookie.categories.includes("analytics");
        notifyConsentChange(accepted);
      },
      categories: {
        necessary: {
          enabled: true,
          readOnly: true,
        },
        analytics: {
          enabled: false,
          readOnly: false,
        },
      },
      language: {
        default: "en",
        translations: {
          en: {
            consentModal: {
              title: "Cookie preferences",
              description:
                'We use analytics cookies (PostHog, Microsoft Clarity) to understand how you use the app and fix bugs. This includes session recording — clicks, scrolling and page navigation are replayed to spot interface problems. <a href="/privacy" class="cc-link">Privacy Policy</a>',
              acceptAllBtn: "Accept all",
              acceptNecessaryBtn: "Reject all",
              showPreferencesBtn: "Preferences",
            },
            preferencesModal: {
              title: "Cookie preferences",
              acceptAllBtn: "Accept all",
              acceptNecessaryBtn: "Reject all",
              savePreferencesBtn: "Save preferences",
              closeIconLabel: "Close",
              serviceCounterLabel: "Service|Services",
              sections: [
                {
                  title: "Strictly necessary",
                  description:
                    "These cookies are required for the site to function. They store your session and cannot be disabled.",
                  linkedCategory: "necessary",
                },
                {
                  title: "Analytics",
                  description:
                    "Help us understand how you use the app. Used by PostHog and Microsoft Clarity, including session recording (clicks, scrolling, mouse movement and page navigation). No advertising.",
                  linkedCategory: "analytics",
                },
              ],
            },
          },
        },
      },
    }).finally(releaseIfHidden);

    // Wire the "Cookie Settings" footer button to reopen the preferences modal
    const handleOpenSettings = () => CookieConsent.showPreferences();
    window.addEventListener("open-cookie-settings", handleOpenSettings);

    return () => {
      noticeSize.disconnect();
      window.removeEventListener("open-cookie-settings", handleOpenSettings);
    };
  }, []);

  return null;
}
