// @vitest-environment jsdom
/**
 * Regression: /privacy tells visitors to use "Cookie Settings" in the footer,
 * but the home page has its own small footer and that one had no such button.
 * Renders the whole home page so a second footer would be caught too.
 */
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { HomePageServer } from "@/components/home/HomePageServer";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  useParams: () => ({}),
}));
vi.mock("@clerk/nextjs", () => ({
  useAuth: () => ({ isLoaded: true, isSignedIn: false }),
  useUser: () => ({ isLoaded: true, isSignedIn: false, user: null }),
  useClerk: () => ({}),
  SignInButton: ({ children }: { children: React.ReactNode }) => children,
  SignUpButton: ({ children }: { children: React.ReactNode }) => children,
}));

let container: HTMLDivElement;
let root: Root;

beforeEach(async () => {
  vi.stubGlobal("fetch", vi.fn(async () => new Response("{}")));
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  vi.stubGlobal("scrollTo", vi.fn());
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
  await act(async () => root.render(<HomePageServer />));
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

it("home page has exactly one Cookie Settings button, and it asks for the cookie preferences", async () => {
  const buttons = [...container.querySelectorAll("button")].filter(
    (button) => button.textContent?.trim() === "Cookie Settings",
  );
  expect(buttons).toHaveLength(1);

  const onOpen = vi.fn();
  window.addEventListener("open-cookie-settings", onOpen);
  await act(async () => buttons[0].click());
  window.removeEventListener("open-cookie-settings", onOpen);
  expect(onOpen).toHaveBeenCalledTimes(1);
});
