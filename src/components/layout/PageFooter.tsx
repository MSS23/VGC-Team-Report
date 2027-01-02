"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

interface PageFooterProps {
  hideFeedback?: boolean;
}

// /champions is the root of the SEO-critical Mega landing-page cluster, and
// /blog, /explore/spreads and /tournaments have no other sitewide link (VGC-346):
// every page here must stay linked from the footer.
const LINKS = [
  { href: "/", label: "Create a report" },
  { href: "/explore", label: "Explore" },
  { href: "/champions", label: "Champions" },
  { href: "/compare", label: "Compare" },
  { href: "/tournaments", label: "Tournaments" },
  { href: "/explore/spreads", label: "EV Spreads" },
  { href: "/tools/ev-to-sp", label: "EV → SP" },
  { href: "/blog", label: "Blog" },
  { href: "/changelog", label: "Changelog" },
  { href: "/faq", label: "FAQ" },
  { href: "/support", label: "Support" },
  { href: "/feedback", label: "Send feedback" },
  { href: "/privacy", label: "Privacy" },
  { href: "/terms", label: "Terms" },
] as const;

// The padding makes the shortest link ("FAQ") 44 px wide.
const linkClass = "inline-flex min-h-11 items-center px-2 text-sm text-text-secondary hover:text-text-primary transition-colors";

export function PageFooter({ hideFeedback = false }: PageFooterProps) {
  // `aria-current="page"` exposes the current page to assistive tech. Exact
  // match only — /champions/charizard is not itself the /champions target.
  const pathname = usePathname();

  return (
    <footer className="page-container mt-8 border-t border-border/70 pt-2 pb-[calc(var(--bottom-nav-height)+1rem+env(safe-area-inset-bottom,0px))] lg:pb-4">
      <nav aria-label="Footer">
        <ul className="-mx-2 flex flex-wrap">
          {LINKS.filter((link) => !hideFeedback || link.href !== "/feedback").map((link) => (
            <li key={link.href}>
              <Link href={link.href} aria-current={pathname === link.href ? "page" : undefined} className={`${linkClass} aria-[current=page]:text-text-primary aria-[current=page]:font-semibold`}>
                {link.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <div className="flex flex-wrap items-center gap-x-2 text-sm text-text-tertiary">
        <p>
          Built by{" "}
          <a
            href="https://x.com/Manny64Official"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center font-semibold text-text-secondary hover:text-text-primary transition-colors whitespace-nowrap"
          >
            Manraj Sidhu
          </a>
          {" · "}Not affiliated with Nintendo or The Pokémon Company
        </p>
        <button
          type="button"
          onClick={() => window.dispatchEvent(new CustomEvent("open-cookie-settings"))}
          className={`${linkClass} -mx-2 cursor-pointer sm:mx-0`}
        >
          Cookie Settings
        </button>
      </div>
    </footer>
  );
}
