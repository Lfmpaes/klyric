# Runtime testing

## Supported environment

KLyric v0.2.0 targets Cider 4.1.0 and was rendered in a Plasma 6.6.4 panel. The
v0.1 line was validated with Cider 3.1.8-1, KDE Plasma 6.7.2 on Wayland, and Bun
1.3.14. Other Plasma 6 and Cider versions may work but require explicit
compatibility validation.

## Compatibility matrix

| Environment | Status | Limitation |
|---|---|---|
| Cider 4.1.0 | Interfaces inspected, end-to-end run pending | Undocumented interfaces can change. |
| Cider 3.1.8-1 stable | Supported in v0.1 | Keep the Lyrics view open for DOM extraction. |
| Current Cider preview | Not tested | Revalidate extraction before claiming support. |
| Plasma 6.7.2 Wayland | Supported | Horizontal and vertical panels have runtime coverage. |
| Plasma 6.8.4 Wayland, Cider 4.1.0 | Supported | The v0.3.0 widget code ran in `plasmoidviewer`, not yet in the panel. |
| Omarchy 4.6.3, Hyprland 0.57.2, Cider 4.1.0 | Supported | Long lines do not scroll while Omarchy animations are off. |
| Other Plasma 6 versions or X11 | Not tested | Run focused widget and session checks. |

On Cider 3, minimization is supported while its Lyrics view remains open. Closing the
view removes the only proven synchronized-line source in Cider 3.1.8.

## Automated validation

Use the smallest command that covers the change:

```bash
bun run lint
bun run typecheck
bun run test
bun run build
```

Focused integration and extraction checks:

```bash
bun test tests/integration-hardening.test.ts
bun run test:extraction
bun test apps/plasmoid/tests/protocol.test.ts
```

For QML changes, run `qmllint` on the affected files. The integration hardening
test exercises plugin publication, the real loopback bridge, WebSocket delivery,
and the plasmoid protocol parser with sanitized fixtures.

For the Omarchy plugin, run these on Omarchy as well:

```bash
bun test apps/omarchy/tests
omarchy plugin validate apps/omarchy/plugin
omarchy agent look plugin apps/omarchy/plugin
```

The clean installation test needs Docker. It installs the packaged release as a new
user on a system without KLyric, with the real `kpackagetool6` and user systemd, and
covers reinstallation, `klyric update`, recovery, uninstall, and purge. CI runs it too.

```bash
bun run package
bun run test:install
```

## Required manual scenarios

Release-critical runtime validation must cover:

1. Start Plasma and the bridge before Cider, then reverse the order.
2. Restart the bridge, Plasma, and the Cider plugin during playback, and the bridge while paused.
3. Play synchronized lyrics and observe at least one current-line advance.
4. Pause, resume, seek, switch tracks, and replay a track.
5. Close and reopen Cider's Lyrics view and verify the displayed availability state.
6. Verify no-song, no-lyrics, instrumental, Cider-disconnected, and bridge-disconnected states.
7. Verify popup layouts with previous/current/next, current/next, previous/current,
   and current-only rows.
8. Verify left, center, and right alignment plus the track/artist tooltip.
9. Verify that a long line scrolls to its last word in a real horizontal panel and intentional vertical-panel behavior.
10. Verify upgrade, `klyric version`, `klyric help`, uninstall, and purge in a disposable environment.

On Omarchy, also cover:

1. Change the theme, to a light one too, with the popup open.
2. Move the widget to each bar section, and the bar to each screen edge.
3. Open and close the popup by click, by a click outside, and with
   `omarchy-shell shell toggle dev.luizpaes.klyric`.
4. Restart the bridge and the shell during playback.

## When real Plasma or Cider testing is required

- Use real Cider for extraction adapters, playback-state detection, or Lyrics-view behavior.
- Use a real Plasma panel for compact sizing, elision, popup activation, configuration,
  orientation, scaling, theme, RTL, or session-recovery changes.
- Use disposable XDG and HOME paths for installer, upgrade, CLI, or removal changes.
- Suspend/resume and full session restart checks are required only when lifecycle code
  changes or before a release that claims those recovery guarantees.

## Release-critical checks

Before release preparation, run the full workspace validation, package the release,
verify outer and inner checksums, run QML lint, complete the applicable manual
scenarios, and run `git diff --check`. Never publish solely from automated test results.

## Privacy and safety

Use sanitized lyric fixtures in automated tests. Do not record tokens, account data,
or complete lyric text in logs, screenshots, reports, or repository files.
