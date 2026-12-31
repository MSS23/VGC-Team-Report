const day = (iso: string, options: Intl.DateTimeFormatOptions) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { timeZone: "UTC", ...options });

/** "12 Dec 2026", "16–17 Jan 2027", "29 Jan – 1 Feb 2027". */
export function formatEventDates(start: string, end: string = start): string {
  const last = day(end, { day: "numeric", month: "short", year: "numeric" });
  if (start === end) return last;
  if (start.slice(0, 7) === end.slice(0, 7)) return `${day(start, { day: "numeric" })}–${last}`;
  return `${day(start, { day: "numeric", month: "short" })} – ${last}`;
}

/** 1 -> "1st", 11 -> "11th", 22 -> "22nd". */
export function ordinal(n: number): string {
  const teen = n % 100 > 10 && n % 100 < 14;
  return `${n}${(!teen && ["", "st", "nd", "rd"][n % 10]) || "th"}`;
}
