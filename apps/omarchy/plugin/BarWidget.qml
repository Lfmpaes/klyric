import QtQuick
import qs.Commons
import qs.Ui
import "js/Formatting.js" as Formatting

BarWidget {
  id: root
  moduleName: "dev.luizpaes.klyric"

  readonly property var service: bar && bar.shell ? bar.shell.serviceFor(moduleName) : null
  readonly property var lyricState: service ? service.lyricState : null
  readonly property string connectionState: service ? service.connectionState : "connecting"
  readonly property bool ciderConnected: service ? service.ciderConnected : false

  // What js/Formatting.js reads; the empty texts select its own.
  readonly property var configuration: ({
    showArtwork: setting("showArtwork", true) === true,
    showTrackFallback: setting("showTrackFallback", true) === true,
    pausedBehavior: "keep-line",
    noLyricsText: "",
    instrumentalText: ""
  })
  readonly property int maxWidth: {
    var value = Number(setting("maxWidth", 360))
    return Style.space(isFinite(value) ? Math.max(80, Math.min(1200, value)) : 360)
  }

  readonly property var display: Formatting.displayResult(lyricState, configuration, connectionState, ciderConnected)
  readonly property var status: Formatting.status(lyricState, configuration, connectionState, ciderConnected)
  readonly property var track: lyricState ? lyricState.track : null
  readonly property bool hasSong: lyricState !== null && lyricState.playbackStatus !== "stopped" && track !== null
  readonly property bool paused: hasSong && lyricState.playbackStatus === "paused"
  readonly property bool broken: connectionState === "disconnected" || connectionState === "incompatible"
  // Like the media widget, it leaves the bar while nothing plays. A bridge
  // that is down keeps the icon, or nothing would tell why there is no lyric.
  readonly property bool shown: hasSong || broken || setting("hideWhenIdle", true) !== true
  readonly property bool showText: hasSong && !vertical
  readonly property int lineStartMs: display.isLyric && lyricState.currentLine.startTimeMs !== undefined ? lyricState.currentLine.startTimeMs : -1
  readonly property int lineDurationMs: {
    var next = display.isLyric ? lyricState.nextLine : null
    return lineStartMs >= 0 && next && next.startTimeMs !== undefined ? Math.max(0, next.startTimeMs - lineStartMs) : 0
  }
  readonly property string trackLabel: Formatting.trackText(lyricState, { showTrackFallback: true })

  // The widget grows to the song's widest line so far and stays there, so
  // that its neighbors do not move with every line.
  readonly property string trackKey: track ? String(track.id || trackLabel) : ""
  property string fittedTrackKey: ""
  property real textWidth: 0
  function fitText() {
    var widest = fittedTrackKey === trackKey ? textWidth : 0
    fittedTrackKey = trackKey
    textWidth = Math.min(maxWidth, Math.max(widest, line.naturalWidth))
  }
  onMaxWidthChanged: fitText()

  // js/Formatting.js calls this by name. The English text is the key.
  function i18n(text) { return strings.t(text) }

  // `omarchy-shell shell toggle dev.luizpaes.klyric` finds these by name.
  property bool popupOpen: false
  readonly property bool opened: popupOpen
  function open() { if (shown) popupOpen = true }
  function close() { popupOpen = false }
  // The card has another size without a song.
  onHasSongChanged: close()

  readonly property bool acceptsUnderFullscreen: true
  readonly property bool onScreen: visible && !!bar && !bar.barHidden && !bar.sessionLocked && !underFullscreen

  visible: shown
  implicitWidth: !shown ? 0 : showText ? content.width + Style.space(14) : button.implicitWidth
  implicitHeight: !shown ? 0 : button.implicitHeight

  Accessible.role: Accessible.Button
  Accessible.name: display.text

  Translations { id: strings; directory: Qt.resolvedUrl("i18n") }

  // Draws the icon on its own, and takes the presses, the tooltip and the
  // bar's drag and drop for the icon with a lyric beside it as well.
  WidgetButton {
    id: button
    anchors.fill: parent
    bar: root.bar
    text: "󰝚"
    labelVisible: !root.showText
    dimmed: !root.hasSong
    tooltipText: root.popupOpen ? "" : root.hasSong ? root.trackLabel : root.status.title
    onPressed: root.popupOpen = !root.popupOpen
  }

  Row {
    id: content
    anchors.centerIn: parent
    height: parent.height
    visible: root.showText
    opacity: root.paused ? 0.6 : 1
    scale: button.pressScale
    spacing: Style.space(6)
    // The icon stays on the edge that holds still while the widget grows.
    layoutDirection: root.fixedEdge === "end" ? Qt.RightToLeft : Qt.LeftToRight
    Behavior on opacity { NumberAnimation { duration: Style.duration(160); easing.type: Easing.OutCubic } }

    OpticalGlyph {
      anchors.verticalCenter: parent.verticalCenter
      width: Style.bar.iconCanvas
      height: Style.bar.iconCanvas
      text: "󰝚"
      fontFamily: button.fontFamily
      fontSize: Style.font.body
      paintedSize: Style.bar.iconSize
      color: button.foreground
    }

    LyricLine {
      id: line
      width: root.textWidth
      height: parent.height
      text: root.showText ? root.display.text : ""
      color: button.foreground
      fontFamily: button.fontFamily
      horizontalAlignment: root.fixedEdge === "end" ? Text.AlignRight : Text.AlignLeft
      animated: root.onScreen
      scrollLongLines: root.setting("scrollLongLines", true) === true && !root.paused
      availableMs: root.lineDurationMs
      lineStartMs: root.lineStartMs
      onNaturalWidthChanged: root.fitText()
    }
  }

  LyricsPopup {
    anchorItem: root
    bar: root.bar
    owner: root
    open: root.popupOpen
    lyricState: root.lyricState
    display: root.display
    status: root.status
    hasSong: root.hasSong
    lastMessageAt: root.service ? root.service.lastMessageAt : 0
    artworkSource: Formatting.artworkSource(root.lyricState, root.configuration, 256)
  }
}
