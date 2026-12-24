import QtQuick
import QtQuick.Controls
import org.kde.kirigami as Kirigami
import org.kde.kcmutils as KCM

KCM.SimpleKCM {
    id: page

    property alias cfg_bridgeHost: bridgeHost.text
    property string cfg_bridgeHostDefault
    property alias cfg_bridgePort: bridgePort.value
    property int cfg_bridgePortDefault
    property alias cfg_reconnectEnabled: reconnectEnabled.checked
    property bool cfg_reconnectEnabledDefault
    property alias cfg_showConnectionStatus: showConnectionStatus.checked
    property bool cfg_showConnectionStatusDefault
    property alias cfg_fontSizeAdjustment: fontSizeAdjustment.value
    property int cfg_fontSizeAdjustmentDefault
    property string cfg_fontWeight
    property string cfg_fontWeightDefault
    property alias cfg_maximumWidth: maximumWidth.value
    property int cfg_maximumWidthDefault
    property alias cfg_minimumWidth: minimumWidth.value
    property int cfg_minimumWidthDefault
    property int cfg_visibleLines
    property int cfg_visibleLinesDefault
    property string cfg_alignment
    property string cfg_alignmentDefault
    property alias cfg_showTrackFallback: showTrackFallback.checked
    property bool cfg_showTrackFallbackDefault
    property alias cfg_verticalTextEnabled: verticalTextEnabled.checked
    property bool cfg_verticalTextEnabledDefault
    property alias cfg_hideWhenStopped: hideWhenStopped.checked
    property bool cfg_hideWhenStoppedDefault
    property alias cfg_hideWhenUnavailable: hideWhenUnavailable.checked
    property bool cfg_hideWhenUnavailableDefault
    property alias cfg_animationsEnabled: animationsEnabled.checked
    property bool cfg_animationsEnabledDefault
    property alias cfg_showPreviousLine: showPreviousLine.checked
    property bool cfg_showPreviousLineDefault
    property alias cfg_showNextLine: showNextLine.checked
    property bool cfg_showNextLineDefault
    property alias cfg_instrumentalText: instrumentalText.text
    property string cfg_instrumentalTextDefault
    property alias cfg_noLyricsText: noLyricsText.text
    property string cfg_noLyricsTextDefault
    property string cfg_pausedBehavior
    property string cfg_pausedBehaviorDefault
    property alias cfg_clearDelayMs: clearDelayMs.value
    property int cfg_clearDelayMsDefault

    property alias cfg_showArtwork: showArtwork.checked
    property bool cfg_showArtworkDefault
    property alias cfg_showBackdrop: showBackdrop.checked
    property bool cfg_showBackdropDefault
    property alias cfg_scrollLongLines: scrollLongLines.checked
    property bool cfg_scrollLongLinesDefault

    // Keep the configuration dialog compatible with persisted settings from
    // earlier KLyric packages while deliberately ignoring retired controls.
    property bool cfg_showConnectionBadge
    property bool cfg_showConnectionBadgeDefault
    property bool cfg_expanding
    property bool cfg_expandingDefault
    property int cfg_length
    property int cfg_lengthDefault
    property bool cfg_showActiveSource
    property bool cfg_showActiveSourceDefault
    property bool cfg_showLastUpdateAge
    property bool cfg_showLastUpdateAgeDefault
    property bool cfg_showMusicIcon
    property bool cfg_showMusicIconDefault
    property bool cfg_tooltipDetailsEnabled
    property bool cfg_tooltipDetailsEnabledDefault

    property bool loopbackHost: cfg_bridgeHost === "127.0.0.1"
                              || cfg_bridgeHost === "::1"
                              || cfg_bridgeHost === "localhost"

    Flickable {
        id: flickable
        contentWidth: width
        contentHeight: form.implicitHeight
        clip: true
        flickableDirection: Flickable.VerticalFlick

        Kirigami.FormLayout {
            id: form
            width: parent.width

            Kirigami.Separator {
                Kirigami.FormData.isSection: true
                Kirigami.FormData.label: i18n("Panel")
            }

            CheckBox {
                id: showArtwork
                Kirigami.FormData.label: i18n("Artwork:")
                text: i18n("Show album artwork")
            }

            SpinBox {
                id: maximumWidth
                Kirigami.FormData.label: i18n("Maximum width:")
                from: 80
                to: 1200
                stepSize: 20
            }

            SpinBox {
                id: minimumWidth
                Kirigami.FormData.label: i18n("Minimum width:")
                from: 0
                to: 800
                stepSize: 20
            }

            ComboBox {
                Kirigami.FormData.label: i18n("Lines:")
                readonly property var values: [1, 2]
                model: [i18n("One"), i18n("Two")]
                currentIndex: Math.max(0, values.indexOf(page.cfg_visibleLines))
                onActivated: function(index) { page.cfg_visibleLines = values[index] }
            }

            ComboBox {
                Kirigami.FormData.label: i18n("Alignment:")
                readonly property var values: ["left", "center", "right"]
                model: [i18n("Left"), i18n("Center"), i18n("Right")]
                currentIndex: Math.max(0, values.indexOf(page.cfg_alignment))
                onActivated: function(index) { page.cfg_alignment = values[index] }
            }

            ComboBox {
                Kirigami.FormData.label: i18n("Font weight:")
                readonly property var values: ["normal", "medium", "bold"]
                model: [i18n("Normal"), i18n("Medium"), i18n("Bold")]
                currentIndex: Math.max(0, values.indexOf(page.cfg_fontWeight))
                onActivated: function(index) { page.cfg_fontWeight = values[index] }
            }

            SpinBox {
                id: fontSizeAdjustment
                Kirigami.FormData.label: i18n("Font size adjustment:")
                from: -6
                to: 12
            }

            CheckBox {
                id: animationsEnabled
                Kirigami.FormData.label: i18n("Motion:")
                text: i18n("Animate line changes")
            }

            CheckBox {
                id: scrollLongLines
                text: i18n("Scroll lines that do not fit")
                enabled: animationsEnabled.checked
            }

            CheckBox {
                id: verticalTextEnabled
                Kirigami.FormData.label: i18n("Vertical panels:")
                text: i18n("Show text")
            }

            Kirigami.Separator {
                Kirigami.FormData.isSection: true
                Kirigami.FormData.label: i18n("Popup")
            }

            CheckBox {
                id: showBackdrop
                Kirigami.FormData.label: i18n("Background:")
                text: i18n("Tint the background with the artwork")
                enabled: showArtwork.checked
            }

            CheckBox {
                id: showPreviousLine
                Kirigami.FormData.label: i18n("Also show:")
                text: i18n("Previous lines")
            }

            CheckBox {
                id: showNextLine
                text: i18n("Next lines")
            }

            Kirigami.Separator {
                Kirigami.FormData.isSection: true
                Kirigami.FormData.label: i18n("Without lyrics")
            }

            CheckBox {
                id: showTrackFallback
                Kirigami.FormData.label: i18n("When no line is available:")
                text: i18n("Show title and artist")
            }

            ComboBox {
                Kirigami.FormData.label: i18n("When paused:")
                readonly property var values: ["keep-line", "track-fallback"]
                model: [i18n("Keep the current line"), i18n("Show title and artist")]
                currentIndex: Math.max(0, values.indexOf(page.cfg_pausedBehavior))
                onActivated: function(index) { page.cfg_pausedBehavior = values[index] }
            }

            CheckBox {
                id: hideWhenStopped
                Kirigami.FormData.label: i18n("Hide the widget when:")
                text: i18n("Playback is stopped")
            }

            CheckBox {
                id: hideWhenUnavailable
                text: i18n("The bridge is unavailable")
            }

            TextField {
                id: noLyricsText
                Kirigami.FormData.label: i18n("No-lyrics text:")
            }

            TextField {
                id: instrumentalText
                Kirigami.FormData.label: i18n("Instrumental text:")
            }

            SpinBox {
                id: clearDelayMs
                Kirigami.FormData.label: i18n("Clear delay after stop (ms):")
                from: 0
                to: 10000
                stepSize: 250
            }

            Kirigami.Separator {
                Kirigami.FormData.isSection: true
                Kirigami.FormData.label: i18n("Connection")
            }

            TextField {
                id: bridgeHost
                Kirigami.FormData.label: i18n("Bridge host:")
                placeholderText: "127.0.0.1"
            }

            Label {
                visible: !page.loopbackHost
                text: i18n("KLyric only connects to a loopback bridge. Use 127.0.0.1, ::1, or localhost.")
                wrapMode: Text.Wrap
                color: Kirigami.Theme.negativeTextColor
            }

            SpinBox {
                id: bridgePort
                Kirigami.FormData.label: i18n("Bridge port:")
                from: 1
                to: 65535
                textFromValue: function(value) { return String(value) }
            }

            CheckBox {
                id: reconnectEnabled
                text: i18n("Reconnect automatically")
            }

            CheckBox {
                id: showConnectionStatus
                text: i18n("Show a connection dot in the panel")
            }
        }
    }
}
