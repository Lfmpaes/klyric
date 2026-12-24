import { describe, expect, test } from "bun:test";
import type { KLyricState } from "@klyric/protocol";
import { KLyricPlugin } from "../src/application/KLyricPlugin";
import { inspectCiderCapabilities } from "../src/cider/CiderCapabilities";
import {
  type CiderPlayerStore,
  findLyricsHost,
  findPlayerStore,
} from "../src/cider/CiderHost";
import { HostTimelineProvider } from "../src/cider/lyrics/HostTimelineProvider";
import { parseTtml, readTimedLines } from "../src/cider/lyrics/timedLyrics";
import {
  type PlaybackEnvironment,
  type PlaybackSnapshot,
  PlaybackSource,
} from "../src/cider/PlaybackSource";
import { requestPublisherToken } from "../src/cider/TokenPrompt";
import {
  DEFAULT_PLUGIN_SETTINGS,
  PluginSettingsStore,
} from "../src/settings/PluginSettings";
import { createCider4Host, sampleTtml, track } from "./fixtures/cider-4-host";

const emptyDocument = {
  querySelector: () => null,
  documentElement: null,
} as unknown as Document;

function environment(root: unknown, now = () => 0): PlaybackEnvironment {
  return {
    document: emptyDocument,
    getMusicKit: () => undefined,
    createObserver: () => {
      throw new Error("The legacy observer must stay unused on Cider 4");
    },
    getPlayerStore: () => findPlayerStore(root),
    hasLyricsClient: () => findLyricsHost(root) !== undefined,
    now,
  };
}

function provider(host: ReturnType<typeof createCider4Host>, now = () => 0) {
  const lyricsHost = findLyricsHost(host.root);
  if (lyricsHost === undefined) throw new Error("Missing lyric client");
  return new HostTimelineProvider(host.store as CiderPlayerStore, lyricsHost, {
    now,
  });
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 5));

describe("timed lyric parsing", () => {
  test("reads lines, joins syllables, and leaves out background vocals", () => {
    expect(parseTtml(sampleTtml)).toEqual([
      { text: "Fixture one", startTimeMs: 8_000, endTimeMs: 10_500 },
      { text: "Fixture & two", startTimeMs: 11_000, endTimeMs: 14_000 },
      { text: "Fixture three", startTimeMs: 62_500, endTimeMs: 65_000 },
    ]);
  });

  test("marks long intros and breaks as instrumental", () => {
    const lines = readTimedLines({
      data: [{ attributes: { ttml: sampleTtml } }],
    });
    expect(lines.map((line) => line.text)).toEqual([
      "♪",
      "Fixture one",
      "Fixture & two",
      "♪",
      "Fixture three",
    ]);
    expect(lines[3]).toMatchObject({
      startTimeMs: 14_000,
      endTimeMs: 62_500,
      index: 3,
      isInstrumental: true,
    });
  });

  test("infers one time unit per song for line arrays", () => {
    const expected = [1_000, 60_000];
    const starts = (value: unknown) =>
      readTimedLines(value, 70_000)
        .filter((line) => line.isInstrumental !== true)
        .map((line) => line.startTimeMs);
    expect(
      starts([
        { text: "a", start: 1 },
        { text: "b", start: 60 },
      ]),
    ).toEqual(expected);
    expect(
      starts({
        lines: [
          { text: "a", startTime: 1_000 },
          { text: "b", startTime: 60_000 },
        ],
      }),
    ).toEqual(expected);
  });

  test("reads the observed Cider 4.1 line shape", () => {
    const words = [{ start: 1, end: 2, text: "Lead" }];
    const lines = readTimedLines(
      [
        { start: 1, end: 9, text: "Lead line", words, isBackground: false },
        { start: 1.5, end: 2, text: "(echo)", words, isBackground: true },
        { start: 2, end: 4, text: "Duet line", words, isDuet: true },
        { start: 4, end: 5, text: "", words: [], empty: true },
        { start: 12, end: 13, text: "Later line", words },
      ],
      70_000,
    );
    expect(lines.map((line) => [line.text, line.startTimeMs])).toEqual([
      ["Lead line", 1_000],
      ["Duet line", 2_000],
      ["Later line", 12_000],
    ]);
  });

  test("returns nothing for untimed, empty, and malformed values", () => {
    for (const value of [
      null,
      "",
      "<tt",
      "<tt><body><p>untimed</p></body></tt>",
      { lyrics: "plain text" },
      [{ text: "no time" }],
    ])
      expect(readTimedLines(value)).toEqual([]);
  });
});

