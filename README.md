# KLyric

> Synchronized Apple Music lyrics from Cider, right in your KDE Plasma panel or Omarchy bar.

KLyric connects [Cider](https://cider.sh/) to a lightweight widget for KDE Plasma 6
and for [Omarchy](https://omarchy.org/) on Hyprland.
The Cider plugin reads the active synchronized lyric line, a local bridge keeps
only the current state in memory, and the widget renders it in your panel or bar.

## Screenshots

### In the taskbar

The current line follows the song, next to the album cover.

**There Was a Time**, Guns N' Roses

![KLyric in the Plasma taskbar with There Was a Time by Guns N' Roses](docs/screenshots/taskbar-there-was-a-time.png)

**Ritual**, The Warning

![KLyric in the Plasma taskbar with Ritual by The Warning](docs/screenshots/taskbar-ritual.png)

**Dirty Water**, Foo Fighters

![KLyric in the Plasma taskbar with Dirty Water by Foo Fighters](docs/screenshots/taskbar-dirty-water.png)

### Popup

Click the widget to see the lines around the current one.

![KLyric popup open above the Plasma taskbar with Ritual by The Warning](docs/screenshots/desktop-ritual.png)

| There Was a Time | Ritual | Dirty Water |
| :---: | :---: | :---: |
| <img src="docs/screenshots/popup-there-was-a-time.png" alt="KLyric popup with There Was a Time by Guns N' Roses" width="270"> | <img src="docs/screenshots/popup-ritual.png" alt="KLyric popup with Ritual by The Warning" width="270"> | <img src="docs/screenshots/popup-dirty-water.png" alt="KLyric popup with Dirty Water by Foo Fighters" width="270"> |

### Omarchy

The widget uses the current Omarchy theme and changes with it.

![KLyric in the Omarchy bar with its popup open](docs/screenshots/omarchy-popup.png)

## Features

- Active synchronized lyrics in a compact Plasma panel widget.
- Album artwork, smooth line changes, and scrolling for lines that do not fit.
- A compact popup with five lyric lines and the song progress.
- Clear playback, lyric-availability, Cider, and bridge states.
- Recovery across Cider, bridge, Plasma, and session restarts.
- Authenticated loopback-only communication with no lyric persistence.
- Release-based installation plus update, uninstall, version, and help commands.
- Theme-aware horizontal and vertical Plasma 6 layouts with RTL support.

## Requirements

- Linux with KDE Plasma 6 or Omarchy 4
- Cider 4 (Cider 3.1.8 still works while its Lyrics view is open)
- Bun 1.3.14 or newer
- `curl`, `sha256sum`, `tar`, `unzip`, and user systemd, plus `kpackagetool6` on Plasma

On Cider 4, lyrics keep updating with Cider's Lyrics view closed. See
[testing](docs/testing.md) for the validated versions.

## Installation

Install or upgrade the latest GitHub Release:

```bash
curl -fsSL https://klyric.luizpaes.dev/install.sh | bash
```

The installer operates only in
the current user account and does not add the widget to a panel automatically.

## First use

1. Restart Cider, open **Extensions → Plugins**, and enable **KLyric**.
2. Retrieve the local publisher token in a private terminal:

   ```bash
   ~/.local/bin/klyric-bridge token show
   ```

3. Paste the token when KLyric asks for it in Cider.
4. Play a track with synchronized lyrics.
5. Add **KLyric** through Plasma panel edit mode. On Omarchy, run
   `omarchy plugin enable dev.luizpaes.klyric`.

The widget loads cover art from Apple's image CDN. Turn off **Show album artwork**
in the widget settings, or `showArtwork` on Omarchy, to avoid that request.

Never share the publisher token in screenshots, issues, or support requests.

## Documentation

- [Installation, management, paths, and troubleshooting](docs/installation.md)
- [Omarchy widget and its options](docs/omarchy.md)
- [Runtime testing and compatibility](docs/testing.md)
- [Architecture](docs/architecture.md)
- [Bridge behavior and security](docs/bridge.md)
- [Protocol contract](docs/protocol.md)
- [Cider extraction research](docs/cider-research.md)
- [Release notes](RELEASE_NOTES.md)

## Development

```bash
bun install
bun run format
bun run lint
bun run typecheck
bun run test
bun run build
```

## License

KLyric is released under the [MIT License](LICENSE).
