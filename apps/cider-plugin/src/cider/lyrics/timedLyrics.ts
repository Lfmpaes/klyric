import { isRecord, type RawLyricLine } from "./LyricsSource";

const MAX_DEPTH = 6;
const MAX_TTML_CHARACTERS = 2 * 1024 * 1024;
const INSTRUMENTAL_GAP_MS = 6_000;
const INSTRUMENTAL_TEXT = "♪";

/** Finds timed lines in the lyric shapes Cider and Apple Music return. */
export function readTimedLines(
  value: unknown,
  durationMs?: number,
): RawLyricLine[] {
  const lines = findLines(value, durationMs, 0)
    .filter((line) => line.startTimeMs !== undefined)
    .sort((left, right) => (left.startTimeMs ?? 0) - (right.startTimeMs ?? 0));
  return withInstrumentalGaps(lines);
}

function findLines(
  value: unknown,
  durationMs: number | undefined,
  depth: number,
): RawLyricLine[] {
  if (depth > MAX_DEPTH) return [];
  if (typeof value === "string")
    return value.includes("<tt") ? parseTtml(value) : [];
  if (Array.isArray(value)) {
    const direct = readLineArray(value, durationMs);
    if (direct.length > 0) return direct;
    for (const entry of value.slice(0, 32)) {
      const nested = findLines(entry, durationMs, depth + 1);
      if (nested.length > 0) return nested;
    }
    return [];
  }
  if (!isRecord(value)) return [];
  for (const key of [
    "ttml",
    "ttmlLocalizations",
    "lines",
    "lyrics",
    "content",
    "attributes",
    "data",
  ]) {
    const nested = findLines(value[key], durationMs, depth + 1);
    if (nested.length > 0) return nested;
  }
  return [];
}

function readLineArray(
  values: readonly unknown[],
  durationMs: number | undefined,
): RawLyricLine[] {
  const entries = values.flatMap((value) => {
    if (!isRecord(value) || value.isBackground === true) return [];
    const text = value.text ?? value.lyric ?? value.content ?? value.line;
    const start =
      value.startTimeMs ??
      value.startTime ??
      value.start ??
      value.begin ??
      value.time;
    const end = value.endTimeMs ?? value.endTime ?? value.end;
    const startNumber = toNumber(start);
    if (typeof text !== "string" || startNumber === undefined) return [];
    const normalized = collapse(text);
    if (normalized === "") return [];
    return [{ text: normalized, start: startNumber, end: toNumber(end) }];
  });
  if (entries.length === 0) return [];
  // The unit is undocumented. Decide once per song: no lyric can start after
  // the song ends, so values beyond its length in seconds are milliseconds.
  const last = Math.max(...entries.map((entry) => entry.start));
  const secondsLimit =
    durationMs === undefined ? 3_600 : durationMs / 1_000 + 5;
  const scale = last <= secondsLimit ? 1_000 : 1;
  return entries.map((entry) =>
    makeLine(
      entry.text,
      entry.start * scale,
      entry.end === undefined ? undefined : entry.end * scale,
    ),
  );
}

interface OpenElement {
  name: string;
  skipped: boolean;
}

/**
 * Reads the timed paragraphs of an Apple Music TTML document. A tokenizer is
 * enough for this machine-written subset and also runs outside a renderer.
 */
