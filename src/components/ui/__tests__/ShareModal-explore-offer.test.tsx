// @vitest-environment jsdom
import { act, type ComponentProps } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("@/components/providers/PostHogProvider", () => ({ usePostHog: () => undefined }));
vi.mock("@/components/social/CollaboratorPanel", () => ({ CollaboratorPanel: () => <p>Manage Access</p> }));
vi.mock("@/components/ui/TeamCardExport", () => ({ TeamCardExport: () => null }));

import { ShareModal } from "@/components/ui/ShareModal";
import { I18nProvider } from "@/lib/i18n";

type Props = ComponentProps<typeof ShareModal>;
const onSetVisibility = vi.fn();
const OFFER = "Show this report on Explore";
let root: Root;

function open(props: Partial<Props> = {}) {
  act(() => root.render(
    <I18nProvider>
      <ShareModal
        publicUrl="https://example.com/s/abcd1234"
        teamSpecies={["Kingambit"]}
        teamCard={{ pokemon: [] } as unknown as Props["teamCard"]}
        creatorName="Tester"
        isPublic={false}
        isUnlisted
        onTogglePublic={vi.fn()}
        onSetVisibility={onSetVisibility}
        allowComments={false}
        onToggleComments={vi.fn()}
        onClose={vi.fn()}
        suggestedRegulation="Reg M-D"
        {...props}
      />
    </I18nProvider>,
  ));
}
const button = () => [...document.querySelectorAll("button")].find((b) => b.textContent?.trim() === OFFER);
const offer = () => document.querySelector("[aria-labelledby='explore-offer']")?.textContent ?? "";

beforeEach(() => {
  onSetVisibility.mockClear();
  root = createRoot(document.body.appendChild(document.createElement("div")));
});
afterEach(() => {
  act(() => root.unmount());
  document.body.replaceChildren();
});

describe("the Explore offer after a share", () => {
  it("shows the name and the detected tag, and publishes nothing before the tap", () => {
    open();
    expect(offer()).toContain("Tester");
    expect(offer()).toContain("Reg M-D");
    expect(onSetVisibility).not.toHaveBeenCalled();

    act(() => button()!.click());
    expect(onSetVisibility).toHaveBeenCalledExactlyOnceWith(true, false, { regulation: "Reg M-D", regulationAutoDetected: true });
  });

  it("leaves the tags of the author as they are", () => {
    open({ tags: { archetype: ["Rain"] } });
    expect(offer()).toContain("Rain");
    act(() => button()!.click());
    expect(onSetVisibility).toHaveBeenCalledExactlyOnceWith(true, false, undefined);
  });

  it.each([
    ["warnings", { warnings: ["Illegal item"] }, "Fix the warnings"],
    ["no author name", { creatorName: " " }, "Add your name"],
    ["no tag and no detected regulation", { suggestedRegulation: undefined }, "Add a tag"],
  ])("says what is missing instead of a button: %s", (_name, props, reason) => {
    open(props);
    expect(button()).toBeUndefined();
    expect(offer()).toContain(reason);
  });

  it.each([
    ["a viewer", { viewerMode: true }],
    ["a collaborator", { isOwner: false }],
    ["a report that is on Explore", { isPublic: true }],
    ["a private report", { isUnlisted: false }],
    ["a link that carries the team itself", { publicUrl: "https://example.com/#data=abc" }],
  ])("is not there for %s", (_name, props) => {
    open(props);
    expect(offer()).toBe("");
    expect(button()).toBeUndefined();
  });

  it("shows the reason when the server refuses", () => {
    open({ publishError: "Could not update visibility." });
    expect(offer()).toContain("Could not update visibility.");
  });
});

const text = () => document.body.textContent ?? "";
const SPREAD = /Post on X|Post on Reddit|Copy for Discord|Share via|<iframe/;

// Regression: the dialog of a private report said "Share it everywhere!" beside links that do not open for others.
describe("a private report", () => {
  beforeEach(() => Object.defineProperty(navigator, "share", { value: vi.fn(), configurable: true }));
  afterEach(() => { Reflect.deleteProperty(navigator, "share"); });

  it("says who can open it, and offers nothing that spreads the link", () => {
    open({ isUnlisted: false, reportId: "abcd1234", showdownPaste: "Kingambit" });
    expect(text()).toContain("Only the owner and accepted collaborators can open this link.");
    expect(text()).not.toMatch(SPREAD);
    expect(document.querySelector("[role=radio][aria-checked=true]")?.textContent).toBe("PrivateEditors only");
    for (const kept of ["Copy Paste", "Manage Access"]) expect(text()).toContain(kept);
    expect(document.querySelector("[aria-label='Copy link']")).not.toBeNull();
  });

  it("shows the sharing buttons again for a link-only report, and the embed code only for a public one", () => {
    open();
    for (const shown of ["Post on X", "Post on Reddit", "Share via"]) expect(text()).toContain(shown);
    expect(text()).not.toContain("<iframe");
    open({ isPublic: true, isUnlisted: false });
    expect(text()).toContain("<iframe");
  });
});

it("does not ask to publish a report that is already public", () => {
  open({ isPublic: true, isUnlisted: false, tags: { regulation: "Reg M-D" } });
  expect(text()).not.toMatch(/Yes, publish|Keep Private/);
});

it.each([
  ["name", { creatorName: "" }, /Add your name/],
  ["tags", {}, /no tags on this report/],
])("still refuses to publish without %s", (_name, props, reason) => {
  open({ isUnlisted: false, ...props });
  act(() => document.querySelectorAll<HTMLElement>("[role=radio]")[2].click());
  expect(text()).toMatch(reason);
  expect(onSetVisibility).not.toHaveBeenCalled();
});

describe("the head of a private report", () => {
  const LINK_ONLY = "Let anyone with the link open it";
  const linkOnly = () => [...document.querySelectorAll("button")].find((b) => b.textContent?.trim() === LINK_ONLY);

  it.each([true, false])("describes private access consistently for editors (owner: %s)", (isOwner) => {
    open({ isOwner, isUnlisted: false });
    expect(document.querySelector('[role="radio"][aria-checked="true"]')?.textContent).toContain("Editors only");
    expect(document.body.textContent).toContain("Only the owner and collaborators who accepted an invite can open this report.");
    expect(document.body.textContent).not.toMatch(/Only you\b(?! and)|Only accessible to you/);
  });

  it("does not claim to be shared, and can be made link-only", () => {
    open({ isUnlisted: false });
    expect(document.body.textContent).toContain("This report is private");
    expect(document.body.textContent).not.toMatch(/Team shared!|Share it everywhere!/);
    act(() => linkOnly()!.click());
    expect(onSetVisibility).toHaveBeenCalledExactlyOnceWith(false, true);
  });

  it("gives a collaborator no button, because only the owner can change it", () => {
    open({ isOwner: false, isUnlisted: false });
    expect(document.body.textContent).toContain("This report is private");
    expect(linkOnly()).toBeUndefined();
  });

  it.each([["link-only", { isUnlisted: true }], ["public", { isPublic: true, isUnlisted: false }]])("a %s report is announced as shared", (_name, props) => {
    open(props);
    expect(document.body.textContent).toContain("Team shared!");
    expect(linkOnly()).toBeUndefined();
  });
});

it.each([["private", { isUnlisted: false }, false], ["link-only", { isUnlisted: true }, false], ["public", { isPublic: true }, true]])("a %s report offers an embed code: %s", (_name, props, offered) => {
  open(props);
  expect(document.body.textContent!.includes("<iframe")).toBe(offered);
});
