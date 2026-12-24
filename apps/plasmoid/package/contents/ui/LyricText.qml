import QtQuick
import org.kde.kirigami as Kirigami
import org.kde.plasma.components as PlasmaComponents

/**
 * One changing lyric line. A new line slides in over the old one, and a line
 * wider than the available space pans once so that all of it can be read.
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

    readonly property bool rightToLeft: /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefc]/.test(text)
    // Text.implicitWidth can shrink once a line is elided, so measure apart.
    readonly property real naturalWidth: Math.ceil(metrics.advanceWidth) + 2
    readonly property bool overflowing: maximumLines === 1 && naturalWidth > width + 1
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
        maximumLineCount: Math.max(1, lyric.maximumLines)
        wrapMode: maximumLineCount > 1 ? Text.Wrap : Text.NoWrap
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

    SequentialAnimation {
        id: pan
        PauseAnimation { duration: 700 }
        NumberAnimation {
            target: front
            property: "panX"
            to: lyric.panEnd
            // About 60 px/s, or faster when the next line comes sooner.
            duration: {
                var natural = Math.abs(lyric.panEnd - lyric.panStart) * 16
                var limit = lyric.availableMs > 0 ? Math.max(500, lyric.availableMs - 1300) : natural
                return Math.min(natural, limit)
            }
            easing.type: Easing.InOutSine
        }
    }
}
