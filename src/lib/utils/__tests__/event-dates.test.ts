import { describe, expect, it } from "vitest";
import { formatEventDates, ordinal } from "@/lib/utils/event-dates";

describe("event dates", () => {
  it("names a month and a year only once", () => {
    expect(formatEventDates("2026-12-12")).toBe("12 Dec 2026");
    expect(formatEventDates("2027-01-16", "2027-01-17")).toBe("16–17 Jan 2027");
    expect(formatEventDates("2027-01-29", "2027-02-01")).toBe("29 Jan – 1 Feb 2027");
  });

  it("writes a place the way people say it", () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 103, 111].map(ordinal)).toEqual(
      ["1st", "2nd", "3rd", "4th", "11th", "12th", "13th", "21st", "22nd", "103rd", "111th"]);
  });
});
