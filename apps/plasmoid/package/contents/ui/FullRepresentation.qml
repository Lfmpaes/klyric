import QtQuick
import QtQuick.Effects
import QtQuick.Layouts
import org.kde.kirigami as Kirigami
import org.kde.plasma.components as PlasmaComponents
import org.kde.plasma.extras as PlasmaExtras
import "js/Formatting.js" as Formatting

PlasmaExtras.Representation {
    id: popup

    // Lets the backdrop reach the popup frame.
    collapseMarginsHint: true

    property var lyricState: null
    property var status: ({ icon: "", title: "", explanation: "" })
    property string displayText: ""
    property string artworkSource: ""
    property double lastMessageAt: 0
    property bool showPreviousLine: true
    property bool showNextLine: true
    property bool showBackdrop: true
    property bool displayIsLyric: false
    property bool animationsEnabled: true

    readonly property var track: lyricState ? lyricState.track : null
    readonly property bool hasTrack: track !== null && Boolean(track.title || track.artist)
    readonly property bool playing: lyricState !== null && lyricState.playbackStatus === "playing"
    readonly property int durationMs: track && track.durationMs ? track.durationMs : 0
    property int positionMs: 0

    readonly property int baseSize: Kirigami.Theme.defaultFont.pixelSize
    readonly property int margin: Math.round(Kirigami.Units.largeSpacing * 1.5)
    readonly property bool hasLyrics: lyricState !== null && lyricState.hasLyrics
    readonly property int neighborRows: (showPreviousLine ? 2 : 0) + (showNextLine ? 2 : 0)
    // Fits two rows, or three at the smaller size, so the popup keeps its size during a song.
    readonly property real currentLineRoom: currentMetrics.height * 2 + Kirigami.Units.largeSpacing * 1.5
    readonly property real lyricsHeight: hasLyrics
        ? Math.ceil(currentLineRoom + neighborRows * (neighborMetrics.height + stage.spacing))
        : Kirigami.Units.gridUnit * 6
    readonly property real preferredBodyHeight: Math.ceil(lyricsHeight + margin * 2
        + (songRow.visible ? songRow.implicitHeight + content.spacing : 0)
        + (progressRow.visible ? progressRow.implicitHeight + content.spacing : 0))

    FontMetrics {
        id: currentMetrics
        font.family: Kirigami.Theme.defaultFont.family
        font.pixelSize: Math.round(popup.baseSize * 1.5)
        font.weight: Font.Bold
    }

    FontMetrics {
        id: neighborMetrics
        font.family: Kirigami.Theme.defaultFont.family
        font.pixelSize: Math.round(popup.baseSize * 1.15)
    }

    component NeighborLine: PlasmaComponents.Label {
        property var line: null
        property bool shown: true
        Layout.fillWidth: true
        visible: shown && text.length > 0
        text: line ? line.text : ""
        textFormat: Text.PlainText
        font.pixelSize: neighborMetrics.font.pixelSize
        elide: Text.ElideRight
        maximumLineCount: 1
    }

    Layout.minimumWidth: Kirigami.Units.gridUnit * 16
    Layout.preferredWidth: Kirigami.Units.gridUnit * 22
    Layout.minimumHeight: preferredBodyHeight
    Layout.preferredHeight: preferredBodyHeight
    // Plasma restores an older, larger popup size unless the maximum rules it out.
    Layout.maximumWidth: Layout.preferredWidth
    Layout.maximumHeight: preferredBodyHeight
    implicitWidth: Layout.preferredWidth
    implicitHeight: Layout.preferredHeight
    Accessible.name: i18n("KLyric details")

    function updatePosition() {
        if (!lyricState || lyricState.positionMs === undefined) {
            positionMs = 0
            return
        }
        // Updates arrive about once per second; fill in the time since then.
        var elapsed = playing ? Math.min(Math.max(0, Date.now() - lastMessageAt), 10000) : 0
        positionMs = Math.min(lyricState.positionMs + elapsed, durationMs || Number.MAX_SAFE_INTEGER)
    }

    onLyricStateChanged: updatePosition()
    onVisibleChanged: updatePosition()

    Timer {
        interval: 500
        repeat: true
        running: popup.visible && popup.playing
        onTriggered: popup.updatePosition()
    }

    Item {
        anchors.fill: parent
        clip: true
        visible: popup.showBackdrop && backdropImage.status === Image.Ready

        Image {
            id: backdropImage
            anchors.fill: parent
            source: popup.showBackdrop ? popup.artworkSource : ""
            sourceSize: Qt.size(128, 128)
            fillMode: Image.PreserveAspectCrop
            visible: false
        }

        MultiEffect {
            anchors.fill: parent
            source: backdropImage
            autoPaddingEnabled: false
            blurEnabled: true
            blur: 1
            blurMax: 64
            blurMultiplier: 1.5
            saturation: 0.2
            maskEnabled: true
            maskSource: corners
            maskThresholdMin: 0.5
            maskSpreadAtMin: 1
        }

        Rectangle {
            id: corners
            anchors.fill: parent
            radius: Kirigami.Units.cornerRadius
            layer.enabled: true
            visible: false
        }

        // Keeps theme text readable over any cover, light or dark.
        Rectangle {
            anchors.fill: parent
            radius: Kirigami.Units.cornerRadius
            color: Kirigami.Theme.backgroundColor
            opacity: 0.72
        }
    }

    ColumnLayout {
        id: content
        anchors.fill: parent
        anchors.margins: popup.margin
        spacing: Kirigami.Units.largeSpacing

        RowLayout {
            id: songRow
            Layout.fillWidth: true
            visible: popup.hasTrack
            spacing: Kirigami.Units.largeSpacing

            Artwork {
                source: popup.artworkSource
                dimmed: !popup.playing
                Layout.preferredWidth: Kirigami.Units.gridUnit * 2.5
                Layout.preferredHeight: Kirigami.Units.gridUnit * 2.5
            }

            ColumnLayout {
                Layout.fillWidth: true
                spacing: 0

                Kirigami.Heading {
                    Layout.fillWidth: true
                    level: 2
                    text: popup.track ? popup.track.title || "" : ""
                    textFormat: Text.PlainText
                    font.weight: Font.DemiBold
                    elide: Text.ElideRight
                    maximumLineCount: 1
                }

                PlasmaComponents.Label {
                    Layout.fillWidth: true
                    text: popup.track ? popup.track.artist || "" : ""
                    textFormat: Text.PlainText
                    font.pixelSize: neighborMetrics.font.pixelSize
                    opacity: 0.75
                    elide: Text.ElideRight
                    maximumLineCount: 1
                }
            }
        }

        Item {
            Layout.fillWidth: true
            Layout.fillHeight: true
            clip: true

            PlasmaExtras.PlaceholderMessage {
                anchors.centerIn: parent
                width: parent.width
                visible: !popup.displayIsLyric
                iconName: popup.hasTrack ? "" : popup.status.icon
                text: popup.status.title
                explanation: popup.status.explanation
            }

            ColumnLayout {
                id: stage
                property real shift: 0
                // A very long current line takes the room of the outer lines.
                readonly property bool crowded: currentLine.implicitHeight > popup.currentLineRoom
                width: parent.width
                y: (parent.height - height) / 2 + shift
                visible: popup.displayIsLyric
                spacing: Kirigami.Units.smallSpacing * 1.5

                NeighborLine {
                    line: popup.lyricState ? popup.lyricState.secondPreviousLine : null
                    shown: popup.showPreviousLine && !stage.crowded
                    opacity: 0.35
                }

                NeighborLine {
                    line: popup.lyricState ? popup.lyricState.previousLine : null
                    shown: popup.showPreviousLine
                    opacity: 0.6
                }

                PlasmaComponents.Label {
                    id: currentLine
                    Layout.fillWidth: true
                    text: popup.displayText
                    textFormat: Text.PlainText
                    // Very long lines step down in size instead of losing words.
                    font.pixelSize: Math.round(popup.baseSize * (text.length > 160 ? 1.05 : text.length > 80 ? 1.15 : 1.5))
                    font.weight: Font.Bold
                    elide: Text.ElideRight
                    maximumLineCount: 6
                    wrapMode: Text.Wrap
                    Accessible.name: i18n("Current lyric: %1", popup.displayText)

                    onTextChanged: {
                        if (popup.animationsEnabled && popup.visible && popup.displayIsLyric)
                            advance.restart()
                    }
                }

                NeighborLine {
                    line: popup.lyricState ? popup.lyricState.nextLine : null
                    shown: popup.showNextLine
                    opacity: 0.6
                }

                NeighborLine {
                    line: popup.lyricState ? popup.lyricState.secondNextLine : null
                    shown: popup.showNextLine && !stage.crowded
                    opacity: 0.35
                }

                ParallelAnimation {
                    id: advance
                    NumberAnimation {
                        target: stage
                        property: "shift"
                        from: Kirigami.Units.gridUnit * 1.5
                        to: 0
                        duration: Kirigami.Units.longDuration
                        easing.type: Easing.OutCubic
                    }
                    NumberAnimation {
                        target: stage
                        property: "opacity"
                        from: 0.3
                        to: 1
                        duration: Kirigami.Units.longDuration
                    }
                }
            }
        }

        RowLayout {
            id: progressRow
            Layout.fillWidth: true
            visible: popup.hasTrack && popup.durationMs > 0
            spacing: Kirigami.Units.largeSpacing

            PlasmaComponents.Label {
                text: Formatting.timeText(popup.positionMs)
                font.pixelSize: Math.round(popup.baseSize * 0.95)
                opacity: 0.7
            }

            PlasmaComponents.ProgressBar {
                Layout.fillWidth: true
                from: 0
                to: Math.max(1, popup.durationMs)
                value: popup.positionMs
                Accessible.name: i18n("Song progress")
            }

            PlasmaComponents.Label {
                text: Formatting.timeText(popup.durationMs)
                font.pixelSize: Math.round(popup.baseSize * 0.95)
                opacity: 0.7
            }
        }
    }
}
