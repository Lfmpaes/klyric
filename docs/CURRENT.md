# Current development state

- Latest release: `v0.2.1`.
- Active unfinished work: `v0.3.0`, which adds a widget for the Omarchy bar.
- `v1.0` is on hold.
- Publication gate: do not tag or publish without explicit authorization.

The Omarchy widget ran on Omarchy 4.6.3, Hyprland 0.57.2, and Cider 4.1.0 with real
lyrics: clicks, tooltip, album cover, themes, bar sections and edges, bridge and shell
restarts, track changes, songs without lyrics, `klyric update` from a local release
server, uninstall, and purge.

On Plasma 6.8.4 with Cider 4.1.0, an upgrade from v0.2.0 kept the token and the panel.
Line advance, pause, closing Cider, and the bridge returning with no song ran in the
panel. The popup, seek, track change, and a song without lyrics ran in
`plasmoidviewer`.

## Relevant documentation

- Omarchy widget: `docs/omarchy.md`
- Cider 4 interfaces: `docs/cider-research.md`
- Installation and packaging: `docs/installation.md`
- Runtime validation: `docs/testing.md`