export function parseTtml(source: string): RawLyricLine[] {
  if (source.length > MAX_TTML_CHARACTERS) return [];
  const lines: RawLyricLine[] = [];
  const stack: OpenElement[] = [];
  let paragraph:
    | { text: string; background: string; start?: number; end?: number }
    | undefined;
  const token = /<!--[\s\S]*?-->|<([^>]*)>|([^<]+)/gu;
  for (const match of source.matchAll(token)) {
    const [, tag, text] = match;
    if (text !== undefined) {
      if (paragraph === undefined) continue;
      if (stack.some((element) => element.skipped))
        paragraph.background += decodeEntities(text);
      else paragraph.text += decodeEntities(text);
      continue;
    }
    if (tag === undefined || tag.startsWith("?") || tag.startsWith("!"))
      continue;
    if (tag.startsWith("/")) {
      const name = localName(tag.slice(1).trim());
      const index = stack.map((element) => element.name).lastIndexOf(name);
      if (index >= 0) stack.length = index;
      if (name === "p" && paragraph !== undefined) {
        const content =
          collapse(paragraph.text) || collapse(paragraph.background);
        if (content !== "" && paragraph.start !== undefined)
          lines.push(makeLine(content, paragraph.start, paragraph.end));
        paragraph = undefined;
      }
      continue;
    }
    const name = localName(/^[^\s/]+/u.exec(tag)?.[0] ?? "");
    if (tag.endsWith("/")) {
      if (name === "br" && paragraph !== undefined) paragraph.text += " ";
      continue;
    }
    const role = attribute(tag, "role") ?? "";
    stack.push({ name, skipped: name === "span" && role.startsWith("x-") });
    const start = parseTime(attribute(tag, "begin"));
    const end = parseTime(attribute(tag, "end"));
    if (name === "p") {
      paragraph = { text: "", background: "" };
      if (start !== undefined) paragraph.start = start;
      if (end !== undefined) paragraph.end = end;
    } else if (name === "span" && paragraph !== undefined) {
      // Some documents time only the words of a line.
      if (start !== undefined) paragraph.start ??= start;
    }
  }
  return lines;
}

function withInstrumentalGaps(lines: readonly RawLyricLine[]): RawLyricLine[] {
  const result: RawLyricLine[] = [];
  let previousEnd: number | undefined = 0;
  for (const line of lines) {
    const start = line.startTimeMs ?? 0;
    if (previousEnd !== undefined && start - previousEnd >= INSTRUMENTAL_GAP_MS)
      result.push({
        ...makeLine(INSTRUMENTAL_TEXT, previousEnd, start),
        isInstrumental: true,
      });
    result.push(line);
    // Duet lines can overlap, so an earlier line may still be the last to end.
    previousEnd =
      line.endTimeMs === undefined
        ? undefined
        : Math.max(previousEnd ?? 0, line.endTimeMs);
  }
  return result.map((line, index) => ({ ...line, index }));
}

function makeLine(text: string, start: number, end?: number): RawLyricLine {
  const line: RawLyricLine = { text, startTimeMs: Math.round(start) };
  if (end !== undefined && end >= start) line.endTimeMs = Math.round(end);
  return line;
}

function parseTime(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;
  const parts = value.trim().replace(/s$/u, "").split(":");
  if (parts.length > 3) return undefined;
  let seconds = 0;
  for (const part of parts) {
    const number = part === "" ? Number.NaN : Number(part);
    if (!Number.isFinite(number) || number < 0) return undefined;
    seconds = seconds * 60 + number;
  }
  return seconds * 1_000;
}

function toNumber(value: unknown): number | undefined {
  if (typeof value === "number")
    return Number.isFinite(value) && value >= 0 ? value : undefined;
  if (typeof value !== "string") return undefined;
  const milliseconds = parseTime(value);
  return milliseconds === undefined ? undefined : milliseconds / 1_000;
}

function attribute(tag: string, name: string): string | undefined {
  const match = new RegExp(
    `\\s(?:[\\w-]+:)?${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`,
    "u",
  ).exec(tag);
  return match?.[1] ?? match?.[2];
}

function localName(name: string): string {
  return name.slice(name.indexOf(":") + 1).toLowerCase();
}

function collapse(text: string): string {
  return text.replace(/\s+/gu, " ").trim();
}

function decodeEntities(text: string): string {
  return text.replace(
    /&(?:#x([\da-f]+)|#(\d+)|(amp|lt|gt|quot|apos));/giu,
    (entity, hex?: string, decimal?: string, named?: string) => {
      if (named !== undefined)
        return (
          { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" }[
            named.toLowerCase()
          ] ?? entity
        );
      const code = Number.parseInt(hex ?? decimal ?? "", hex ? 16 : 10);
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : entity;
    },
  );
}
