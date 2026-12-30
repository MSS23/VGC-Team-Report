// @vitest-environment jsdom
import { act, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("@clerk/nextjs", () => ({
  SignInButton: ({ children }: { children: ReactNode }) => children,
  SignUpButton: ({ children }: { children: ReactNode }) => children,
}));

import { SharedReportActions } from "@/components/home/SharedReportSocial";

// Regression: the link of a creator called "Li" was 30 px wide, because only the
// collaborator links had a minimum width.
it("gives short creator and collaborator names a 44 px wide link", async () => {
  const container = document.body.appendChild(document.createElement("div"));
  const root = createRoot(container);
  await act(async () =>
    root.render(
      <SharedReportActions
        creatorName="Li"
        collaboratorNames={["Jo"]}
        viewCount={1}
        isOwner={false}
        isPublic={false}
        isUnlisted
        warnings={[]}
        onSetVisibility={() => {}}
        isSignedIn={false}
        forkStatus="idle"
        onFork={() => {}}
      />,
    ),
  );
  const links = [...container.querySelectorAll("a[href^='/creator/']")];
  expect(links.map((a) => a.textContent)).toEqual(["Li", "Jo"]);
  for (const link of links) {
    expect([...link.classList]).toEqual(expect.arrayContaining(["min-h-11", "min-w-11", "justify-center"]));
  }
  await act(async () => root.unmount());
  container.remove();
});
