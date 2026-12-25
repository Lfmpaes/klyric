# KLyric v0.2.1

This release fixes installation on computers that never had KLyric.

## Fixes

- The first installation no longer stops with "Plugin dev.luizpaes.klyric is not
  installed".
- The bridge's configuration folder is created before its service starts.
- `klyric update` no longer hangs on Bun 1.3.14.
- `klyric uninstall` finishes when an installation is incomplete.
- The installer stops with a clear message on computers that are not x86_64.

## Install or upgrade

The install command has a shorter address:

```bash
curl -fsSL https://klyric.luizpaes.dev/install.sh | bash
```

Use it to upgrade from v0.2.0 or earlier too, because the `klyric update` command
of those versions can fail.

## Limitations

- KLyric reads undocumented Cider interfaces, so a Cider update can break it.
- Cider 3.1.8 still requires an open Lyrics view.
- The bridge is local-only, and the installer requires Bun 1.3.14 or later.

## Integrity and license

Verify `SHA256SUMS` before installation. KLyric is licensed under the MIT
License; every bundled extension includes a copy of `LICENSE`.
