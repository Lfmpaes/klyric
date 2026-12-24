import QtQuick
import org.kde.kirigami as Kirigami
import org.kde.plasma.components as PlasmaComponents
import "js/Formatting.js" as Formatting

/**
 * One changing lyric line. A new line slides in over the old one, and a line
 * wider than the available space pans to its end so that nothing is cut off.
 */
Item {
    id: lyric

    property string text: ""
    property bool animated: true
    property bool scrollLongLines: true
    property bool emphasized: true
    property int maximumLines: 1
    property int horizontalAlignment: Text.AlignLeft
    property int pixelSize: Kirigami.Theme.defaultFont.pixelSize
    property int weight: Font.Normal
    /** Time until the next line, or 0 when unknown. */
    property int availableMs: 0
    /** Identifies the line, because two lines in a row can share their text. */
    property int lineStartMs: -1

    readonly property bool rightToLeft: /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefc]/.test(text)
    // Text.implicitWidth can shrink once a line is elided, so measure apart.
    readonly property real naturalWidth: Math.ceil(metrics.advanceWidth) + 2
    // Word wrapping wastes some width, so text that would barely fit pans too.
    readonly property bool wrapped: maximumLines > 1 && naturalWidth <= width * maximumLines * 0.85
    readonly property bool overflowing: !wrapped && naturalWidth > width + 1
    readonly property var panTiming: Formatting.panTiming(Math.abs(panEnd - panStart), availableMs)
    readonly property bool panning: overflowing && scrollLongLines && animated
    readonly property real panStart: rightToLeft ? width - naturalWidth : 0
    readonly property real panEnd: rightToLeft ? 0 : width - naturalWidth
    readonly property real restingOpacity: emphasized ? 1 : 0.7
    property real progress: 1

    implicitHeight: front.implicitHeight
    implicitWidth: naturalWidth
    clip: true
    Accessible.role: Accessible.StaticText
    Accessible.name: text

    onTextChanged: {
        pan.stop()
        change.stop()
        back.text = front.text
        front.text = text
        if (animated && visible) {
            progress = 0
            change.start()
        } else {
            progress = 1
        }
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

    function startPan() {
        pan.stop()
        front.panX = panning ? panStart : 0
        if (panning && visible)
            pan.start()
    }

    TextMetrics {
        id: metrics
        text: lyric.text
        font.family: front.font.family
        font.pixelSize: lyric.pixelSize
        font.weight: lyric.weight
    }

    component Line: PlasmaComponents.Label {
        property real panX: 0
        height: lyric.height
        textFormat: Text.PlainText
        maximumLineCount: lyric.wrapped ? lyric.maximumLines : 1
        wrapMode: lyric.wrapped ? Text.Wrap : Text.NoWrap
        verticalAlignment: Text.AlignVCenter
        horizontalAlignment: lyric.horizontalAlignment
        font.pixelSize: lyric.pixelSize
        font.weight: lyric.weight
        fontSizeMode: Text.VerticalFit
        minimumPixelSize: Math.min(8, lyric.pixelSize)
        Accessible.ignored: true
    }

    Line {
        id: back
        width: lyric.width
        elide: Text.ElideRight
        y: -lyric.progress * lyric.height * 0.6
        opacity: (1 - lyric.progress) * lyric.restingOpacity
        visible: lyric.progress < 1
    }

    Line {
        id: front
        x: panX
        width: lyric.panning ? lyric.naturalWidth : lyric.width
        elide: lyric.panning ? Text.ElideNone : Text.ElideRight
        y: (1 - lyric.progress) * lyric.height * 0.6
        opacity: lyric.progress * lyric.restingOpacity
    }

    NumberAnimation {
        id: change
        target: lyric
        property: "progress"
        to: 1
        duration: Kirigami.Units.longDuration
        easing.type: Easing.OutCubic
    }

    // Always reaches the end before the next line. Text without a deadline, such
    // as a song title, returns to its start and repeats.
    SequentialAnimation {
        id: pan
        loops: lyric.availableMs > 0 ? 1 : Animation.Infinite
        PauseAnimation { duration: lyric.panTiming.lead }
        NumberAnimation {
            target: front
            property: "panX"
            to: lyric.panEnd
            duration: lyric.panTiming.travel
            easing.type: Easing.InOutSine
        }
        PauseAnimation { duration: lyric.availableMs > 0 ? 0 : 2000 }
        NumberAnimation {
            target: front
            property: "panX"
            to: lyric.availableMs > 0 ? lyric.panEnd : lyric.panStart
            duration: lyric.availableMs > 0 ? 0 : 600
            easing.type: Easing.InOutSine
        }
    }
}
