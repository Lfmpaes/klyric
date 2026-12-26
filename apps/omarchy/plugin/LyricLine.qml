import QtQuick
import qs.Commons
import "js/Formatting.js" as Formatting

// One changing lyric line. A new line slides in over the old one, and a line
// wider than the room it has pans to its end before the next line is due.
Item {
  id: root

  property string text: ""
  property color color: "transparent"
  property string fontFamily: Style.font.family
  property int fontSize: Style.font.body
  property int horizontalAlignment: Text.AlignLeft
  // Each frame of a pan redraws the bar, so the widget turns this off while
  // the bar cannot be seen.
  property bool animated: true
  property bool scrollLongLines: true
  // Time until the next line, or 0 when unknown.
  property int availableMs: 0
  // Tells apart two lines in a row that share their text.
  property int lineStartMs: -1

  readonly property bool rightToLeft: /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefc]/.test(text)
  readonly property real naturalWidth: Math.ceil(metrics.advanceWidth) + 2
  readonly property bool panning: animated && scrollLongLines && !Style.reduceMotion && naturalWidth > width + 1
  readonly property real panStart: rightToLeft ? width - naturalWidth : 0
  readonly property real panEnd: rightToLeft ? 0 : width - naturalWidth
  readonly property var panTiming: Formatting.panTiming(Math.abs(panEnd - panStart), availableMs)
  // The figures sit on the bar's middle, as in the bar's own labels.
  readonly property real figureOffset: (fontMetrics.descent - fontMetrics.ascent + fontMetrics.tightBoundingRect("0").height) / 2
  property real progress: 1

  clip: true

  function startPan() {
    pan.stop()
    front.panX = panning ? panStart : 0
    if (panning) pan.start()
  }

  onTextChanged: {
    change.stop()
    back.text = front.text
    front.text = text
    progress = animated ? 0 : 1
    if (animated) change.start()
    startPan()
  }
  // Timing can settle after the text, so restart once all bindings are done.
  onLineStartMsChanged: Qt.callLater(startPan)
  onAvailableMsChanged: Qt.callLater(startPan)
  onPanningChanged: startPan()
  onWidthChanged: startPan()
  Component.onCompleted: {
    front.text = text
    startPan()
  }

  TextMetrics {
    id: metrics
    text: root.text
    font: front.font
  }

  FontMetrics {
    id: fontMetrics
    font: front.font
  }

  component Line: Text {
    height: root.height
    textFormat: Text.PlainText
    color: root.color
    font.family: root.fontFamily
    font.pixelSize: root.fontSize
    maximumLineCount: 1
    verticalAlignment: Text.AlignVCenter
    horizontalAlignment: root.horizontalAlignment
  }

  Line {
    id: back
    width: root.width
    elide: Text.ElideRight
    y: root.figureOffset - root.progress * root.height * 0.5
    opacity: 1 - root.progress
    visible: root.progress < 1
  }

  Line {
    id: front
    property real panX: 0
    x: panX
    width: root.panning ? root.naturalWidth : root.width
    elide: root.panning ? Text.ElideNone : Text.ElideRight
    y: root.figureOffset + (1 - root.progress) * root.height * 0.5
    opacity: root.progress
  }

  NumberAnimation {
    id: change
    target: root
    property: "progress"
    to: 1
    duration: Style.duration(180)
    easing.type: Easing.Bezier
    easing.bezierCurve: Style.easeOut
  }

  // Text without a deadline, such as a song title, goes back and repeats.
  SequentialAnimation {
    id: pan
    loops: root.availableMs > 0 ? 1 : Animation.Infinite
    PauseAnimation { duration: root.panTiming.lead }
    NumberAnimation {
      target: front
      property: "panX"
      to: root.panEnd
      duration: root.panTiming.travel
      easing.type: Easing.Linear
    }
    PauseAnimation { duration: root.availableMs > 0 ? 0 : 2000 }
    NumberAnimation {
      target: front
      property: "panX"
      to: root.availableMs > 0 ? root.panEnd : root.panStart
      duration: root.availableMs > 0 ? 0 : Style.duration(280)
      easing.type: Easing.OutCubic
    }
  }
}
