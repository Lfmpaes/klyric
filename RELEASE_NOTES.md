# KLyric v0.2.0

This release makes KLyric work with Cider 4 and redesigns the widget.

## Highlights

- Cider 4 support. Lyrics no longer need Cider's Lyrics view to be open.
- The installer uses Cider 4's plugin folder.
- KLyric asks for the bridge token inside Cider when it is missing or rejected.
- New panel layout with album artwork, sliding line changes, and scrolling from
  start to end for lines that do not fit.
- New popup with the song, the previous, current, and next lines, and progress.
- Reorganized widget settings.
- Opening the popup no longer clears the current line.
- `klyric update` can install a version newer than itself.

## Upgrade notes

- Upgrade from v0.1.x with the install command in `README.md`. The `klyric update`
  command of those versions cannot install a newer release.
- Enable KLyric again in Cider's plugin settings after moving to Cider 4.
- The widget loads cover art from Apple's image CDN. **Show album artwork** turns
  this off.

## Limitations

- KLyric reads undocumented Cider interfaces, so a Cider update can break it.
- Cider 3.1.8 still requires an open Lyrics view.
- The bridge is local-only, and the installer requires Bun 1.3.14 or later.

## Integrity and license

Verify `SHA256SUMS` before installation. KLyric is licensed under the MIT
License; every bundled extension includes a copy of `LICENSE`.
