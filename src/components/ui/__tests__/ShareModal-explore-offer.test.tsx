// @vitest-environment jsdom
import { act, type ComponentProps } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("@/components/providers/PostHogProvider", () => ({ usePostHog: () => undefined }));
vi.mock("@/components/social/CollaboratorPanel", () => ({ CollaboratorPanel: () => null }));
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
