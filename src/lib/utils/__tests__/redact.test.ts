import { describe, it, expect } from "vitest";
import { redactEmail, redactEmails, redactErrorMessage } from "@/lib/utils/redact";

describe("redactEmail", () => {
  it("keeps the domain and masks the local part", () => {
    expect(redactEmail("someone@example.com")).toBe("s***@example.com");
  });

  it("never emits the full address for any input", () => {
    for (const address of [
      "someone@example.com",
      "first.last+tag@mail.example.co.uk",
      "USER@EXAMPLE.COM",
    ]) {
      expect(redactEmail(address)).not.toContain(address);
    }
  });

  it("masks a one-character local part entirely", () => {
    expect(redactEmail("a@example.com")).toBe("***@example.com");
  });

  it("preserves subdomains and multi-part TLDs in the domain", () => {
    expect(redactEmail("first.last+tag@mail.example.co.uk")).toBe("f***@mail.example.co.uk");
  });

  it("is null- and undefined-safe", () => {
    expect(redactEmail(null)).toBe("<none>");
    expect(redactEmail(undefined)).toBe("<none>");
    expect(redactEmail("")).toBe("<none>");
    expect(redactEmail("   ")).toBe("<none>");
  });

  it("trims surrounding whitespace before matching", () => {
    expect(redactEmail("  someone@example.com\n")).toBe("s***@example.com");
  });

  it("does not echo a value that is not a single bare address", () => {
    expect(redactEmail("not an address")).toBe("<redacted>");
    expect(redactEmail("user_123")).toBe("<redacted>");
    // A whole payload passed by mistake must not leak the address inside it.
    expect(redactEmail('{"to":"someone@example.com"}')).toBe("<redacted>");
  });
});

describe("redactEmails", () => {
  it("masks an address quoted inside an upstream error body", () => {
    expect(redactEmails('{"message":"Invalid `to` field: someone@example.com"}')).toBe(
      '{"message":"Invalid `to` field: s***@example.com"}',
    );
  });

  it("masks every address in the text, not just the first", () => {
    const out = redactEmails("to=someone@example.com cc=other@example.org");
    expect(out).toBe("t***@example.com c***@example.org");
  });

  it.each([["jane!@example.com", "j***@example.com"], ["jane@example.рф", "j***@example.рф"], ["o'brien@example.com", "o***@example.com"], ["jane=@example.com", "j***@example.com"], ["jane}@example.com", "j***@example.com"], ["ja`{ne@example.com", "j***@example.com"], ["=@example.com", "***@example.com"], ["}@example.com", "***@example.com"], ["==@example.com", "=***@example.com"]])(
    "masks %s", (address, masked) => {
      expect(redactEmails(`Invalid to: ${address}.`)).toBe(`Invalid to: ${masked}.`);
      expect(redactEmail(address)).toBe(masked);
    },
  );

  it("leaves text with no address untouched", () => {
    expect(redactEmails("Resend error: 429 rate limited")).toBe("Resend error: 429 rate limited");
  });

  it("is null- and undefined-safe", () => {
    expect(redactEmails(null)).toBe("");
    expect(redactEmails(undefined)).toBe("");
  });

  it("has no state carried between calls from the global regex", () => {
    const text = "someone@example.com";
    expect(redactEmails(text)).toBe(redactEmails(text));
  });
});

describe("redactErrorMessage", () => {
  it("returns name and message with addresses masked", () => {
    const e = new TypeError("failed to send to someone@example.com");
    expect(redactErrorMessage(e)).toBe("TypeError: failed to send to s***@example.com");
  });

  it("returns just the name when the message is empty", () => {
    expect(redactErrorMessage(new Error(""))).toBe("Error");
  });

  it("reduces a non-Error throw to its type", () => {
    expect(redactErrorMessage("someone@example.com")).toBe("string");
    expect(redactErrorMessage({ to: "someone@example.com" })).toBe("object");
    expect(redactErrorMessage(undefined)).toBe("undefined");
  });
});
