type TextMeasurer = { widthOfString: (text: string) => number };

const KEEP_WITH_NEXT = new Set([
  "a",
  "an",
  "and",
  "as",
  "at",
  "by",
  "for",
  "from",
  "in",
  "of",
  "on",
  "or",
  "the",
  "to",
  "with",
  "x",
  "×",
  "=",
  "+",
  "−",
  "-",
]);

/**
 * Wrap PDF text while keeping short connector/operator phrases together.
 * Non-breaking spaces preserve their visual spacing but prevent PDFKit from
 * stranding tokens such as "for CCTV", "x 7", or "= 230" on separate lines.
 */
export function wrapTextToWidth(
  doc: TextMeasurer,
  text: string,
  width: number,
): string[] {
  const rawWords = text.replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
  const words: string[] = [];
  const fits = (value: string) => doc.widthOfString(value) <= width;

  for (let index = 0; index < rawWords.length; index += 1) {
    const word = rawWords[index]!;
    const next = rawWords[index + 1];
    const pair = next ? `${word}\u00a0${next}` : "";
    if (next && KEEP_WITH_NEXT.has(word.toLowerCase()) && fits(pair)) {
      words.push(pair);
      index += 1;
    } else {
      words.push(word);
    }
  }

  const lines: string[] = [];
  let current = "";

  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (fits(next)) {
      current = next;
      continue;
    }
    if (current) lines.push(current);
    if (fits(word)) {
      current = word;
      continue;
    }

    let chunk = "";
    for (const character of word) {
      const candidate = chunk + character;
      if (chunk && !fits(candidate)) {
        lines.push(chunk);
        chunk = character;
      } else {
        chunk = candidate;
      }
    }
    current = chunk;
  }

  if (current) lines.push(current);
  return lines;
}