describe("Cider 4 host", () => {
  test("is detected without MusicKit", () => {
    const host = createCider4Host(async () => sampleTtml);
    expect(inspectCiderCapabilities(host.root)).toMatchObject({
      descriptorId: "cider-4-host",
      capabilities: { playerStore: true, hostLyricsClient: true },
    });
  });

  test("reports transitions at once and progress about once per second", async () => {
    const host = createCider4Host(async () => sampleTtml);
    const snapshots: PlaybackSnapshot[] = [];
    let now = 0;
    const source = new PlaybackSource(environment(host.root, () => now));
    source.start({
      signal: new AbortController().signal,
      onSnapshot: (snapshot) => snapshots.push(snapshot),
      onError: (error) => {
        throw error;
      },
    });
    expect(snapshots).toEqual([
      {
        status: "playing",
        track: {
          id: "1001",
          title: "Fixture 1001",
          artist: "Fixture artist",
          durationMs: 70_000,
        },
        trackHasLyrics: true,
        positionMs: 0,
      },
    ]);
    for (now = 100; now <= 1_000; now += 100) {
      host.set({ currentTime: now / 1_000 });
      await settle();
    }
    expect(snapshots.map((snapshot) => snapshot.positionMs)).toEqual([
      0, 1_000,
    ]);
    host.set({ currentTime: 30 });
    await settle();
    host.set({ state: "paused", isPlaying: false });
    await settle();
    expect(snapshots.at(-2)?.positionMs).toBe(30_000);
    expect(snapshots.at(-1)?.status).toBe("paused");
    source.stop();
    expect(host.listeners.size).toBe(0);
  });

  test("interpolates coarse player time and freezes it while paused", () => {
    const host = createCider4Host(async () => sampleTtml);
    let now = 0;
    const timeline = provider(host, () => now);
    host.set({ currentTime: 5 });
    expect(timeline.getPositionMs()).toBe(5_000);
    now = 400;
    expect(timeline.getPositionMs()).toBe(5_400);
    now = 60_000;
    expect(timeline.getPositionMs()).toBe(6_500);
    host.set({ state: "paused" });
    expect(timeline.getPositionMs()).toBe(5_000);
  });

  test("prefers the exact audio clock unless it belongs to another song", () => {
    const host = createCider4Host(async () => sampleTtml);
    const timeline = provider(host);
    host.set({ currentTime: 5, audioElement: { currentTime: 5.8 } });
    expect(timeline.getPositionMs()).toBe(5_800);
    host.set({ audioElement: { currentTime: 190 } });
    expect(timeline.getPositionMs()).toBe(5_000);
  });

  test("ignores the hidden Cider 4 lyric container", async () => {
    const host = createCider4Host(async () => null);
    const plugin = new KLyricPlugin({
      root: host.root,
      document: {
        ...emptyDocument,
        querySelector: () => ({}),
      } as unknown as Document,
      createPlaybackEnvironment: () => environment(host.root),
      createPublisher: () => ({
        publish: async (state) => {
          expect(state.sourceKind).toBe("none");
        },
        clear: async () => undefined,
      }),
    });
    await plugin.setup();
    await settle();
    expect(host.requests).toHaveLength(1);
    await plugin.teardown();
  });

  test("caches a missing song but retries a failed lookup", async () => {
    let result: () => Promise<unknown> = async () => {
      throw new Error("offline");
    };
    const host = createCider4Host(() => result());
    const timeline = provider(host);
    await timeline.prepare();
    result = async () => null;
    await timeline.prepare();
    await timeline.prepare();
    expect(host.requests).toHaveLength(2);
    result = async () => sampleTtml;
    host.set({ nowPlayingItem: track("i.library") });
    await timeline.prepare();
    expect(host.requests.at(-1)).toEqual({
      id: "i.library",
      type: "library-songs",
    });
    expect(timeline.getLines()).toHaveLength(5);
    host.set({ nowPlayingItem: track("1002") });
    expect(timeline.getLines()).toEqual([]);
  });

  test("a song without lyrics is not reported as stale", async () => {
    const host = createCider4Host(async () => null);
    const states: KLyricState[] = [];
    const plugin = new KLyricPlugin({
      root: host.root,
      document: emptyDocument,
      createPlaybackEnvironment: () => environment(host.root),
      createPublisher: () => ({
        publish: async (state) => void states.push(state),
        clear: async () => undefined,
      }),
    });
    await plugin.setup();
    await settle();
    host.set({ nowPlayingItem: track("1002") });
    await settle();
    expect(states.at(-1)).toMatchObject({
      track: { id: "1002" },
      hasLyrics: false,
      stale: false,
    });
    await plugin.teardown();
  });

  test("keeps sending a paused song so a restarted bridge recovers it", async () => {
    const host = createCider4Host(async () => ({ ttml: sampleTtml }));
    const states: KLyricState[] = [];
    host.set({ currentTime: 12, state: "paused", isPlaying: false });
    const plugin = new KLyricPlugin({
      root: host.root,
      document: emptyDocument,
      createPlaybackEnvironment: () => environment(host.root),
      createPublisher: () => ({
        publish: async (state) => void states.push(state),
        clear: async () => undefined,
      }),
      settingsStore: {
        load: () => ({ ...DEFAULT_PLUGIN_SETTINGS, heartbeatIntervalMs: 20 }),
      } as PluginSettingsStore,
    });
    await plugin.setup();
    await settle();
    const before = states.length;
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(states.length).toBeGreaterThan(before);
    expect(states.at(-1)).toMatchObject({
      playbackStatus: "paused",
      currentLine: { text: "Fixture & two" },
    });
    await plugin.teardown();
  });

  test("publishes synchronized lines with the Lyrics view closed", async () => {
    const host = createCider4Host(async () => ({ ttml: sampleTtml }));
    const states: KLyricState[] = [];
    host.set({ currentTime: 12 });
    const plugin = new KLyricPlugin({
      root: host.root,
      document: emptyDocument,
      createPlaybackEnvironment: () => environment(host.root),
      createPublisher: () => ({
        publish: async (state) => {
          states.push(state);
        },
        clear: async () => undefined,
      }),
    });
    await plugin.setup();
    await settle();
    expect(states.at(-1)).toMatchObject({
      playbackStatus: "playing",
      sourceKind: "timeline",
      lyricsKind: "line-synced",
      currentLine: { text: "Fixture & two" },
      previousLine: { text: "Fixture one" },
      nextLine: { text: "♪" },
      secondPreviousLine: { text: "♪" },
      secondNextLine: { text: "Fixture three" },
    });
    expect(states.at(-1)).not.toHaveProperty("lyricsPanelOpen");

    host.set({ state: "paused", isPlaying: false });
    host.set({ currentTime: 63 });
    await settle();
    expect(states.at(-1)).toMatchObject({
      playbackStatus: "paused",
      stale: false,
      currentLine: { text: "Fixture three" },
    });

    host.set({
      nowPlayingItem: track("1002"),
      currentTime: 9,
      state: "playing",
    });
    await settle();
    expect(states.at(-1)).toMatchObject({
      track: { id: "1002" },
      currentLine: { text: "Fixture one" },
    });
    await plugin.teardown();
    expect(host.listeners.size).toBe(0);
  });
});

test("the token prompt stores only a valid token and asks only when needed", async () => {
  const values = new Map<string, string>();
  const settings = new PluginSettingsStore({
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => void values.set(key, value),
  });
  let prompts = 0;
  let answer: unknown = null;
  const root = {
    __PLUGINSYS__: {
      Dialog: {
        createPrompt: async () => {
          prompts++;
          return answer;
        },
      },
    },
  };
  await requestPublisherToken({}, settings);
  await requestPublisherToken(root, settings);
  answer = "not a token";
  await requestPublisherToken(root, settings);
  expect(settings.load().publisherToken).toBe("");
  answer = ` ${"a".repeat(43)} `;
  await requestPublisherToken(root, settings);
  await requestPublisherToken(root, settings);
  expect(settings.load().publisherToken).toBe("a".repeat(43));
  expect(prompts).toBe(3);
  answer = "b".repeat(43);
  expect(await requestPublisherToken(root, settings, true)).toBe(true);
  expect(settings.load().publisherToken).toBe("b".repeat(43));
});
