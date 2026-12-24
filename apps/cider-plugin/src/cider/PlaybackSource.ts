import type { PlaybackStatus, TrackIdentity } from "@klyric/protocol";
import {
  type CiderPlayerStore,
  findLyricsHost,
  findPlayerStore,
  nowPlayingItem,
  read,
  storeIsPlaying,
  storePositionMs,
} from "./CiderHost";

const STORE_POLL_MS = 1_000;
const POSITION_REPORT_MS = 1_000;
const POSITION_JUMP_MS = 750;

export interface PlaybackSnapshot {
  status: PlaybackStatus;
  track: TrackIdentity | null;
  positionMs?: number;
  trackHasLyrics?: boolean;
  lyricsPanelOpen?: boolean;
}

export interface PlaybackSourceContext {
  signal: AbortSignal;
  onSnapshot(snapshot: PlaybackSnapshot): void;
  onError(error: Error): void;
}

export interface PlaybackObserver {
  start(context: PlaybackSourceContext): void;
  stop(): void;
}

interface MusicKitItem {
  id?: unknown;
  attributes?: Record<string, unknown>;
}

interface MusicKitInstance {
  currentPlaybackTime?: unknown;
  isPlaying?: unknown;
  nowPlayingItem?: MusicKitItem | null;
  playbackState?: unknown;
}

interface MusicKitApi {
  getInstance?: () => MusicKitInstance;
}

export interface PlaybackEnvironment {
  document: Document;
  getMusicKit(): MusicKitApi | undefined;
  createObserver(callback: MutationCallback): MutationObserver;
  /** Cider 4 player store; absent on hosts that still ship MusicKit.js. */
  getPlayerStore?(): CiderPlayerStore | undefined;
  /** Whether lyrics can be loaded without Cider's Lyrics view. */
  hasLyricsClient?(): boolean;
  now?(): number;
  setInterval?(
    callback: () => void,
    delayMs: number,
  ): ReturnType<typeof setInterval>;
  clearInterval?(timer: ReturnType<typeof setInterval>): void;
}

function browserEnvironment(): PlaybackEnvironment {
  return {
    document,
    getMusicKit: () =>
      (globalThis as Record<string, unknown>).MusicKit as
        | MusicKitApi
        | undefined,
    createObserver: (callback) => new MutationObserver(callback),
    getPlayerStore: () => findPlayerStore(globalThis),
    hasLyricsClient: () => findLyricsHost(globalThis) !== undefined,
    now: () => performance.now(),
    setInterval: (callback, delayMs) => setInterval(callback, delayMs),
    clearInterval: (timer) => clearInterval(timer),
  };
}

/**
 * Normalizes Cider 4's player store or, on older hosts, the MusicKit surface
 * and the guarded renderer audio element. The audio element is used only for event delivery and position
 * fallback; no host state is mutated.
 */
export class PlaybackSource implements PlaybackObserver {
  private audio: HTMLAudioElement | null = null;
  private cleanup: (() => void) | undefined;
  private observer: MutationObserver | undefined;
  private lastIdentity: string | undefined;
  private storeCleanup: (() => void) | undefined;

  public constructor(
    private readonly environment: PlaybackEnvironment = browserEnvironment(),
  ) {}

