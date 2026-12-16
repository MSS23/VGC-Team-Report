import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import PrivacyPage from "../page";

vi.mock("@/components/layout/PageFooter", () => ({ PageFooter: () => null }));

const render = () => renderToStaticMarkup(<PrivacyPage />).replace(/\s+/g, " ");

afterEach(() => { vi.unstubAllEnvs(); });

it.each([undefined, "", "0", "true"])("leaves out photo import and Google Gemini when the flag is %j", (value) => {
  vi.stubEnv("NEXT_PUBLIC_FEATURE_PHOTO_IMPORT", value);
  const html = render();
  expect(html).toContain("Privacy Policy");
  expect(html).not.toContain("Team photo import");
  expect(html).not.toContain("Gemini");
});

it("covers photo import, with Google's age, free-key and UK/EEA/Swiss rules, when the flag is 1", () => {
  vi.stubEnv("NEXT_PUBLIC_FEATURE_PHOTO_IMPORT", "1");
  const html = render();
  expect(html).toContain("<strong>Team photo import</strong>");
  const gemini = html.match(/<li><strong>Google Gemini<\/strong>.*?<\/li>/)![0];
  expect(gemini).toContain("18 or over");
  expect(gemini).toContain("free (unpaid) key to improve its products");
  expect(gemini).toContain("users in the UK, the European Economic Area (EEA) or Switzerland may use only Paid Services, so do not use a free (unpaid) Gemini key");
  expect(gemini).toContain('href="https://ai.google.dev/gemini-api/terms"');
});
