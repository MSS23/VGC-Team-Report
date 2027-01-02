// @vitest-environment jsdom
import { act, type ComponentProps, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("@clerk/nextjs", () => ({
  useAuth: () => ({ isSignedIn: false, isLoaded: true }),
  SignInButton: ({ children }: { children: ReactNode }) => children,
  UserButton: () => null,
}));

import { Navbar } from "@/components/layout/Navbar";

let container: HTMLDivElement;
let root: Root;
const noop = () => {};

async function render(props: Partial<ComponentProps<typeof Navbar>>) {
  await act(async () => root.render(
    <Navbar
      isPresentationStyle={false} isSharedView={false} isEditingUnlocked={false} creatorMode={false}
      darkMode={false} onDarkModeChange={noop}
      genTheme={"default" as never} onGenThemeChange={noop} warnings={[]} saveFlash={false}
      shareStatus="idle" shareButtonText="Share" onShareClick={noop} onGuestShareClick={noop} onReshare={noop}
      isOwner={false} onShowShortcuts={noop} onSetCreatorMode={noop} onSetPresentationMode={noop} onReset={noop}
      onExportPdf={noop} getTeamPaste={() => ""} onCreatePokepaste={noop} onOpenOTSSheet={noop} onSetTournamentMode={noop}
      {...props}
    />,
  ));
}
const settings = () => container.querySelector<HTMLButtonElement>("[data-walkthrough='settings'], button[aria-label*='ettings']")!;
async function menuItems() {
  await act(async () => settings().click());
  const items = [...container.querySelectorAll(".overflow-y-auto button, .overflow-y-auto a")].map((el) => el.textContent?.trim());
  await act(async () => settings().click());
  return items;
}

beforeEach(() => {
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

it("a shared report keeps its export items when presentation mode ends", async () => {
  await render({ isSharedView: true, isPresentationStyle: true });
  const presenting = await menuItems();
  await render({ isSharedView: true, isPresentationStyle: false });
  const reading = await menuItems();

  expect(presenting.join("|")).toMatch(/Export/);
  // "Present" itself is the only item that depends on the mode.
  expect(reading.filter((item) => !presenting.includes(item)).length).toBeLessThanOrEqual(1);
  expect(presenting.filter((item) => !reading.includes(item))).toEqual(["Exit presentation"]);
});

it("the menu scrolls inside a height limit, and Escape closes only the menu", async () => {
  const onWindowKey = vi.fn();
  window.addEventListener("keydown", onWindowKey);
  await render({});
  await act(async () => settings().click());
  const scroller = container.querySelector<HTMLElement>(".overflow-y-auto")!;
  expect(Number.parseFloat(scroller.parentElement!.style.maxHeight)).toBeGreaterThan(0);

  await act(async () => { document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); });
  expect(container.querySelector(".overflow-y-auto")).toBeNull();
  expect(onWindowKey).not.toHaveBeenCalled();
  window.removeEventListener("keydown", onWindowKey);
});

it("signed-out Share opens the guest link flow, not a sign-in wall", async () => {
  const onGuestShareClick = vi.fn();
  await render({ creatorMode: true, onGuestShareClick });
  expect(container.textContent).not.toContain("Sign in to share");
  await act(async () => container.querySelector<HTMLButtonElement>("[data-walkthrough='share-button']")!.click());
  expect(onGuestShareClick).toHaveBeenCalledOnce();
});

// The sheet was offered as "EVs" for Champions teams, whose values are Stat Points.
it.each([["Reg M-D", "SP", "tournament-sp"], ["Reg I", "EVs", "tournament-evs"]])(
  "in %s the tournament export is named %s and exports it",
  async (regulation, unit, mode) => {
    const onExportPdf = vi.fn();
    await render({ regulation, onExportPdf });
    expect((await menuItems()).filter((item) => item?.startsWith("Export Tournament"))).toEqual([
      `Export Tournament (${unit})`, "Export Tournament (Stats)",
    ]);
    await act(async () => settings().click());
    const item = [...container.querySelectorAll("button")].find((el) => el.textContent?.trim() === `Export Tournament (${unit})`)!;
    await act(async () => item.click());
    expect(onExportPdf).toHaveBeenCalledWith(mode);
  },
);

// A phone has no Escape key, so a reader could not reach the comments, Fork or the author.
it.each([[true, "Exit presentation"], [false, "Present"]])("with presentation mode %s, the menu item %s switches it", async (isPresentationStyle, name) => {
  const onSetPresentationMode = vi.fn();
  await render({ isSharedView: true, isPresentationStyle, onSetPresentationMode });
  await act(async () => settings().click());
  await act(async () => [...container.querySelectorAll("button")].find((el) => el.textContent?.trim() === name)!.click());
  expect(onSetPresentationMode).toHaveBeenCalledExactlyOnceWith(!isPresentationStyle);
});
