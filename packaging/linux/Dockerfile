# syntax=docker/dockerfile:1
#
# Builds the Linux packages (.deb, .rpm and AppImage) inside Debian 12, so they
# can be made from Windows or macOS with Docker. From the project folder:
#
#   docker build -f packaging/linux/Dockerfile --target packages --output dist-linux .
#
# The packages land in dist-linux/. Debian 12 is a deliberately older base:
# packages built against it also run on newer distros.

FROM node:22-bookworm AS build

# WebKitGTK and friends, as listed in the Tauri Linux prerequisites.
RUN apt-get update \
 && apt-get install -y --no-install-recommends \
      libwebkit2gtk-4.1-dev build-essential curl wget file \
      libxdo-dev libssl-dev libayatana-appindicator3-dev librsvg2-dev \
 && rm -rf /var/lib/apt/lists/*

RUN curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y --profile minimal
ENV PATH=/root/.cargo/bin:$PATH \
    # The AppImage tools are themselves AppImages; this lets them run without FUSE.
    APPIMAGE_EXTRACT_AND_RUN=1 \
    # linuxdeploy's bundled strip is too old for current libraries.
    NO_STRIP=true

WORKDIR /app

# Install npm packages first so this layer is reused when only the source changes.
COPY package.json package-lock.json .npmrc ./
RUN npm ci --no-audit --no-fund

COPY . .
RUN npx tauri build --bundles deb,rpm,appimage

# Only the finished packages are exported.
FROM scratch AS packages
COPY --from=build /app/src-tauri/target/release/bundle/deb/*.deb /
COPY --from=build /app/src-tauri/target/release/bundle/rpm/*.rpm /
COPY --from=build /app/src-tauri/target/release/bundle/appimage/*.AppImage /
