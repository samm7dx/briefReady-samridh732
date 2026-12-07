/**
 * Convert a zero-based Unicode code-point index (Python string offset) into a
 * JavaScript UTF-16 code-unit index for safe String.prototype.slice() usage.
 */
export function codePointToUtf16Offset(
  source: string,
  codePointIndex: number
): number {
  if (codePointIndex <= 0) return 0;
  const codePoints = Array.from(source);
  const clamped = Math.min(codePointIndex, codePoints.length);
  let utf16 = 0;
  for (let i = 0; i < clamped; i++) {
    utf16 += codePoints[i].length;
  }
  return utf16;
}

export interface TextSegment {
  text: string;
  highlighted: boolean;
  key: string;
}

/**
 * Split `source` into ordered segments highlighting `[start, end)` in Unicode
 * code points. Returns a single unhighlighted segment if offsets are invalid.
 */
export function splitSourceByCodePointRange(
  source: string,
  start: number | null,
  end: number | null,
  expectedQuote?: string | null
): TextSegment[] {
  if (start === null || end === null || start < 0 || end <= start) {
    return [{ text: source, highlighted: false, key: "all" }];
  }

  const totalCodePoints = Array.from(source).length;
  if (end > totalCodePoints) {
    return [{ text: source, highlighted: false, key: "all" }];
  }

  const utf16Start = codePointToUtf16Offset(source, start);
  const utf16End = codePointToUtf16Offset(source, end);
  const actualSlice = source.slice(utf16Start, utf16End);

  // Never highlight an incorrect source range if quote verification mismatches
  if (expectedQuote && actualSlice !== expectedQuote) {
    return [{ text: source, highlighted: false, key: "all" }];
  }

  const segments: TextSegment[] = [];
  if (utf16Start > 0) {
    segments.push({
      text: source.slice(0, utf16Start),
      highlighted: false,
      key: "before",
    });
  }
  segments.push({
    text: actualSlice,
    highlighted: true,
    key: `match-${start}-${end}`,
  });
  if (utf16End < source.length) {
    segments.push({
      text: source.slice(utf16End),
      highlighted: false,
      key: "after",
    });
  }
  return segments;
}

export function countCodePoints(text: string): number {
  return Array.from(text).length;
}

export function utf8ByteLength(text: string): number {
  return new TextEncoder().encode(text).length;
}
