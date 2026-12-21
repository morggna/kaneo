export function parseSubtaskLines(raw: string): string[] {
  return raw
    .split(/\r?\n/)
    .map((line) =>
      line
        .trim()
        .replace(/^[-*•]\s*(?:\[[ xX]\]\s*)?/, "")
        .replace(/^\d+[.)、]\s*/, "")
        .trim(),
    )
    .filter(Boolean);
}
