import type { SourcePreference } from "../../settings/PluginSettings";
import { findLyricsHost, findPlayerStore, hasHostLyrics } from "../CiderHost";
import { DomLyricsSource } from "./DomLyricsSource";
import { HostTimelineProvider } from "./HostTimelineProvider";
import { InternalStoreLyricsSource } from "./InternalStoreLyricsSource";
import type { LyricsSource } from "./LyricsSource";
import {
  PublicApiLyricsSource,
  type PublicLyricsApi,
} from "./PublicApiLyricsSource";
import {
  TimelineLyricsSource,
  type TimelineProvider,
} from "./TimelineLyricsSource";

/** Builds only capability-gated adapters in the documented priority. */
export function createLyricsSources(
  root: unknown,
  documentRoot: Document,
  preference: SourcePreference = "auto",
): readonly LyricsSource[] {
  const sources: LyricsSource[] = [
    new PublicApiLyricsSource(findPublicLyricsApi(root)),
    new InternalStoreLyricsSource(root),
  ];
  const timeline = findTimelineProvider(root);
  if (timeline !== undefined) sources.push(new TimelineLyricsSource(timeline));
  // Cider 4 keeps an empty, hidden lyric container and marks no active line,
  // so its markup would only shadow the retry of a failed lyric lookup.
  if (!hasHostLyrics(root)) sources.push(new DomLyricsSource(documentRoot));
  return preference === "auto"
    ? sources
    : sources.filter((source) => source.kind === preference);
}

function findPublicLyricsApi(root: unknown): PublicLyricsApi | undefined {
  if (!isRecord(root)) return undefined;
  const pluginKit = isRecord(root.PluginKit) ? root.PluginKit : undefined;
  const candidate = pluginKit?.lyrics;
  return isPublicLyricsApi(candidate) ? candidate : undefined;
}

function findTimelineProvider(root: unknown): TimelineProvider | undefined {
  if (!isRecord(root)) return undefined;
  const pluginKit = isRecord(root.PluginKit) ? root.PluginKit : undefined;
  const candidate = pluginKit?.lyricsTimeline;
  if (isTimelineProvider(candidate)) return candidate;
  const store = findPlayerStore(root);
  const host = findLyricsHost(root);
  return store !== undefined && host !== undefined
    ? new HostTimelineProvider(store, host)
    : undefined;
}

function isPublicLyricsApi(value: unknown): value is PublicLyricsApi {
  return isRecord(value) && typeof value.getLyrics === "function";
}

function isTimelineProvider(value: unknown): value is TimelineProvider {
  return (
    isRecord(value) &&
    typeof value.getLines === "function" &&
    typeof value.getPositionMs === "function" &&
    typeof value.isPlaying === "function" &&
    typeof value.subscribe === "function"
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
