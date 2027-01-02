// @vitest-environment jsdom
import { act, useEffect, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { BulkVisibility } from "../BulkVisibility";
import { ManagedReportCard } from "../ManagedReportCard";
import type { DashboardReport } from "../dashboard-types";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
vi.mock("../DashboardSprite", () => ({ DashboardSprite: () => null }));

const NO_TAGS = "Cannot publish to the public as there are no tags on this report.";
const report = (id: string, more: Partial<DashboardReport> = {}): DashboardReport => ({
  id, species: ["Kingambit"], createdAt: "2026-12-01T00:00:00Z", updatedAt: "2026-12-01T00:00:00Z", isPublic: false, isUnlisted: false, ...more,
});

let root: Root;
let container: HTMLElement;
let reports: DashboardReport[];
const fetchMock = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>();

function Harness({ initial, bulk }: { initial: DashboardReport[]; bulk?: boolean }) {
  const [list, setList] = useState(initial);
  useEffect(() => { reports = list; });
  const onUpdate = (id: string, updates: Partial<DashboardReport>) =>
    setList((prev) => prev.map((r) => (r.id === id ? { ...r, ...updates } : r)));
  return bulk
    ? <BulkVisibility reports={list} onUpdate={onUpdate} />
    : <ManagedReportCard report={list[0]} onUpdate={onUpdate} onDelete={() => {}} />;
}
const render = (initial: DashboardReport[], bulk?: boolean) => act(async () => root.render(<Harness initial={initial} bulk={bulk} />));
const sent = () => fetchMock.mock.calls.map(([url, init]) => [url, JSON.parse(init!.body as string)]);
const select = () => container.querySelector("select")!;
const choose = (value: string) => act(async () => {
  select().value = value;
  select().dispatchEvent(new Event("change", { bubbles: true }));
});
const click = (label: string) => act(async () => {
  [...container.querySelectorAll("button")].find((b) => b.textContent === label)!.click();
});
const alertText = () => container.querySelector("[role=alert]")?.textContent;

beforeEach(() => {
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
  fetchMock.mockReset().mockImplementation(async () => Response.json({}));
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

it("makes a link-only report private in one request, without publishing it", async () => {
  await render([report("a", { isUnlisted: true })]);
  expect(select().value).toBe("unlisted");
  await choose("private");
  expect(sent()).toEqual([["/api/user/reports/a", { isPublic: false, isUnlisted: false }]]);
  expect(select().value).toBe("private");
});

it("cannot be changed again while it saves, and goes back to the confirmed state on an error", async () => {
  let answer!: (res: Response) => void;
  fetchMock.mockImplementation(() => new Promise((resolve) => { answer = resolve; }));
  await render([report("a", { isUnlisted: true })]);
  await choose("public");
  expect(select().getAttribute("aria-busy")).toBe("true"); // not disabled: that would drop the keyboard focus
  await choose("private");
  expect(sent()).toHaveLength(1);
  expect(select().value).toBe("public");
  await act(async () => answer(Response.json({ error: NO_TAGS }, { status: 400 })));
  expect(select().getAttribute("aria-busy")).toBe("false");
  expect(select().value).toBe("unlisted");
  expect(alertText()).toBe(NO_TAGS);
});

it("publishes all only after a confirm that names the count, and keeps failed reports as they were", async () => {
  fetchMock.mockImplementation(async (url) =>
    url.endsWith("/b") ? Response.json({ error: NO_TAGS }, { status: 400 }) : Response.json({}));
  await render([report("a"), report("b", { isUnlisted: true }), report("c", { isPublic: true }), report("d", { isCollab: true })], true);
  await click("All public");
  expect(container.textContent).toContain("Publish 2 reports on Explore?");
  expect(fetchMock).not.toHaveBeenCalled();
  await click("No");
  expect(fetchMock).not.toHaveBeenCalled();

  await click("All public");
  await click("Confirm");
  expect(sent().map(([url]) => url)).toEqual(["/api/user/reports/a", "/api/user/reports/b"]);
  expect(reports.map((r) => [r.isPublic, r.isUnlisted])).toEqual([[true, false], [false, true], [true, false], [false, false]]);
  expect(alertText()).toBe(`1 of 2 reports could not be changed. ${NO_TAGS}`);
});

it("makes all private in one click and reports a lost connection", async () => {
  fetchMock.mockRejectedValueOnce(new TypeError("offline"));
  await render([report("a", { isPublic: true }), report("b", { isUnlisted: true })], true);
  await click("All private");
  expect(reports.map((r) => [r.isPublic, r.isUnlisted])).toEqual([[true, false], [false, false]]);
  expect(alertText()).toContain("1 of 2 reports could not be changed.");
});

it("deletes a report after one confirmation, and Cancel keeps it", async () => {
  await render([report("a")]);
  const bin = () => act(async () => container.querySelector<HTMLElement>("[aria-label='Delete report']")!.click());
  await bin();
  await click("Cancel");
  expect(fetchMock).not.toHaveBeenCalled();
  await bin();
  await click("Delete");
  expect(fetchMock).toHaveBeenCalledExactlyOnceWith("/api/user/reports/a", { method: "DELETE" });
});
