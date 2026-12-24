/** Sanitized Cider 4 player store and lyric client; contains no real lyrics. */
export const sampleTtml = `<tt xmlns="http://www.w3.org/ns/ttml" xmlns:itunes="http://music.apple.com/lyric-ttml-internal" xmlns:ttm="http://www.w3.org/ns/ttml#metadata" itunes:timing="Word">
<head><metadata><ttm:agent type="person" xml:id="v1"/><iTunesMetadata><translations><translation><text for="L1">ignored</text></translation></translations></iTunesMetadata></metadata></head>
<body dur="1:00.000"><div begin="8.000" end="40.000">
<p begin="8.000" end="10.500" itunes:key="L1" ttm:agent="v1"><span begin="8.000" end="9.000">Fix</span><span begin="9.000" end="9.400">ture</span> <span begin="9.500" end="10.500">one</span> <span ttm:role="x-bg" begin="9.900" end="10.500"><span begin="9.900" end="10.500">(echo)</span></span></p>
<p begin="11.000" end="14.000" itunes:key="L2">Fixture &amp; two</p>
<p begin="1:02.500" end="1:05.000" itunes:key="L3">Fixture&#x20;three</p>
</div></body></tt>`;

export function createCider4Host(lyrics: () => Promise<unknown>) {
  const listeners = new Set<() => void>();
  const requests: unknown[] = [];
  const store: Record<string, unknown> = {
    state: "playing",
    isPlaying: true,
    currentTime: 0,
    nowPlayingItem: track("1001"),
    $subscribe(callback: () => void) {
      listeners.add(callback);
      return () => listeners.delete(callback);
    },
  };
  const root = {
    __PLUGINSYS__: { Stores: { appleMusicStore: store } },
    CiderApp: {
      lyrics: {
        async getLyrics(request: unknown) {
          requests.push(request);
          return lyrics();
        },
      },
    },
  };
  return {
    root,
    store,
    listeners,
    requests,
    set(values: Record<string, unknown>) {
      Object.assign(store, values);
      for (const listener of listeners) listener();
    },
  };
}

export function track(id: string) {
  return {
    id,
    attributes: {
      name: `Fixture ${id}`,
      artistName: "Fixture artist",
      durationInMillis: 70_000,
      hasLyrics: true,
      hasTimeSyncedLyrics: true,
    },
  };
}
