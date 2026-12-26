import QtQuick
import Quickshell
import Quickshell.Io
import "js/Protocol.js" as Protocol

// The one connection to the KLyric bridge, shared by the widgets on every
// monitor. The bridge writes JSON lines to a socket in the user's runtime
// directory, so an idle widget costs no process and no polling.
Item {
  id: root

  property string connectionState: "connecting"
  property var lyricState: null
  property bool ciderConnected: false
  property double lastMessageAt: 0
  property int attempt: 0

  readonly property string socketPath: Quickshell.env("XDG_RUNTIME_DIR") + "/klyric/bridge.sock"

  function clearState() {
    lyricState = null
    ciderConnected = false
  }

  function receive(line) {
    var message = Protocol.parseServerMessage(line)
    if (message === null) return
    if (message.type === "incompatible") {
      connectionState = "incompatible"
      clearState()
      socket.connected = false
    } else if (message.type === "hello") {
      attempt = 0
      connectionState = "connected"
    } else if (connectionState !== "connected") {
      return
    } else if (message.type === "state") {
      lastMessageAt = Date.now()
      ciderConnected = true
      lyricState = message.payload
    } else if (message.type === "state-cleared") {
      if (message.reason === "publisher-disconnected") ciderConnected = false
      lyricState = null
    }
  }

  // An incompatible bridge is tried again too: upgrading KLyric replaces it.
  function connectionLost() {
    clearState()
    if (connectionState !== "incompatible") connectionState = "disconnected"
    if (retry.running) return
    var intervals = [500, 1000, 2000, 5000, 10000, 30000]
    retry.interval = intervals[Math.min(attempt, intervals.length - 1)]
    attempt += 1
    retry.start()
  }

  Timer {
    id: retry
    onTriggered: {
      socket.connected = false
      socket.connected = true
    }
  }

  Socket {
    id: socket
    path: root.socketPath
    connected: true
    parser: SplitParser { onRead: function(line) { root.receive(line) } }
    onConnectedChanged: if (!connected) root.connectionLost()
    onError: root.connectionLost()
  }
}
