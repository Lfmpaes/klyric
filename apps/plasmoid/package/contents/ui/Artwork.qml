import QtQuick
import org.kde.kirigami as Kirigami

/** Rounded cover art with a themed icon while no usable image is available. */
Item {
    id: artwork

    property string source: ""
    property bool dimmed: false
    readonly property bool ready: source.length > 0 && cover.status === Image.Ready

    opacity: dimmed ? 0.6 : 1
    Accessible.ignored: true

    Kirigami.ShadowedImage {
        id: cover
        anchors.fill: parent
        visible: artwork.ready
        source: artwork.source
        sourceSize.width: Math.ceil(artwork.width * Screen.devicePixelRatio)
        sourceSize.height: Math.ceil(artwork.height * Screen.devicePixelRatio)
        fillMode: Image.PreserveAspectCrop
        radius: Math.min(Kirigami.Units.cornerRadius, artwork.width / 6)
        color: "transparent"
    }

    Kirigami.Icon {
        anchors.centerIn: parent
        visible: !artwork.ready
        width: Math.min(parent.width, parent.height)
        height: width
        source: "view-media-lyrics"
    }
}
