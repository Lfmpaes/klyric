# A Plasma 6 system without KLyric, with the real kpackagetool6 and systemd.
FROM oven/bun:1.3.14 AS bun

FROM ubuntu:26.04
RUN apt-get update -qq \
  && DEBIAN_FRONTEND=noninteractive apt-get install -y -qq --no-install-recommends \
    ca-certificates curl dbus-user-session kpackagetool6 libpam-systemd \
    libplasma7 plasma-desktoptheme systemd unzip \
  && rm -rf /var/lib/apt/lists/*
COPY --from=bun /usr/local/bin/bun /usr/local/bin/bun
RUN useradd --create-home --uid 1100 listener \
  && mkdir -p /var/lib/systemd/linger \
  && touch /var/lib/systemd/linger/listener
CMD ["/sbin/init"]
