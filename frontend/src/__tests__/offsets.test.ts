import { describe, expect, it } from "vitest";
import {
  codePointToUtf16Offset,
  countCodePoints,
  splitSourceByCodePointRange,
} from "@/lib/offsets";

describe("Unicode code-point to UTF-16 offset conversion", () => {
  it("converts non-BMP emoji offsets accurately", () => {
    const text = "🚀 Build a modern website quickly 🎉";
    // Code points: "🚀 " = 2 code points (3 UTF-16 units)
    // "website" starts at code point 17, ends at 24
    const startCp = Array.from("🚀 Build a modern ").length;
    const endCp = startCp + "website".length;
    expect(countCodePoints(text)).toBe(34);
    expect(codePointToUtf16Offset(text, startCp)).toBe(18);

    const segments = splitSourceByCodePointRange(
      text,
      startCp,
      endCp,
      "website"
    );
    const highlighted = segments.find((s) => s.highlighted);
    expect(highlighted?.text).toBe("website");
  });

  it("handles combining marks, RTL, and CRLF", () => {
    const text = "cafe\u0301 \r\nمرحبا 🎉 website";
    const startCp = Array.from("cafe\u0301 \r\nمرحبا 🎉 ").length;
    const endCp = startCp + "website".length;
    const segments = splitSourceByCodePointRange(
      text,
      startCp,
      endCp,
      "website"
    );
    expect(segments.find((s) => s.highlighted)?.text).toBe("website");
  });

  it("refuses to highlight when expectedQuote mismatches slice", () => {
    const text = "Build a modern website quickly.";
    const segments = splitSourceByCodePointRange(text, 0, 5, "wrong");
    expect(segments.some((s) => s.highlighted)).toBe(false);
    expect(segments[0]?.text).toBe(text);
  });
});
