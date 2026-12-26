function displayResult(state, configuration, connectionState, ciderConnected) {
    var lyric = lyricText(state, configuration)
    if (lyric)
        return { text: lyric, isLyric: true }
    if (state && state.track) {
        var track = trackText(state, configuration)
        if (track)
            return { text: track, isLyric: false }
    }
    return { text: status(state, configuration, connectionState, ciderConnected).title, isLyric: false }
}

/** Returns the line to show, or an empty string when no lyric applies. */
function lyricText(state, configuration) {
    if (!state || state.playbackStatus === "stopped" || !state.currentLine || !state.currentLine.text)
        return ""
    if (state.playbackStatus === "paused" && configuration.pausedBehavior === "track-fallback")
        return ""
    // A stale line belongs to an earlier moment or an earlier song.
    if (state.playbackStatus === "playing" && (state.stale || state.lyricsPanelOpen === false))
        return ""
    // The song title is more useful than a note symbol before the first line.
    if (state.currentLine.isInstrumental && !state.previousLine && configuration.showTrackFallback && state.track)
        return ""
    return state.currentLine.text
}

/** Explains why no lyric is shown and, where possible, what to do about it. */
function status(state, configuration, connectionState, ciderConnected) {
    if (state && state.track && state.playbackStatus !== "stopped") {
        if (state.playbackStatus === "playing" && state.lyricsPanelOpen === false)
            return result("view-media-lyrics", i18n("Open the Lyrics Panel in Cider"), i18n("This Cider version shares lyrics only while the panel is open."))
        if (state.trackHasLyrics === false)
            return result("view-media-lyrics", configuration.noLyricsText || i18n("Lyrics unavailable"), "")
        if (state.lyricsKind === "instrumental")
            return result("view-media-lyrics", configuration.instrumentalText || i18n("Instrumental"), "")
        // Cider does not always say whether a song has lyrics. The state is stale
        // until the lookup ends, so this one ended without finding any.
        if (state.lyricsKind === "unavailable" && state.sourceKind === "none" && !state.stale)
            return result("view-media-lyrics", configuration.noLyricsText || i18n("Lyrics unavailable"), "")
        if (state.playbackStatus === "playing")
            return result("view-media-lyrics", "…", "")
        if (state.lyricsKind === "unsynced" || state.lyricsKind === "unavailable")
            return result("view-media-lyrics", configuration.noLyricsText || i18n("Lyrics unavailable"), "")
        return result("media-playback-paused", i18n("Paused"), "")
    }
    if (connectionState === "incompatible")
        return result("dialog-warning", i18n("KLyric needs an update"), i18n("The widget and the bridge use different protocol versions."))
    if (connectionState !== "connected")
        return result("network-disconnect", i18n("KLyric bridge unavailable"), i18n("Start it with: systemctl --user start klyric-bridge"))
    if (state || ciderConnected)
        return result("media-playback-stopped", i18n("No Song Playing"), i18n("Play something in Cider to see its lyrics here."))
    return result("media-playback-stopped", i18n("Cider Is Not Running"), i18n("Open Cider and enable the KLyric plugin."))
}

function result(icon, title, explanation) {
    return { icon: icon, title: title, explanation: explanation }
}

/** Accepts only Apple's artwork CDN, so a state cannot point elsewhere. */
function artworkSource(state, configuration, size) {
    var url = state && state.track && configuration.showArtwork ? state.track.artworkUrl : ""
    if (!url || !/^https:\/\/[a-z0-9-]+(\.[a-z0-9-]+)*\.mzstatic\.com\//.test(url))
        return ""
    return url.replace("{w}", size).replace("{h}", size).replace("{c}", "bb").replace("{f}", "jpg")
}

/** Splits the time a long line has into a pause and a complete pass. */
function panTiming(distance, availableMs) {
    var natural = Math.round(distance * 16)
    if (availableMs <= 0)
        return { lead: 1500, travel: natural }
    var lead = Math.min(700, Math.round(availableMs * 0.2))
    var tail = Math.min(600, Math.round(availableMs * 0.2))
    return { lead: lead, travel: Math.min(natural, availableMs - lead - tail) }
}

function timeText(milliseconds) {
    var seconds = Math.floor(Math.max(0, milliseconds) / 1000)
    var rest = seconds % 60
    return Math.floor(seconds / 60) + ":" + (rest < 10 ? "0" : "") + rest
}

function fallbackText(state, configuration, connectionState, ciderConnected) {
    return displayResult(state, configuration, connectionState, ciderConnected).text
}

function trackText(state, configuration) {
    if (!state || !configuration.showTrackFallback || !state.track)
        return ""
    if (state.track.title && state.track.artist)
        return state.track.title + " — " + state.track.artist
    return state.track.title || state.track.artist || ""
}