  public start(context: PlaybackSourceContext): void {
    this.stop();
    const emit = () => {
      try {
        const snapshot = this.read();
        const identity = JSON.stringify(snapshot);
        if (identity === this.lastIdentity) return;
        this.lastIdentity = identity;
        context.onSnapshot(snapshot);
      } catch (error) {
        context.onError(
          error instanceof Error ? error : new Error("Playback read failed"),
        );
      }
    };
    const attachAudio = () => {
      const next = this.environment.document.querySelector("audio");
      if (next === this.audio) return;
      this.cleanup?.();
      this.audio = next;
      if (next === null) return;
      const events = [
        "canplay",
        "durationchange",
        "emptied",
        "ended",
        "loadedmetadata",
        "pause",
        "play",
        "playing",
        "ratechange",
        "seeked",
        "seeking",
        "timeupdate",
      ] as const;
      for (const event of events) next.addEventListener(event, emit);
      this.cleanup = () => {
        for (const event of events) next.removeEventListener(event, emit);
      };
      emit();
    };

    context.signal.addEventListener("abort", () => this.stop(), { once: true });
    if (this.attachStore(context)) return;

    this.observer = this.environment.createObserver(() => {
      // The player store can appear after plugins load.
      if (this.attachStore(context)) return;
      attachAudio();
      emit();
    });
    this.observer.observe(this.environment.document.documentElement, {
      childList: true,
      subtree: true,
    });
    attachAudio();
    emit();
  }

  public stop(): void {
    this.storeCleanup?.();
    this.storeCleanup = undefined;
    this.cleanup?.();
    this.cleanup = undefined;
    this.audio = null;
    this.observer?.disconnect();
    this.observer = undefined;
    this.lastIdentity = undefined;
  }

  private attachStore(context: PlaybackSourceContext): boolean {
    const store = this.environment.getPlayerStore?.();
    if (store === undefined) return false;
    this.stop();
    const now = this.environment.now ?? (() => performance.now());
    let queued = false;
    let stopped = false;
    let identity: string | undefined;
    let reported = { positionMs: 0, at: 0, playing: false };
    const emit = () => {
      queued = false;
      if (stopped) return;
      try {
        const snapshot = this.readStore(store);
        const { positionMs = 0, ...rest } = snapshot;
        const nextIdentity = JSON.stringify(rest);
        const at = now();
        const elapsed = reported.playing ? at - reported.at : 0;
        const drift = Math.abs(positionMs - (reported.positionMs + elapsed));
        const due = reported.playing && elapsed >= POSITION_REPORT_MS;
        // The store can change many times per second. Report transitions and
        // seeks at once, and ordinary progress about once per second.
        if (nextIdentity === identity && drift < POSITION_JUMP_MS && !due)
          return;
        identity = nextIdentity;
        reported = { positionMs, at, playing: snapshot.status === "playing" };
        context.onSnapshot(snapshot);
      } catch (error) {
        context.onError(
          error instanceof Error ? error : new Error("Playback read failed"),
        );
      }
    };
    const schedule = () => {
      if (queued || stopped) return;
      queued = true;
      queueMicrotask(emit);
    };
    const unsubscribe = store.$subscribe(schedule, {
      detached: true,
      flush: "sync",
    });
    // Queue edits can replace the current item without a store notification.
    const timer = this.environment.setInterval?.(emit, STORE_POLL_MS);
    this.storeCleanup = () => {
      stopped = true;
      unsubscribe?.();
      if (timer !== undefined) this.environment.clearInterval?.(timer);
    };
    emit();
    return true;
  }

  private readStore(store: CiderPlayerStore): PlaybackSnapshot {
    const item = nowPlayingItem(store);
    const track = normalizeTrack(item);
    const snapshot: PlaybackSnapshot = {
      status: storeStatus(store, track),
      track,
    };
    const timeSynced = item?.attributes?.hasTimeSyncedLyrics;
    const trackHasLyrics =
      typeof timeSynced === "boolean"
        ? timeSynced
        : trackLyricsAvailability(item);
    if (trackHasLyrics !== undefined) snapshot.trackHasLyrics = trackHasLyrics;
    // The panel only matters when the rendered lyrics are the sole source.
    if (this.environment.hasLyricsClient?.() !== true)
      snapshot.lyricsPanelOpen =
        this.environment.document.querySelector(".lyric-view-content") !== null;
    const positionMs = storePositionMs(store);
    if (positionMs !== undefined) snapshot.positionMs = positionMs;
    return snapshot;
  }

