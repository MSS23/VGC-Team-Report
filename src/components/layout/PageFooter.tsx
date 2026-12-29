"use client";

import Link from "next/link";
import { buttonClass } from "@/components/ui/Button";
import { usePathname } from "next/navigation";

interface PageFooterProps {
  hideFeedback?: boolean;
}

// /champions is the root of the SEO-critical Mega landing-page cluster, and
// /blog and /explore/spreads have no other sitewide link (VGC-346): every page
// here must stay linked from the footer.
const LINK_GROUPS = [
  {
    title: "Product",
    links: [
      { href: "/", label: "Create a report" },
      { href: "/explore", label: "Explore teams" },
      { href: "/compare", label: "Compare" },
      { href: "/changelog", label: "Changelog" },
    ],
  },
  {
    title: "Champions",
    links: [
      { href: "/champions", label: "Champions hub" },
      { href: "/tools/ev-to-sp", label: "EV → SP" },
      { href: "/explore/spreads", label: "EV Spreads" },
      { href: "/blog", label: "Blog" },
    ],
  },
  {
    title: "Help",
    links: [
      { href: "/faq", label: "FAQ" },
      { href: "/support", label: "Support" },
      { href: "/privacy", label: "Privacy" },
      { href: "/terms", label: "Terms" },
    ],
  },
] as const;

const linkClass = "inline-flex min-h-11 min-w-11 items-center text-sm text-text-secondary hover:text-text-primary transition-colors";

export function PageFooter({ hideFeedback = false }: PageFooterProps) {
  // `aria-current="page"` exposes the current page to assistive tech. Exact
  // match only — /champions/charizard is not itself the /champions target.
  const pathname = usePathname();

  return (
    <footer className="page-container pt-8 pb-[calc(var(--bottom-nav-height)+1rem+env(safe-area-inset-bottom,0px))] sm:pb-12 border-t border-border/70 mt-12 sm:mt-16">
      <div className="grid gap-8 sm:grid-cols-[1.4fr_repeat(3,1fr)]">
        <div className="min-w-0">
          <Link href="/" className="inline-flex min-h-11 items-center text-base font-extrabold tracking-tight">
            <span className="text-text-primary">VGC Team</span>
            <span className="text-accent">&nbsp;Report</span>
          </Link>
          <p className="mt-1 max-w-xs text-base leading-relaxed text-text-secondary">
            Paste a Showdown team, get a report you can share. Free, and reading needs no account.
          </p>
          {!hideFeedback && (
            <Link
              href="/feedback"
              className={buttonClass({ variant: "secondary", className: "mt-4" })}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="text-accent">
                <path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z" />
              </svg>
              Send feedback
            </Link>
          )}
        </div>
        {LINK_GROUPS.map((group) => (
          <nav key={group.title} aria-label={group.title} className="min-w-0">
            <p className="text-sm font-semibold text-text-tertiary">{group.title}</p>
            <ul className="mt-2 grid grid-cols-2 gap-x-4 sm:grid-cols-1">
              {group.links.map((link) => (
                <li key={link.href}>
                  <Link href={link.href} aria-current={pathname === link.href ? "page" : undefined} className={`${linkClass} aria-[current=page]:text-text-primary aria-[current=page]:font-semibold`}>
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      <div className="mt-8 flex flex-col-reverse items-start gap-2 border-t border-border/70 pt-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-base text-text-secondary">
          Built by{" "}
          <a
            href="https://x.com/Manny64Official"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center font-semibold text-text-primary hover:text-accent transition-colors whitespace-nowrap"
          >
            Manraj Sidhu
          </a>
          <span className="text-text-tertiary"> · Not affiliated with Nintendo or The Pokémon Company</span>
        </p>
        <button
          type="button"
          onClick={() => window.dispatchEvent(new CustomEvent("open-cookie-settings"))}
          className={`${linkClass} cursor-pointer`}
        >
          Cookie Settings
        </button>
      </div>
    </footer>
  );
}
