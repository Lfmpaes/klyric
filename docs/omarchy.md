# Omarchy widget

`apps/omarchy/plugin` is a plugin for the Omarchy 4 shell, which draws the bar with
Quickshell. The installer copies it to `~/.config/omarchy/plugins/`. It works only
inside that shell, not in Waybar or in a Quickshell configuration of your own.

## Use

```bash
omarchy plugin enable dev.luizpaes.klyric
```

The widget goes to the left section, after the workspaces. Drag it along the bar to
move it, or name a section:

```bash
omarchy bar move dev.luizpaes.klyric --section right
```

- While a song plays, the bar shows its current line. A paused line is dimmed.
- With nothing playing, the widget leaves the bar, like Omarchy's media widget.
- If the bridge is down, only a dimmed icon stays. Click it to read why.
- A click opens the lines around the current one and the song progress.
- A bar on the left or right edge shows only the icon.
- With Omarchy animations off, which is the default without a GPU, long lines do not
  scroll. The popup shows the current line in full.

To open the popup from a key binding, run
`omarchy-shell shell toggle dev.luizpaes.klyric`.

## Options

Set an option with `omarchy bar set`, for example:

```bash
omarchy bar set dev.luizpaes.klyric maxWidth 480 --json
```

| Option | Default | Effect |
|---|---|---|
| `maxWidth` | `360` | Widest the lyric gets, before the theme's scale |
| `showArtwork` | `true` | Load the album cover from Apple's CDN when the popup opens |
| `showTrackFallback` | `true` | Show the song title when there is no lyric |
| `scrollLongLines` | `true` | Scroll lines that do not fit |
| `hideWhenIdle` | `true` | Leave the bar while nothing plays |

## Design

- `Service.qml` holds one connection to the bridge's [local socket](bridge.md#local-socket)
  for all monitors. Omarchy does not install Qt WebSockets, and the socket avoids a
  helper process.
- `BarWidget.qml`, `LyricLine.qml`, and `LyricsPopup.qml` take every color, font,
  size, and duration from `qs.Commons`, and the popup from `qs.Ui`. A theme change
  therefore applies at once, and `omarchy toggle animations` is respected.
- The widget grows to the widest line of the song so far, so its neighbors do not
  move with every line.
- `js/` holds copies of the Plasma widget's helpers, because Omarchy rejects
  symbolic links in plugins. A test keeps them identical.
- `i18n/` holds one catalog per language, keyed by the English text.
