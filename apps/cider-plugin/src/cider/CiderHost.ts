import { isRecord } from "./lyrics/LyricsSource";

/**
 * Undocumented Cider 4 renderer surface. Cider 4 removed MusicKit.js, so the
 * player store and the host lyric client replace every MusicKit read. Nothing
 * here mutates host state, and callers must treat each member as optional.
 */
export interface CiderPlayerStore extends Record<string, unknown> {
  $subscribe(
    callback: () => void,
    options?: { detached?: boolean; flush?: "pre" | "post" | "sync" },
  ): (() => void) | undefined;
}

export interface CiderMediaItem {
  id?: unknown;
  attributes?: Record<string, unknown>;
}

export interface CiderLyricsHost {
  /** Resolves the lyrics Cider itself displays, community lyrics included. */
  getLyrics?(request: { id: string; type: string }): Promise<unknown>;
  /** Performs an Apple Music API read through Cider's signed-in client. */
  request?(path: string): Promise<unknown>;
}

export function findPlayerStore(root: unknown): CiderPlayerStore | undefined {
  const system = read(root, "__PLUGINSYS__");
  const store = read(read(system, "Stores"), "appleMusicStore");
  return isRecord(store) && typeof store.$subscribe === "function"
    ? (store as CiderPlayerStore)
    : undefined;
}

export function findLyricsHost(root: unknown): CiderLyricsHost | undefined {
  const app = read(root, "CiderApp");
  const lyrics = read(app, "lyrics");
  const getLyrics = read(lyrics, "getLyrics");
  const v3 = read(app, "v3");
  const host: CiderLyricsHost = {};
  if (typeof getLyrics === "function") {
    host.getLyrics = async (request) => getLyrics.call(lyrics, request);
  }
  if (typeof v3 === "function") {
    host.request = async (path) =>
      v3.call(app, path, {}, { throwOnHTTPError: true });
  }
  return host.getLyrics === undefined && host.request === undefined
    ? undefined
    : host;
}

export function nowPlayingItem(
  store: CiderPlayerStore,
): CiderMediaItem | undefined {
  const item = read(store, "nowPlayingItem");
  return isRecord(item) ? (item as CiderMediaItem) : undefined;
}

export function storePositionMs(store: CiderPlayerStore): number | undefined {
  const seconds = read(store, "currentTime");
  return typeof seconds === "number" && Number.isFinite(seconds) && seconds >= 0
    ? Math.round(seconds * 1_000)
    : undefined;
}

export function storeIsPlaying(store: CiderPlayerStore): boolean {
  const state = read(store, "state");
  if (state === "playing") return true;
  if (state === "paused" || state === "stopped") return false;
  return read(store, "isPlaying") === true;
}

/** Reads one host property without letting a throwing getter escape. */
export function read(value: unknown, key: string): unknown {
  if (
    (typeof value !== "object" && typeof value !== "function") ||
    value === null
  )
    return undefined;
  try {
    return (value as Record<string, unknown>)[key];
  } catch {
    return undefined;
  }
}
