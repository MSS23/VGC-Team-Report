// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act } from "react";
import { renderHook } from "./render-hook";

// A single mutable object backs the useShareUrl mock so individual tests can
// flip flags (e.g. isEditingUnlocked) before rendering.
const shareUrl = {
  isSharedView: false,
  isSharePending: false,
  sharedState: null,
  shareId: null,
  editKeyFromUrl: null,
  copyShareUrl: vi.fn(async () => ({ ok: true })),
  autoSave: vi.fn(async () => ({ ok: true })),
  shareStatus: "idle",
  urlWarning: null,
  decodeFailed: false,
  isEditingUnlocked: false,
  isOwner: false,
  sessionShareId: null,
  lastShareResult: null,
  openShareSheetForUrl: vi.fn(),
  hasExistingShare: false,
  clearStoredShare: vi.fn(),
  fetchedIsPublic: null,
  fetchedIsUnlisted: null,
  fetchedCollaborators: [],
  autoSaveStatus: "idle",
  forkedFrom: null,
  forkReport: vi.fn(),
  redactedFields: [],
};

vi.mock("@/hooks/useShareUrl", () => ({ useShareUrl: () => shareUrl }));
vi.mock("@clerk/nextjs", () => ({ useAuth: () => ({ isSignedIn: true }) }));
vi.mock("@/components/providers/PostHogProvider", () => ({
  usePostHog: () => ({ capture: vi.fn() }),
}));

import { useShareFlow } from "@/hooks/useShareFlow";
import { PASTE_TOO_LONG, pasteLengthError } from "@/lib/sharing/paste-limit";

const t = { copying: "…", copied: "Copied", updated: "Updated", failed: "Failed", share: "Share" };
const analysis = { pokemon: [{ parsed: { species: "Garchomp" } }] };

function mount(opts: Record<string, unknown> = {}) {
  return renderHook(() =>
    useShareFlow({
      analysis: analysis as never,
      isSampleTeam: false,
      buildShareState: (opts.buildShareState as never) ?? (() => ({ creatorName: "Trainer", tags: {} }) as never),
      getActiveDraftId: opts.getActiveDraftId as never,
      t: t as never,
      onSaveStart: opts.onSaveStart as never,
      onSaveEnd: opts.onSaveEnd as never,
    }),
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  shareUrl.isEditingUnlocked = false;
});

afterEach(() => {
  vi.useRealTimers();
});

describe("useShareFlow", () => {
  it("wraps a reshare in the save-suppression bracket (§1-B)", async () => {
    const onSaveStart = vi.fn();
    const onSaveEnd = vi.fn();
    const hook = mount({ onSaveStart, onSaveEnd });

    await act(async () => {
      hook.current.handleReshare();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(shareUrl.copyShareUrl).toHaveBeenCalledTimes(1);
    expect(onSaveStart).toHaveBeenCalledTimes(1);
    expect(onSaveEnd).toHaveBeenCalledTimes(1);
  });

  it("blocks share when creatorName is missing and never fires a save", async () => {
    const hook = mount({ buildShareState: () => ({ creatorName: "", tags: {} }) });

    await act(async () => {
      await hook.current.handleShareClick();
    });

    expect(hook.current.creatorRequired).toBe(true);
    expect(shareUrl.copyShareUrl).not.toHaveBeenCalled();
  });

  it("shares when a creatorName is present", async () => {
    const hook = mount({ buildShareState: () => ({ creatorName: "Trainer", tags: {} }) });

    await act(async () => {
      await hook.current.handleShareClick();
    });

    expect(hook.current.creatorRequired).toBe(false);
    expect(shareUrl.copyShareUrl).toHaveBeenCalledTimes(1);
    expect(shareUrl.copyShareUrl).toHaveBeenCalledWith(expect.anything(), false, true, undefined);
  });

  it("publishes only the active draft", async () => {
    const hook = mount({ getActiveDraftId: () => "draft-current" });

    await act(async () => {
      await hook.current.handleShareClick();
    });

    expect(shareUrl.copyShareUrl).toHaveBeenCalledWith(expect.anything(), false, true, "draft-current");
  });

  it("autosaves after the 3s debounce once editing is unlocked", () => {
    vi.useFakeTimers();
    shareUrl.isEditingUnlocked = true;
    mount();

    expect(shareUrl.autoSave).not.toHaveBeenCalled();
    act(() => {
      vi.advanceTimersByTime(3000);
    });
    expect(shareUrl.autoSave).toHaveBeenCalledTimes(1);
  });

  it("saves the tag of the Explore offer in the same save, and takes the report back when it is refused", async () => {
    shareUrl.autoSave.mockResolvedValueOnce({ ok: false, error: "No." } as never);
    const hook = mount();
    const tags = { regulation: "Reg M-D" };
    await act(async () => { await hook.current.handleSetVisibility(true, false, tags as never); });
    expect(shareUrl.autoSave).toHaveBeenCalledWith(expect.objectContaining({ creatorName: "Trainer", tags }), true, false);
    expect([hook.current.isPublic, hook.current.publishError]).toEqual([false, "No."]);
  });

  it("keeps the reason when a share is refused, and drops it on the next try", async () => {
    shareUrl.copyShareUrl.mockResolvedValueOnce({ ok: false, error: PASTE_TOO_LONG } as never);
    const hook = mount();
    await act(async () => { await hook.current.handleShareClick(); });
    expect(hook.current.publishError).toBe(PASTE_TOO_LONG);
    await act(async () => { await hook.current.handleShareClick(); });
    expect(hook.current.publishError).toBeNull();
  });

  it("says why when an update or autosave is refused for a long paste", async () => {
    shareUrl.copyShareUrl.mockResolvedValueOnce({ ok: false, error: PASTE_TOO_LONG } as never);
    const hook = mount();
    await act(async () => { await hook.current.handleReshare(); });
    expect(hook.current.publishError).toBe(PASTE_TOO_LONG);

    vi.useFakeTimers();
    shareUrl.isEditingUnlocked = true;
    shareUrl.autoSave.mockResolvedValueOnce({ ok: false, error: PASTE_TOO_LONG } as never);
    const editing = mount();
    await act(async () => { await vi.advanceTimersByTimeAsync(3000); });
    expect(editing.current.publishError).toBe(PASTE_TOO_LONG);
  });

  // Regression (critic pass 3, review 3): the message stayed after the paste was short enough.
  it("drops a length error after an autosave that works, and keeps any other error", async () => {
    vi.useFakeTimers();
    shareUrl.isEditingUnlocked = true;
    const tooLong = pasteLengthError({ matchupPlans: [{ opponentLabel: "A", opponentPaste: "x".repeat(16_001) }] });
    for (const [error, after] of [[tooLong, null], ["Could not share report.", "Could not share report."]]) {
      shareUrl.copyShareUrl.mockResolvedValueOnce({ ok: false, error } as never);
      const hook = mount();
      await act(async () => { await hook.current.handleReshare(); });
      expect(hook.current.publishError).toBe(error);
      shareUrl.autoSave.mockResolvedValueOnce({ ok: false, error: "Network error" } as never);
      await act(async () => { await vi.advanceTimersByTimeAsync(3000); });
      expect(hook.current.publishError).toBe(error);
      act(() => hook.current.setAllowComments(true)); // an edit, so it saves again
      await act(async () => { await vi.advanceTimersByTimeAsync(3000); });
      expect(hook.current.publishError).toBe(after);
    }
  });
});
