import { describe, expect, it } from "vitest";
import { dirOf, isLocale, negotiateLocale } from "./config";

describe("negotiateLocale", () => {
  it("prefers the saved cookie", () => {
    expect(negotiateLocale("ar", "en-US,en;q=0.9")).toBe("ar");
  });

  it("ignores an unknown cookie and uses the browser languages", () => {
    expect(negotiateLocale("fr", "ar-LB,ar;q=0.9,en;q=0.5")).toBe("ar");
  });

  it("respects q-values, not just order", () => {
    expect(negotiateLocale(undefined, "fr;q=0.9,en;q=0.4,ar;q=0.8")).toBe("ar");
  });

  it("skips languages with q=0 and falls back to English", () => {
    expect(negotiateLocale(undefined, "ar;q=0,de")).toBe("en");
    expect(negotiateLocale(undefined, null)).toBe("en");
    expect(negotiateLocale(undefined, "")).toBe("en");
  });
});

describe("locale helpers", () => {
  it("knows the supported locales and their direction", () => {
    expect(isLocale("ar")).toBe(true);
    expect(isLocale("AR")).toBe(false);
    expect(dirOf("ar")).toBe("rtl");
    expect(dirOf("en")).toBe("ltr");
  });
});
