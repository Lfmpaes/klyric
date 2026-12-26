#!/bin/sh
# Runs inside the clean container as a regular user. See run.sh.
set -eu

export KLYRIC_GITHUB_API_BASE="http://127.0.0.1:8099"
klyric="$HOME/.local/bin/klyric"
bridge="$HOME/.local/bin/klyric-bridge"
widget="$HOME/.local/share/plasma/plasmoids/dev.luizpaes.klyric"

fail() {
  printf 'FAIL: %s\n' "$1" >&2
  systemctl --user status klyric-bridge.service --no-pager >&2 || true
  exit 1
}

step() {
  printf '\n== %s\n' "$1"
}

install_klyric() {
  bash < /klyric/install.sh || fail "the installer exited with an error"
}

check_installed() {
  systemctl --user is-active --quiet klyric-bridge.service || fail "the bridge is not running"
  systemctl --user is-enabled --quiet klyric-bridge.service || fail "the bridge is not enabled"
  curl -fsS http://127.0.0.1:37654/health >/dev/null || fail "the bridge does not answer"
  [ -S "$XDG_RUNTIME_DIR/klyric/bridge.sock" ] || fail "the bridge does not serve its local socket"
  kpackagetool6 --type Plasma/Applet --list 2>/dev/null | grep -q dev.luizpaes.klyric || fail "Plasma does not list the widget"
  [ -f "$HOME/.config/cider/plugins/dev.luizpaes.klyric/plugin.js" ] || fail "the Cider plugin is missing"
  "$klyric" version >/dev/null || fail "the klyric command does not run"
}

check_removed() {
  for path in "$klyric" "$bridge" "$widget" "$HOME/.config/cider/plugins/dev.luizpaes.klyric"; do
    [ ! -e "$path" ] || fail "$path was not removed"
  done
}

bun /klyric/tests/clean-install/release-server.ts &
trap 'kill $!' EXIT
until curl -fsS "$KLYRIC_GITHUB_API_BASE/repos/Lfmpaes/klyric/releases/latest" >/dev/null 2>&1; do sleep 0.2; done

step "First installation"
[ ! -e "$HOME/.config/klyric" ] || fail "the system is not clean"
install_klyric
check_installed
token="$("$bridge" token show)"

step "Installing again keeps the token"
install_klyric
check_installed
[ "$("$bridge" token show)" = "$token" ] || fail "the token changed"

step "klyric update"
"$klyric" update || fail "the update exited with an error"
check_installed

step "Recovering an installation without its widget"
rm -rf "$widget"
install_klyric
check_installed

step "Uninstalling without the widget"
rm -rf "$widget"
"$klyric" uninstall || fail "uninstall exited with an error"
check_removed
[ -f "$HOME/.config/klyric/publisher-token" ] || fail "uninstall removed the settings"

step "Installing after a purge"
install_klyric
"$klyric" uninstall --purge || fail "purge exited with an error"
check_removed
[ ! -e "$HOME/.config/klyric" ] || fail "purge kept the settings"
install_klyric
check_installed

printf '\nClean installation scenarios passed.\n'
