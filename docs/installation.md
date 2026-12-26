# Installation and management

KLyric installs only into the current user account. It does not modify system
files or add a widget to a panel or bar automatically.

## Requirements

- Linux on x86_64 with KDE Plasma 6 or Omarchy 4, and user systemd
- Cider 4 (Cider 3.1.8 still works while its Lyrics view is open)
- Bun 1.3.14 or newer
- `curl`, `sha256sum`, `tar`, and `unzip`, plus `kpackagetool6` on Plasma

Omarchy does not include Bun. Install it with `mise use -g bun`.

Verify the local desktop tooling from a source checkout with:

```bash
bun run verify
```

## Install or upgrade

Install the latest GitHub Release:

```bash
curl -fsSL https://klyric.luizpaes.dev/install.sh | bash
```

That address serves `install.sh` from the repository root. The bootstrap queries the
latest release, downloads the versioned archive and `SHA256SUMS`, verifies the
archive checksum, and runs the bundled installer.
A repeat installation upgrades managed components and preserves KLyric settings,
including the publisher token. Replaced files are backed up under the KLyric data directory.

## Installed paths

Defaults follow the XDG base directories:

| Component | Default path | Override |
|---|---|---|
| Bridge binary and `klyric` command | `~/.local/bin/` | `XDG_BIN_HOME` |
| Bridge config and publisher token | `~/.config/klyric/` | `XDG_CONFIG_HOME` |
| systemd user unit | `~/.config/systemd/user/klyric-bridge.service` | `XDG_CONFIG_HOME` |
| Managed CLI runtime and backups | `~/.local/share/klyric/` | `XDG_DATA_HOME` |
| Plasma widget | `~/.local/share/plasma/plasmoids/dev.luizpaes.klyric/` | `XDG_DATA_HOME` |
| Omarchy widget | `~/.config/omarchy/plugins/dev.luizpaes.klyric/` | none |
| Cider plugin | `~/.config/cider/plugins/dev.luizpaes.klyric/` | `KLYRIC_CIDER_PLUGIN_HOME` |

The installer adds the widget for the desktop it runs in. If the other desktop's
widget is already installed, it is updated too.

Cider 3 used `~/.config/sh.cider.genten/plugins/`. The installer refreshes a copy
that already exists there and `uninstall` removes both.

The `klyric update` command of v0.1.x cannot install a newer version, and the one in
v0.2.0 can hang on Bun 1.3.14. Upgrade from both with the install command above.

## First use and token handling

1. Restart Cider and enable **KLyric** in **Extensions → Plugins**.
2. Print the local bridge token in a private terminal:

   ```bash
   ~/.local/bin/klyric-bridge token show
   ```

3. Paste the token when KLyric asks for it in Cider.
4. Play a track with synchronized lyrics.
5. Add the KLyric widget through Plasma panel edit mode. On Omarchy, run
   `omarchy plugin enable dev.luizpaes.klyric`. See [the Omarchy widget](omarchy.md).

The token authorizes state writes to the loopback bridge. Do not paste it into
issues, logs, screenshots, or support requests. Rotate it with
`klyric-bridge token rotate` if exposure is suspected, then restart Cider. KLyric asks
for the new token once the bridge rejects the old one.

## Management command

```bash
klyric update
klyric uninstall
klyric uninstall --purge
klyric version
klyric help
```

- `update` downloads, verifies, and installs the latest release while preserving settings.
  On Omarchy, run `omarchy restart shell` afterwards, because the shell keeps the
  previous widget in memory until then.
- `uninstall` removes managed binaries, service, plugin, widget, and CLI files while preserving `~/.config/klyric`.
- `uninstall --purge` also removes KLyric configuration and invalidates the previous publisher token.
- Both keep the backups in `~/.local/share/klyric/backups/`, which can be deleted by hand.
- `version` prints the installed product version.
- `help` prints the supported command list.

## Bridge troubleshooting

Check the service and loopback health endpoint:

```bash
systemctl --user status klyric-bridge.service
curl --fail http://127.0.0.1:37654/health
```

Reload and restart the user unit when needed:

```bash
systemctl --user daemon-reload
systemctl --user restart klyric-bridge.service
```

If `klyric` is not found, confirm that `${XDG_BIN_HOME:-$HOME/.local/bin}` is on
`PATH`. If the widget reports that Cider is unavailable, confirm that Cider is
running, the plugin is enabled, and its token matches the bridge token.

## Compatibility limitations

KLyric reads undocumented Cider interfaces, so a Cider update can break it. On
Cider 4 the Lyrics view can stay closed. Cider 3.1.8 exposes lyrics only while
its Lyrics view is open. See [runtime testing and compatibility](testing.md).
