# KLyric v0.3.0

This release brings KLyric to Omarchy.

## Added

- A widget for the Omarchy 4 bar, with a popup for the lines around the current one.
  It follows the current theme, font, and bar position, in English and Brazilian
  Portuguese.
- The installer, `klyric update`, and `klyric uninstall` work on Omarchy.
- The bridge serves its state on a local socket that only your user can read.

## Fixed

- On every desktop, the lyric of a paused song comes back by itself after the bridge
  was down for a few seconds. The Cider plugin never retried a failed update.
- The popup now says "Lyrics unavailable" instead of staying at "…" for songs that Cider
  does not mark as having no lyrics, such as some opened from a link.
- The Plasma widget no longer keeps saying "KLyric bridge unavailable" after the bridge
  comes back while nothing plays.
- The last song no longer stays on the widget after Cider closes.

The Plasma widget otherwise works as before.

## Install or upgrade

```bash
curl -fsSL https://klyric.luizpaes.dev/install.sh | bash
```

On Omarchy, then add the widget to the bar:

```bash
omarchy plugin enable dev.luizpaes.klyric
```

## Limitations

- KLyric reads undocumented Cider interfaces, so a Cider update can break it.
- Cider 3.1.8 still requires an open Lyrics view.
- On Hyprland, KLyric supports only the Omarchy shell.
- The bridge is local-only, and the installer requires Bun 1.3.14 or later.

## Integrity and license

Verify `SHA256SUMS` before installation. KLyric is licensed under the MIT
License; every bundled extension includes a copy of `LICENSE`.
