#!/bin/sh
# Installs the .deb in a clean Debian container, starts the app on a virtual
# screen and saves a screenshot, to check the Linux build really runs.
# Run from the project folder after `npm run linux:docker`:
#
#   docker run --rm -v "$PWD/dist-linux:/pkgs" -v "$PWD/packaging/linux:/scripts" \
#     debian:bookworm sh /scripts/smoke-test.sh
#
# The screenshot is written to dist-linux/linux-screenshot.png.
set -eu

apt-get update -qq
apt-get install -y -qq --no-install-recommends xvfb xauth dbus-x11 imagemagick >/dev/null
# apt pulls in WebKitGTK and the other runtime libraries the package depends on.
apt-get install -y -qq /pkgs/*.deb >/dev/null

BIN=$(dpkg -L "$(dpkg-deb -f /pkgs/*.deb Package)" | grep '^/usr/bin/' | head -n 1)
echo "installed: $BIN"

# Software rendering: the container has no GPU.
export WEBKIT_DISABLE_COMPOSITING_MODE=1 WEBKIT_DISABLE_DMABUF_RENDERER=1 LIBGL_ALWAYS_SOFTWARE=1

xvfb-run -a -s "-screen 0 1280x820x24" dbus-run-session -- sh -c "
  \"$BIN\" > /tmp/app.log 2>&1 &
  APP=\$!
  sleep 20
  import -window root /pkgs/linux-screenshot.png
  if kill -0 \$APP 2>/dev/null; then echo 'app still running after 20 s: OK'; else echo 'app exited early'; cat /tmp/app.log; exit 1; fi
  kill \$APP
"
echo "screenshot saved"
