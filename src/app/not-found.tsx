"use client";

import Link from "next/link";
import { I18nProvider, useTranslation } from "@/lib/i18n";

export default function NotFound() {
  return (
    <I18nProvider>
      <NotFoundContent />
    </I18nProvider>
  );
}

function NotFoundContent() {
  const { t } = useTranslation();

  return (
    <main className="min-h-[70dvh] flex items-center justify-center px-6 py-16 safe-bottom">
      {/* React 19 hoists this into <head>; a client not-found cannot export metadata. */}
      <title>Page not found | VGC Team Report</title>
      <div className="flex w-full max-w-md flex-col items-center text-center animate-fade-in">
        <p className="font-[family-name:var(--font-mono)] text-sm font-bold text-accent">404</p>
        <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-text-primary">{t.pageNotFound}</h1>
        <p className="mt-3 text-sm leading-relaxed text-text-secondary">
          {t.pageNotFoundDesc}
        </p>
        <div className="mt-6 flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
          <Link
            href="/"
            className="inline-flex min-h-11 items-center justify-center rounded-xl bg-accent px-5 text-sm font-bold text-accent-foreground shadow-sm shadow-accent/25 hover:brightness-110 active:scale-[0.98] transition-[filter,transform]"
          >
            {t.goHome}
          </Link>
          <Link
            href="/explore"
            className="inline-flex min-h-11 items-center justify-center rounded-xl border border-border bg-surface px-5 text-sm font-semibold text-text-primary hover:bg-surface-alt transition-colors"
          >
            Explore teams
          </Link>
          <Link
            href="/champions"
            className="inline-flex min-h-11 items-center justify-center rounded-xl px-5 text-sm font-semibold text-text-secondary hover:text-text-primary hover:bg-surface-alt transition-colors"
          >
            Champions hub
          </Link>
        </div>
      </div>
    </main>
  );
}
