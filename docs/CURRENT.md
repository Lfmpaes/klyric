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
The v0.3.0 bridge and Cider plugin ran with the panel widget, and the v0.3.0 widget
code in `plasmoidviewer`: line advance, popup, pause, seek, track change, a song
without lyrics, and the bridge returning during a pause and with no song. The panel
loads the new widget code after Plasma restarts.

## Relevant documentation

- Omarchy widget: `docs/omarchy.md`
- Cider 4 interfaces: `docs/cider-research.md`
- Installation and packaging: `docs/installation.md`
- Runtime validation: `docs/testing.md`