  private read(): PlaybackSnapshot {
    let music: MusicKitInstance | undefined;
    try {
      music = this.environment.getMusicKit()?.getInstance?.();
    } catch {
      music = undefined;
    }
    const track = normalizeTrack(music?.nowPlayingItem);
    const positionSeconds = finiteNumber(music?.currentPlaybackTime);
    const audioPosition = finiteNumber(this.audio?.currentTime);
    const position = positionSeconds ?? audioPosition;
    const snapshot: PlaybackSnapshot = {
      status: normalizeStatus(music, this.audio, track),
      track,
    };
    const trackHasLyrics = trackLyricsAvailability(music?.nowPlayingItem);
    if (trackHasLyrics !== undefined) snapshot.trackHasLyrics = trackHasLyrics;
    snapshot.lyricsPanelOpen =
      this.environment.document.querySelector(".lyric-view-content") !== null;
    if (position !== undefined && position >= 0) {
      snapshot.positionMs = Math.round(position * 1_000);
    }
    return snapshot;
  }
}

export function normalizeTrack(
  item: MusicKitItem | null | undefined,
): TrackIdentity | null {
  if (item === undefined || item === null) return null;
  const attributes = item.attributes ?? {};
  const track: TrackIdentity = {};
  const id =
    text(typeof item.id === "number" ? String(item.id) : item.id) ??
    text(attributes.playParamsId);
  const title = text(attributes.name) ?? text(attributes.title);
  const artist = text(attributes.artistName) ?? text(attributes.artist);
  const album = text(attributes.albumName) ?? text(attributes.album);
  const duration =
    finiteNumber(attributes.durationInMillis) ??
    finiteNumber(attributes.durationMs);
  const artwork = artworkUrl(attributes.artwork);
  if (id !== undefined) track.id = id;
  if (title !== undefined) track.title = title;
  if (artist !== undefined) track.artist = artist;
  if (album !== undefined) track.album = album;
  if (duration !== undefined && duration >= 0)
    track.durationMs = Math.round(duration);
  if (artwork !== undefined) track.artworkUrl = artwork;
  return Object.keys(track).length > 0 ? track : null;
}

export function trackLyricsAvailability(
  item: MusicKitItem | null | undefined,
): boolean | undefined {
  if (item === undefined || item === null) return undefined;
  const attributes = item.attributes ?? {};
  for (const key of ["hasLyrics", "hasTimeSyncedLyrics"] as const) {
    if (typeof attributes[key] === "boolean") return attributes[key];
  }
  return undefined;
}

function storeStatus(
  store: CiderPlayerStore,
  track: TrackIdentity | null,
): PlaybackStatus {
  if (track === null) return "stopped";
  if (storeIsPlaying(store)) return "playing";
  const state = read(store, "state");
  if (state === "loading" || state === "buffering") return "loading";
  return state === "stopped" ? "stopped" : "paused";
}

function normalizeStatus(
  music: MusicKitInstance | undefined,
  audio: HTMLAudioElement | null,
  track: TrackIdentity | null,
): PlaybackStatus {
  if (audio?.ended === true) return "stopped";
  if (audio?.paused === false || music?.isPlaying === true) return "playing";
  const state =
    typeof music?.playbackState === "string"
      ? music.playbackState.toLowerCase()
      : "";
  if (state.includes("load") || state.includes("buffer")) return "loading";
  if (state.includes("stop")) return "stopped";
  if (
    audio !== null ||
    track !== null ||
    music?.isPlaying === false ||
    state.includes("pause")
  ) {
    return "paused";
  }
  return "stopped";
}

function artworkUrl(value: unknown): string | undefined {
  if (typeof value === "string") return text(value);
  if (typeof value !== "object" || value === null) return undefined;
  const url = (value as Record<string, unknown>).url;
  return typeof url === "string" ? text(url) : undefined;
}

function text(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() !== ""
    ? value.trim()
    : undefined;
}

function finiteNumber(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value)
    ? value
    : undefined;
}
