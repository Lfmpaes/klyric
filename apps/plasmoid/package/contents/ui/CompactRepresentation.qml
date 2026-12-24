import QtQuick
import QtQuick.Layouts
import org.kde.kirigami as Kirigami

Item {
    id: compact

    property string displayText: ""
    property string tooltipText: ""
    property string connectionState: "disconnected"
    property string artworkSource: ""
    property bool showText: true
    property bool displayIsLyric: false
    property bool paused: false
    property bool showConnectionBadge: false
    property bool scrollLongLines: true
    property int lineDurationMs: 0
    property int lineStartMs: -1
    property int maximumWidth: 360
    property int minimumWidth: 100
    property int visibleLines: 1
    property string alignment: "left"
    property int fontSizeAdjustment: 0
    property string fontWeight: "normal"
    property bool animationsEnabled: true
    property bool verticalPanel: false
    property var plasmoidItem: null

    readonly property int thickness: verticalPanel ? width : height
    readonly property int coverSize: Math.max(Kirigami.Units.iconSizes.small,
                                              Math.min(Kirigami.Units.iconSizes.large, thickness - Kirigami.Units.smallSpacing * 2))
    readonly property int iconOnlyWidth: Kirigami.Units.iconSizes.smallMedium + Kirigami.Units.smallSpacing * 2
    readonly property int iconOnlyLength: verticalPanel ? coverSize + Kirigami.Units.smallSpacing * 2 : iconOnlyWidth
    readonly property int effectiveMaximumWidth: Math.max(Kirigami.Units.gridUnit * 8, maximumWidth)
    readonly property int effectiveMinimumWidth: Math.min(effectiveMaximumWidth, Math.max(iconOnlyWidth, minimumWidth))
    readonly property int preferredPanelLength: showText ? effectiveMaximumWidth : iconOnlyLength
    readonly property int textPixelSize: Math.max(1, Kirigami.Theme.defaultFont.pixelSize + fontSizeAdjustment)
    readonly property int textWeight: fontWeight === "bold" ? Font.Bold : fontWeight === "medium" ? Font.Medium : Font.Normal
    readonly property int textAlignment: alignment === "center" ? Text.AlignHCenter : alignment === "right" ? Text.AlignRight : Text.AlignLeft

    // Plasma panel containments size compact representations through Qt Quick
    // Layout hints. Relying only on implicitWidth allows the applet to collapse
    // to an icon-sized square before the lyric label receives usable width.
    implicitWidth: verticalPanel ? iconOnlyWidth : preferredPanelLength
    implicitHeight: verticalPanel ? preferredPanelLength : iconOnlyWidth
    Layout.minimumWidth: verticalPanel ? iconOnlyWidth : (showText ? effectiveMinimumWidth : iconOnlyWidth)
    Layout.preferredWidth: verticalPanel ? iconOnlyWidth : preferredPanelLength
    Layout.maximumWidth: verticalPanel ? Number.POSITIVE_INFINITY : preferredPanelLength
    Layout.minimumHeight: verticalPanel ? (showText ? effectiveMinimumWidth : iconOnlyLength) : 0
    Layout.preferredHeight: verticalPanel ? preferredPanelLength : implicitHeight
    Layout.maximumHeight: verticalPanel ? preferredPanelLength : Number.POSITIVE_INFINITY
    Layout.fillHeight: !verticalPanel
    Layout.fillWidth: verticalPanel
    clip: true

    Accessible.role: Accessible.Button
    Accessible.name: displayText
    Accessible.description: tooltipText

    MouseArea {
        anchors.fill: parent
        onClicked: compact.plasmoidItem.expanded = !compact.plasmoidItem.expanded
    }

    // The vertical layout is the horizontal one, turned to read upwards.
    Item {
        id: strip
        anchors.centerIn: parent
        width: compact.verticalPanel ? compact.height : compact.width
        height: compact.verticalPanel ? compact.width : compact.height
        rotation: compact.verticalPanel && compact.showText ? -90 : 0

        RowLayout {
            anchors.fill: parent
            anchors.leftMargin: compact.showText ? Kirigami.Units.smallSpacing : 0
            anchors.rightMargin: compact.showText ? Kirigami.Units.smallSpacing : 0
            spacing: Kirigami.Units.smallSpacing * 2
            layoutDirection: compact.alignment === "right" ? Qt.RightToLeft : Qt.application.layoutDirection

            Artwork {
                source: compact.artworkSource
                dimmed: compact.paused
                Layout.preferredWidth: compact.coverSize
                Layout.preferredHeight: compact.coverSize
                Layout.alignment: Qt.AlignCenter
            }

            LyricText {
                visible: compact.showText
                Layout.fillWidth: true
                Layout.fillHeight: true
                Layout.minimumWidth: 0
                text: compact.displayText
                emphasized: compact.displayIsLyric && !compact.paused
                animated: compact.animationsEnabled && Kirigami.Units.longDuration > 1
                scrollLongLines: compact.scrollLongLines
                availableMs: compact.lineDurationMs
                lineStartMs: compact.lineStartMs
                maximumLines: Math.max(1, Math.min(2, compact.visibleLines))
                horizontalAlignment: compact.textAlignment
                pixelSize: compact.textPixelSize
                weight: compact.textWeight
            }

            Rectangle {
                visible: compact.showConnectionBadge
                Layout.preferredWidth: Kirigami.Units.smallSpacing
                Layout.preferredHeight: Kirigami.Units.smallSpacing
                Layout.alignment: Qt.AlignVCenter
                radius: width / 2
                color: compact.connectionState === "connected" ? Kirigami.Theme.positiveTextColor : Kirigami.Theme.negativeTextColor
                Accessible.name: compact.connectionState === "connected" ? i18n("Bridge connected") : i18n("Bridge disconnected")
            }
        }
    }
}
