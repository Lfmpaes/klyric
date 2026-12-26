import QtQuick
import qs.Commons
import qs.Commons as Commons
import qs.Ui
import "js/Formatting.js" as Formatting

// The song, the lines around the current one, and the position in the song.
PopupCard {
  id: root

  property var lyricState: null
  property var display: ({ text: "", isLyric: false })
  property var status: ({ title: "", explanation: "" })
  property bool hasSong: false
  property double lastMessageAt: 0
  property string artworkSource: ""

  readonly property var track: lyricState ? lyricState.track : null
  readonly property bool playing: lyricState !== null && lyricState.playbackStatus === "playing"
  readonly property int durationMs: track && track.durationMs ? track.durationMs : 0
  property int positionMs: 0

  readonly property color textColor: Commons.Color.popups.text
  readonly property int currentSize: Style.font.heading
  readonly property int neighborSize: Style.font.body
  // Room for a current line of two rows and four lines around it, so the card
  // keeps its size for as long as it is open.
  readonly property real currentRoom: Math.ceil(currentMetrics.height * 2)
  readonly property real neighborRoom: Math.ceil(neighborMetrics.height) + Style.spacing.md

  contentWidth: fittedContentWidth(Style.space(380))
  contentHeight: fittedContentHeight(column.implicitHeight)

  function updatePosition() {
    if (!lyricState || lyricState.positionMs === undefined) {
      positionMs = 0
      return
    }
    // Updates arrive about once per second; fill in the time since then.
    var elapsed = playing ? Math.min(Math.max(0, Date.now() - lastMessageAt), 10000) : 0
    positionMs = Math.min(lyricState.positionMs + elapsed, durationMs || lyricState.positionMs + elapsed)
  }

  onLyricStateChanged: updatePosition()
  onOpenChanged: updatePosition()

  component Label: Text {
    textFormat: Text.PlainText
    color: root.textColor
    font.family: Style.font.family
    font.pixelSize: Style.font.body
    elide: Text.ElideRight
  }

  component Neighbor: Label {
    property var line: null
    width: parent.width
    height: root.neighborRoom
    text: line ? line.text : ""
    font.pixelSize: root.neighborSize
    verticalAlignment: Text.AlignVCenter
    maximumLineCount: 1
  }

  Column {
    id: column
    width: parent.width
    spacing: Style.spacing.xxl

    FontMetrics {
      id: currentMetrics
      font.family: Style.font.family
      font.pixelSize: root.currentSize
      font.bold: true
    }

    FontMetrics {
      id: neighborMetrics
      font.family: Style.font.family
      font.pixelSize: root.neighborSize
    }

    Timer {
      interval: 500
      repeat: true
      running: root.open && root.playing
      onTriggered: root.updatePosition()
    }

    Row {
      width: parent.width
      visible: root.hasSong
      spacing: Style.spacing.xl

      BorderSurface {
        id: cover
        width: Style.space(44)
        height: width
        radius: Style.cornerRadius > 0 ? Style.spacing.labelGap : 0
        color: Style.normalFillFor(root.textColor, Commons.Color.accent)
        borderSpec: Border.controlSpec("normal", root.textColor, Commons.Color.accent)

        // Loaded only while the popup is open, at the size it is drawn.
        SizedImage {
          id: art
          anchors.fill: parent
          anchors.margins: Style.spacing.hairline
          crop: true
          cache: false
          url: root.visible ? root.artworkSource : ""
        }

        Label {
          anchors.centerIn: parent
          visible: art.status !== Image.Ready
          text: "󰝚"
          font.pixelSize: Style.font.iconLarge
        }
      }

      Column {
        anchors.verticalCenter: parent.verticalCenter
        width: parent.width - cover.width - parent.spacing
        spacing: Style.spacing.xxs

        Label {
          width: parent.width
          text: root.track && root.track.title ? root.track.title : ""
          font.pixelSize: Style.font.subtitle
          font.bold: true
        }

        Label {
          width: parent.width
          visible: text !== ""
          text: root.track && root.track.artist ? root.track.artist : ""
          font.pixelSize: Style.font.bodySmall
          opacity: 0.7
        }
      }
    }

    PanelSeparator {
      visible: root.hasSong
      foreground: root.textColor
    }

    Item {
      width: parent.width
      height: root.hasSong ? root.currentRoom + root.neighborRoom * 4 : message.implicitHeight + Style.spacing.xl * 2
      clip: true

      Column {
        id: message
        anchors.centerIn: parent
        width: parent.width
        visible: !root.display.isLyric
        spacing: Style.spacing.sm

        Label {
          width: parent.width
          horizontalAlignment: Text.AlignHCenter
          wrapMode: Text.Wrap
          text: root.status.title
          font.pixelSize: Style.font.subtitle
        }

        Label {
          width: parent.width
          visible: text !== ""
          horizontalAlignment: Text.AlignHCenter
          wrapMode: Text.Wrap
          text: root.status.explanation
          font.pixelSize: Style.font.bodySmall
          opacity: 0.7
        }
      }

      Column {
        id: stage
        property real shift: 0
        width: parent.width
        y: (parent.height - height) / 2 + shift
        visible: root.display.isLyric

        Neighbor { line: root.lyricState ? root.lyricState.secondPreviousLine : null; opacity: 0.35 }
        Neighbor { line: root.lyricState ? root.lyricState.previousLine : null; opacity: 0.6 }

        Label {
          id: current
          width: parent.width
          height: root.currentRoom
          text: root.display.isLyric ? root.display.text : ""
          font.bold: true
          font.pixelSize: root.currentSize
          // A very long line shrinks to its room instead of losing words.
          fontSizeMode: Text.Fit
          minimumPixelSize: Style.font.caption
          wrapMode: Text.Wrap
          verticalAlignment: Text.AlignVCenter
          onTextChanged: if (root.open && root.display.isLyric) advance.restart()
        }

        Neighbor { line: root.lyricState ? root.lyricState.nextLine : null; opacity: 0.6 }
        Neighbor { line: root.lyricState ? root.lyricState.secondNextLine : null; opacity: 0.35 }

        ParallelAnimation {
          id: advance
          NumberAnimation {
            target: stage
            property: "shift"
            from: root.neighborRoom
            to: 0
            duration: Style.duration(180)
            easing.type: Easing.Bezier
            easing.bezierCurve: Style.easeOut
          }
          NumberAnimation {
            target: stage
            property: "opacity"
            from: 0.3
            to: 1
            duration: Style.duration(180)
            easing.type: Easing.OutCubic
          }
        }
      }
    }

    // Time runs from left to right in every language.
    Item {
      width: parent.width
      height: elapsedTime.implicitHeight
      visible: root.hasSong
      opacity: root.durationMs > 0 ? 1 : 0
      LayoutMirroring.enabled: false
      LayoutMirroring.childrenInherit: true

      Label {
        id: elapsedTime
        anchors.left: parent.left
        text: Formatting.timeText(root.positionMs)
        font.pixelSize: Style.font.caption
        opacity: 0.7
      }

      Rectangle {
        anchors.left: elapsedTime.right
        anchors.right: totalTime.left
        anchors.leftMargin: Style.spacing.xl
        anchors.rightMargin: Style.spacing.xl
        anchors.verticalCenter: parent.verticalCenter
        height: Style.space(4)
        radius: Style.cornerRadius > 0 ? height / 2 : 0
        color: Style.selectedFillFor(root.textColor, Commons.Color.accent)

        Rectangle {
          width: parent.width * Math.min(1, root.positionMs / Math.max(1, root.durationMs))
          height: parent.height
          radius: parent.radius
          color: Commons.Color.accent
        }
      }

      Label {
        id: totalTime
        anchors.right: parent.right
        text: Formatting.timeText(root.durationMs)
        font.pixelSize: Style.font.caption
        opacity: 0.7
      }
    }
  }
}
