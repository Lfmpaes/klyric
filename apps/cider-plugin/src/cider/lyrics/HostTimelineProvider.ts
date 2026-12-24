import {
  type CiderLyricsHost,
  type CiderMediaItem,
  type CiderPlayerStore,
  nowPlayingItem,
  read,
  storeIsPlaying,
  storePositionMs,
} from "../CiderHost";
import { finiteNumber, type RawLyricLine } from "./LyricsSource";
import type { TimelineProvider } from "./TimelineLyricsSource";
import { readTimedLines } from "./timedLyrics";

const LOOKUP_TIMEOUT_MS = 8_000;
const MAX_INTERPOLATION_MS = 1_500;
const DISCONTINUITY_MS = 750;

interface LoadedLyrics {
  trackId: string;
  lines: readonly RawLyricLine[];
}

export interface HostTimelineOptions {
  now?: () => number;
  lookupTimeoutMs?: number;
}

/**
 * Cider 4 timeline: complete timed lyrics come from Cider's own lyric client
 * and the position from its player store, so the Lyrics view can stay closed.
 * Only the current track's lines are retained, and only in memory.
 */
export class HostTimelineProvider implements TimelineProvider {
  private readonly now: () => number;
  private readonly lookupTimeoutMs: number;
  private loaded: LoadedLyrics | undefined;
  private sample = { positionMs: 0, at: 0, playing: false };

  public constructor(
    private readonly store: CiderPlayerStore,
    private readonly host: CiderLyricsHost,
    options: HostTimelineOptions = {},
  ) {
    this.now = options.now ?? (() => performance.now());
    this.lookupTimeoutMs = options.lookupTimeoutMs ?? LOOKUP_TIMEOUT_MS;
  }

  public async prepare(): Promise<void> {
    const item = nowPlayingItem(this.store);
    const trackId = itemId(item);
    if (item === undefined || trackId === undefined) return;
    if (this.loaded?.trackId === trackId) return;
    this.loaded = undefined;
    const lookup = await this.lookup(item, trackId);
    // A failed lookup is not cached, so a later retry can still succeed.
    if (lookup.lines.length === 0 && lookup.failed) return;
    if (itemId(nowPlayingItem(this.store)) !== trackId) return;
    this.loaded = { trackId, lines: lookup.lines };
  }

  public getLines(): readonly RawLyricLine[] {
    return this.loaded !== undefined &&
      this.loaded.trackId === this.getTrackId()
      ? this.loaded.lines
      : [];
  }

  public getTrackId(): string | undefined {
    return itemId(nowPlayingItem(this.store));
  }

  /** Cider reports time in coarse steps; interpolate between two reports. */
  public getPositionMs(): number {
    const now = this.now();
    const positionMs = storePositionMs(this.store) ?? 0;
    const playing = storeIsPlaying(this.store);
    if (
      positionMs !== this.sample.positionMs ||
      playing !== this.sample.playing
    )
      this.sample = { positionMs, at: now, playing };
    return playing
      ? positionMs + Math.min(now - this.sample.at, MAX_INTERPOLATION_MS)
      : positionMs;
  }

  public isPlaying(): boolean {
    return storeIsPlaying(this.store);
  }

  /** Reports only seeks, pauses, and track changes, not every time update. */
  public subscribe(callback: () => void): () => void {
    let expected = this.getPositionMs();
    let expectedAt = this.now();
    let playing = this.isPlaying();
    let trackId = this.getTrackId();
    const cleanup = this.store.$subscribe(
      () => {
        const now = this.now();
        const position = this.getPositionMs();
        const nextPlaying = this.isPlaying();
        const nextTrackId = this.getTrackId();
        const elapsed = playing ? now - expectedAt : 0;
        const changed =
          nextPlaying !== playing ||
          nextTrackId !== trackId ||
          Math.abs(position - (expected + elapsed)) > DISCONTINUITY_MS;
        expected = position;
        expectedAt = now;
        playing = nextPlaying;
        trackId = nextTrackId;
        if (changed) callback();
      },
      { detached: true, flush: "sync" },
    );
    return () => cleanup?.();
  }

  private async lookup(
    item: CiderMediaItem,
    trackId: string,
  ): Promise<{ lines: RawLyricLine[]; failed: boolean }> {
    const durationMs = finiteNumber(item.attributes?.durationInMillis);
    const catalogId = catalogIdOf(item, trackId);
    const { getLyrics, request } = this.host;
    const attempts: (() => Promise<unknown>)[] = [];
    if (getLyrics !== undefined)
      attempts.push(() =>
        getLyrics({
          id: trackId,
          type: trackId.startsWith("i.") ? "library-songs" : "songs",
        }),
      );
    if (request !== undefined && catalogId !== undefined)
      attempts.push(() =>
        request(`/v1/catalog/$STOREFRONT/songs/${catalogId}/lyrics`),
      );
    let failed = false;
    for (const attempt of attempts) {
      try {
        const lines = readTimedLines(
          await withTimeout(attempt(), this.lookupTimeoutMs),
          durationMs,
        );
        if (lines.length > 0) return { lines, failed: false };
      } catch (error) {
        if (!isNotFound(error)) failed = true;
      }
    }
    return { lines: [], failed };
  }
}

function itemId(item: CiderMediaItem | undefined): string | undefined {
  const id = item?.id;
  if (typeof id === "number") return String(id);
  return typeof id === "string" && id.trim() !== "" ? id.trim() : undefined;
}

function catalogIdOf(
  item: CiderMediaItem,
  trackId: string,
): string | undefined {
  const playParams = item.attributes?.playParams;
  for (const candidate of [
    read(playParams, "catalogId"),
    trackId,
    read(playParams, "id"),
  ]) {
    const id = String(candidate ?? "");
    if (/^\d+$/u.test(id)) return id;
  }
  return undefined;
}

function isNotFound(error: unknown): boolean {
  return (
    read(error, "status") === 404 ||
    read(read(error, "response"), "status") === 404
  );
}

async function withTimeout<T>(
  operation: Promise<T>,
  delayMs: number,
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      operation,
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(new Error("Lyric lookup timed out")),
          delayMs,
        );
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}
