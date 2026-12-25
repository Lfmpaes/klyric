#!/bin/sh
# Installs the packaged release on a system that never had KLyric.
# Requires Docker and the output of `bun run package`.
set -eu

root="$(cd "$(dirname "$0")/../.." && pwd)"
image="klyric-clean-install"
container="klyric-clean-install-$$"

docker build ${KLYRIC_DOCKER_BUILD_FLAGS:-} -t "$image" "$root/tests/clean-install"
trap 'docker rm -f "$container" >/dev/null 2>&1 || true' EXIT HUP INT TERM
# systemd 259 needs cgroup v2, which older hosts do not mount by default.
docker run -d --name "$container" --privileged --cgroupns=private \
  --tmpfs /run --tmpfs /tmp -v "$root:/klyric:ro" "$image" \
  sh -c '[ -f /sys/fs/cgroup/cgroup.controllers ] || mount -t cgroup2 none /sys/fs/cgroup; exec /sbin/init' >/dev/null

attempt=0
until docker exec "$container" test -S /run/user/1100/systemd/private; do
  attempt=$((attempt + 1))
  if [ "$attempt" -ge 30 ]; then
    docker exec "$container" systemctl status user@1100.service --no-pager || docker logs "$container"
    exit 1
  fi
  sleep 1
done

docker exec -u listener \
  -e HOME=/home/listener -e LANG=C.UTF-8 -e QT_QPA_PLATFORM=offscreen \
  -e XDG_CURRENT_DESKTOP=KDE -e XDG_RUNTIME_DIR=/run/user/1100 \
  -w /home/listener "$container" sh /klyric/tests/clean-install/scenario.sh
