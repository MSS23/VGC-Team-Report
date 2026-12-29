"use client";

import { useState, useEffect } from "react";
import { buttonClass } from "@/components/ui/Button";
import Link from "next/link";
import { I18nProvider } from "@/lib/i18n";

import { Show, SignInButton, useUser } from "@clerk/nextjs";

import { PageFooter } from "@/components/layout/PageFooter";
import { MatchTracker } from "@/components/match-tracker/MatchTracker";
import { ReportCard, type ExploreReport } from "@/components/explore/ReportCard";
import { SpinnerIcon, UserIcon, ShieldIcon, BellIcon, PencilIcon } from "@/components/ui/icons";
import type { AnalyticsData, CollabReport, CollectionData, DashboardReport } from "./dashboard-types";
import { DraftReportCard } from "./DraftReportCard";
import { ManagedReportCard } from "./ManagedReportCard";
import { TrashReportCard } from "./TrashReportCard";
import { CollabReportCard } from "./CollabReportCard";
import { AnalyticsPanel } from "./AnalyticsPanel";
import { CollectionsPanel } from "./CollectionsPanel";

export function DashboardContent() {
  return (
    <I18nProvider>
      <DashboardInner />
    </I18nProvider>
  );
}

function DashboardInner() {
  const { user, isLoaded } = useUser();

  const [tab, setTab] = useState<"drafts" | "my" | "saved" | "feed" | "collab" | "collections" | "analytics" | "trash">("drafts");
  const [draftReports, setDraftReports] = useState<DashboardReport[]>([]);
  const [myReports, setMyReports] = useState<DashboardReport[]>([]);
  const [savedReports, setSavedReports] = useState<ExploreReport[]>([]);
  const [feedReports, setFeedReports] = useState<ExploreReport[]>([]);
  const [collabReports, setCollabReports] = useState<CollabReport[]>([]);
  const [trashReports, setTrashReports] = useState<DashboardReport[]>([]);
  const [analytics, setAnalytics] = useState<AnalyticsData | null>(null);
  const [collections, setCollections] = useState<CollectionData[]>([]);
  const [loading, setLoading] = useState(true);

  // Loading starts with the click: an effect would first paint the new tab with its old or empty list.
  const openTab = (next: typeof tab) => {
    if (next === tab) return;
    setTab(next);
    setLoading(true);
  };

  const [sortBy, setSortBy] = useState<"newest" | "oldest" | "views" | "name">("newest");


  // Eagerly load draft count on mount so the badge shows on all tabs
  useEffect(() => {
    if (!user) return;
    fetch("/api/user/drafts")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => { if (data?.drafts) setDraftReports(data.drafts); })
      .catch(() => {});
  }, [user]);

  useEffect(() => {
    if (!user) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loading flag for the fetch this effect starts
    setLoading(true);

    // Guard against a tab-switch race: a slow response from a previously
    // selected tab could otherwise resolve after the user moved on and both
    // populate the wrong tab AND clear the new tab's loading spinner
    // (Finding 4.5). `cancelled` blocks stale state writes; the AbortController
    // cancels the in-flight request on cleanup.
    let cancelled = false;
    const ac = new AbortController();
    const json = (r: Response) => (r.ok ? r.json() : null);
    const stopLoading = () => { if (!cancelled) setLoading(false); };

    if (tab === "analytics") {
      fetch("/api/user/analytics", { signal: ac.signal })
        .then(json)
        .then((data) => { if (cancelled) return; if (data) setAnalytics(data); setLoading(false); })
        .catch(stopLoading);
    } else if (tab === "collections") {
      fetch("/api/user/collections", { signal: ac.signal })
        .then(json)
        .then((data) => { if (cancelled) return; if (data?.collections) setCollections(data.collections); setLoading(false); })
        .catch(stopLoading);
    } else if (tab === "drafts") {
      fetch("/api/user/drafts", { signal: ac.signal })
        .then(json)
        .then((data) => { if (cancelled) return; if (data?.drafts) setDraftReports(data.drafts); setLoading(false); })
        .catch(stopLoading);
    } else {
      // Load collections in background for the "add to collection" dropdown
      if (tab === "my") {
        fetch("/api/user/collections", { signal: ac.signal }).then(json).then((data) => { if (!cancelled && data?.collections) setCollections(data.collections); }).catch(() => {});
      }

      const endpoint = tab === "my" ? "/api/user/reports" : tab === "trash" ? "/api/user/reports?trash=1" : tab === "feed" ? "/api/user/feed" : tab === "collab" ? "/api/user/collaborations" : "/api/user/saved";
      fetch(endpoint, { signal: ac.signal })
        .then(json)
        .then((data) => {
          if (cancelled) return;
          if (data?.reports) {
            if (tab === "my") setMyReports(data.reports);
            else if (tab === "trash") setTrashReports(data.reports);
            else if (tab === "feed") setFeedReports(data.reports);
            else if (tab === "collab") setCollabReports(data.reports);
            else setSavedReports(data.reports);
          }
          setLoading(false);
        })
        .catch(stopLoading);
    }

    return () => { cancelled = true; ac.abort(); };
  }, [user, tab]);

  return (
    <div className="min-h-screen bg-background text-text-primary">
      {/* A full screen high, so the footer does not move when the session and the tab load. */}
      <main className="page-container min-h-dvh py-8 sm:py-12 pb-8 sm:pb-12">
        <Show when="signed-out">
          <div className="text-center py-16">
            <h1 className="text-2xl font-extrabold mb-3">Sign in to access your dashboard</h1>
            <p className="text-base text-text-secondary mb-6">Manage your team reports, save favorites, and track your analytics.</p>
            <SignInButton mode="modal">
              <button className={buttonClass()}>
                Sign In
              </button>
            </SignInButton>
          </div>
        </Show>

        <Show when="signed-in">
          <div className="animate-fade-in">
            {/* Header */}
            <div className="mb-4 sm:mb-8 flex flex-wrap items-center gap-2 sm:gap-3">
              <div className="w-full sm:mr-auto sm:w-auto">
                <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
                  {isLoaded && user ? `${user.firstName || user.username || "Trainer"}'s Dashboard` : "Dashboard"}
                </h1>
                <p className="text-sm text-text-secondary mt-1">
                  Manage your reports and favorites.
                </p>
              </div>
              <a href="/dashboard/profile" aria-label="Edit Profile" className="flex-shrink-0 inline-flex items-center gap-2 min-h-11 sm:min-h-9 px-3 py-2 text-sm font-bold text-accent bg-accent-surface/50 rounded-lg hover:bg-accent-surface transition-all">
                <UserIcon width="12" height="12" />
                <span className="hidden sm:inline">Edit Profile</span>
                <span className="sm:hidden">Profile</span>
              </a>
              <a href="/dashboard/privacy" aria-label="Privacy" className="flex-shrink-0 inline-flex items-center gap-2 min-h-11 sm:min-h-9 px-3 py-2 text-sm font-bold text-text-tertiary bg-surface-alt/50 rounded-lg hover:bg-surface-alt transition-all">
                <ShieldIcon width="12" height="12" />
                <span className="hidden sm:inline">Privacy</span>
                <span className="sm:hidden">Data</span>
              </a>
              <a href="/dashboard/notifications" aria-label="Notifications" className="flex-shrink-0 inline-flex items-center gap-2 min-h-11 sm:min-h-9 px-3 py-2 text-sm font-bold text-text-tertiary bg-surface-alt/50 rounded-lg hover:bg-surface-alt transition-all">
                <BellIcon width="12" height="12" />
                <span className="hidden sm:inline">Notifications</span>
                <span className="sm:hidden">Alerts</span>
              </a>
            </div>

            {/* Tabs */}
            <div className="mb-3 sm:mb-6">
              <div className="flex flex-wrap items-center gap-1 p-1 bg-surface-alt/50 rounded-xl">
                {(["drafts", "my", "saved", "feed", "collab", "collections", "analytics", "trash"] as const).map((t) => {
                  const label = t === "drafts" ? "Drafts" : t === "my" ? "Reports" : t === "feed" ? "Feed" : t === "collab" ? "Shared" : t === "collections" ? "Collections" : t === "analytics" ? "Analytics" : t === "trash" ? "Trash" : "Saved";
                  return (
                    <button
                      key={t}
                      type="button"
                      onClick={() => openTab(t)}
                      className={`relative min-h-11 sm:min-h-9 px-2 sm:px-4 py-2 text-sm font-bold rounded-lg transition-all cursor-pointer whitespace-nowrap ${
                        tab === t
                          ? "bg-surface text-text-primary shadow-sm"
                          : "text-text-tertiary hover:text-text-primary active:scale-[0.97]"
                      }`}
                    >
                      {label}
                      {t === "drafts" && draftReports.length > 0 && (
                        <span className="ml-1 inline-flex items-center justify-center min-w-[16px] h-4 px-1 text-xs font-bold bg-accent text-accent-foreground rounded-full">
                          {draftReports.length}
                        </span>
                      )}
                      {t === "collab" && (() => {
                        const pendingCount = collabReports.filter(r => r.collabStatus === "pending").length;
                        return pendingCount > 0 ? (
                          <span className="absolute -top-1 -right-1 inline-flex items-center justify-center w-4 h-4 text-xs font-bold bg-accent text-accent-foreground rounded-full">
                            {pendingCount}
                          </span>
                        ) : null;
                      })()}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* At least one screen high, so nothing below it is on screen when a
                tab is opened: a longer or shorter tab then moves nothing. The
                sort and bulk rows load inside it for the same reason. */}
            <div className="min-h-dvh">
            {/* The keys stop React from turning the spinner into the first row, which moves what is on screen. */}
            {loading ? (
              <div key="loading" className="flex justify-center items-start pt-16">
                <div className="flex items-center gap-3 text-text-secondary">
                  <SpinnerIcon className="animate-spin h-5 w-5" />
                  <span className="text-sm font-medium">Loading...</span>
                </div>
              </div>
            ) : (
              <>
                {/* Sort (separate row on mobile) */}
                {tab === "my" && myReports.length > 1 && (
                  <div key="sort" className="flex items-center justify-between gap-2 mb-3 sm:mb-4">
                    <span className="text-xs font-semibold text-text-tertiary">{myReports.length} reports</span>
                    <select
                      value={sortBy}
                      onChange={(e) => setSortBy(e.target.value as "newest" | "oldest" | "views" | "name")}
                      className="px-3 py-2 bg-surface border border-border rounded-lg text-sm font-semibold text-text-primary focus:outline-none focus:ring-2 focus:ring-accent/40 cursor-pointer"
                    >
                      <option value="newest">Newest</option>
                      <option value="oldest">Oldest</option>
                      <option value="views">Most Views</option>
                      <option value="name">Name</option>
                    </select>
                  </div>
                )}

                {/* Bulk actions */}
                {tab === "my" && myReports.length > 1 && (
                  <div className="flex items-center gap-2 mb-3">
                    <span className="text-xs font-semibold text-text-tertiary">Bulk:</span>
                    <button
                      type="button"
                      onClick={async () => {
                        for (const r of myReports.filter((r) => !r.isPublic && !r.isCollab)) {
                          await fetch(`/api/user/reports/${r.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ isPublic: true, isUnlisted: false }) });
                        }
                        setMyReports((prev) => prev.map((r) => r.isCollab ? r : { ...r, isPublic: true, isUnlisted: false }));
                      }}
                      className="px-2 py-1 text-sm font-bold rounded-lg bg-emerald-500/10 text-success border border-emerald-500/20 cursor-pointer hover:bg-emerald-500/20 transition-all"
                    >
                      All Public
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        // Include Unlisted reports (isPublic === false) — they were
                        // previously skipped, so "All Private" left them Unlisted.
                        for (const r of myReports.filter((r) => (r.isPublic || r.isUnlisted) && !r.isCollab)) {
                          await fetch(`/api/user/reports/${r.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ isPublic: false, isUnlisted: false }) });
                        }
                        setMyReports((prev) => prev.map((r) => r.isCollab ? r : { ...r, isPublic: false, isUnlisted: false }));
                      }}
                      className="px-2 py-1 text-sm font-bold rounded-lg bg-surface-alt text-text-tertiary border border-border cursor-pointer hover:bg-surface transition-all"
                    >
                      All Private
                    </button>
                  </div>
                )}
                {tab === "drafts" && draftReports.length === 0 && (
                  <div className="text-center py-8 sm:py-16">
                    <div className="w-12 h-12 mx-auto mb-3 rounded-2xl bg-amber-500/10 flex items-center justify-center">
                      <PencilIcon width="24" height="24" className="text-warning" />
                    </div>
                    <p className="text-sm text-text-secondary mb-1">No drafts yet.</p>
                    <p className="text-base text-text-tertiary mb-4">Start building a team report and it will auto-save here.</p>
                    <Link href="/" className={buttonClass()}>
                      Create Report
                    </Link>
                  </div>
                )}
                {tab === "drafts" && draftReports.length > 0 && (
                  <div className="bg-amber-500/5 border border-amber-500/20 rounded-xl px-4 py-3 mb-4">
                    <p className="text-base text-warning font-semibold">
                      Drafts are auto-saved while you build. Resume editing or share when ready.
                    </p>
                  </div>
                )}
                {tab === "my" && myReports.length === 0 && (
                  <div className="text-center py-8 sm:py-16">
                    <p className="text-base text-text-secondary mb-4">No reports yet. Create a team report to get started.</p>
                    <Link href="/" className={buttonClass()}>
                      Create Report
                    </Link>
                  </div>
                )}
                {tab === "saved" && savedReports.length === 0 && (
                  <div className="text-center py-8 sm:py-16">
                    <p className="text-base text-text-secondary mb-4">No saved reports yet. Browse the Explore page and save teams you like.</p>
                    <a href="/explore" className={buttonClass()}>
                      Explore Teams
                    </a>
                  </div>
                )}
                {tab === "feed" && feedReports.length === 0 && (
                  <div className="text-center py-8 sm:py-16">
                    <p className="text-sm text-text-secondary mb-2">Your feed is empty.</p>
                    <p className="text-base text-text-tertiary mb-4 max-w-sm mx-auto">Follow creators from the Explore page to see their new reports here.</p>
                    <a href="/explore" className={buttonClass()}>
                      Find Creators
                    </a>
                  </div>
                )}
                {tab === "collab" && collabReports.length === 0 && (
                  <div className="text-center py-8 sm:py-16">
                    <p className="text-sm text-text-secondary mb-2">No collaboration invites yet.</p>
                    <p className="text-base text-text-tertiary max-w-sm mx-auto">When someone invites you to collaborate on a team report, it will appear here for you to accept or decline.</p>
                  </div>
                )}
                {tab === "collab" && collabReports.some((r) => r.collabStatus === "pending") && (
                  <div className="bg-accent-surface/60 rounded-xl px-3 sm:px-4 py-3 mb-4">
                    <p className="text-base font-bold text-text-primary">
                      You have pending collaboration invites. Accept to get co-creator credit and edit access.
                    </p>
                  </div>
                )}
                {tab === "trash" && trashReports.length === 0 && (
                  <div className="text-center py-8 sm:py-16">
                    <p className="text-sm text-text-secondary mb-2">Trash is empty.</p>
                    <p className="text-base text-text-tertiary">Deleted reports appear here for 30 days before being permanently removed.</p>
                  </div>
                )}
                {tab === "collections" && (
                  <CollectionsPanel
                    collections={collections}
                    onUpdate={() => {
                      fetch("/api/user/collections").then((r) => r.ok ? r.json() : null).then((data) => { if (data?.collections) setCollections(data.collections); });
                    }}
                  />
                )}
                {tab === "analytics" && analytics && (
                  <AnalyticsPanel data={analytics} />
                )}
                {tab === "analytics" && !analytics && !loading && (
                  <div className="text-center py-8 sm:py-16">
                    <p className="text-base text-text-secondary">No analytics data available yet. Create some reports first!</p>
                  </div>
                )}
                {tab === "trash" && trashReports.length > 0 && (
                  <div className="bg-red-500/5 border border-red-500/20 rounded-xl px-4 py-3 mb-4">
                    <p className="text-base text-danger font-semibold">
                      Deleted reports are automatically permanently removed after 30 days.
                    </p>
                  </div>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
                  {tab === "drafts"
                    ? draftReports.map((draft) => (
                        <DraftReportCard
                          key={draft.id}
                          draft={draft}
                          onDelete={(id) => {
                            setDraftReports((prev) => prev.filter((d) => d.id !== id));
                          }}
                        />
                      ))
                    : tab === "my"
                    ? [...myReports].sort((a, b) => {
                        if (sortBy === "oldest") return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
                        if (sortBy === "views") return (b.viewCount ?? 0) - (a.viewCount ?? 0);
                        if (sortBy === "name") return (a.tournamentName ?? "").localeCompare(b.tournamentName ?? "");
                        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
                      }).map((report) => (
                        <ManagedReportCard
                          key={report.id}
                          report={report}
                          collections={collections}
                          onUpdate={(id, updates) => {
                            setMyReports((prev) => prev.map((r) => r.id === id ? { ...r, ...updates } : r));
                          }}
                          onDelete={(id) => {
                            setMyReports((prev) => prev.filter((r) => r.id !== id));
                          }}
                        />
                      ))
                    : tab === "trash"
                    ? trashReports.map((report) => (
                        <TrashReportCard
                          key={report.id}
                          report={report}
                          onRestore={(id) => {
                            setTrashReports((prev) => prev.filter((r) => r.id !== id));
                          }}
                        />
                      ))
                    : tab === "saved"
                    ? savedReports.map((report) => (
                        <ReportCard key={report.id} report={report} />
                      ))
                    : tab === "feed"
                    ? feedReports.map((report) => (
                        <ReportCard key={report.id} report={report} />
                      ))
                    : tab === "collab"
                    ? collabReports.map((report) => (
                        <CollabReportCard
                          key={report.id}
                          report={report}
                          onAccept={(id) => {
                            setCollabReports((prev) => prev.map((r) => r.id === id ? { ...r, collabStatus: "accepted" } : r));
                          }}
                          onDecline={(id) => {
                            setCollabReports((prev) => prev.filter((r) => r.id !== id));
                          }}
                        />
                      ))
                    : null
                  }
                </div>
              </>
            )}
            </div>
          </div>

          {/* Match Tracker section */}
          <div className="mt-6 sm:mt-8">
            <MatchTracker />
          </div>
        </Show>
      </main>
      <PageFooter />
    </div>
  );
}
