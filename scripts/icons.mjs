// Regenerates every app icon from the pixel-art sprite in scripts/pixel-icon.mjs.
//   npm run icons
// Desktop icons go to src-tauri/icons, Android ones to android/app/src/main/res,
// and the browser tab icon to public/favicon.svg.
import { execSync } from "node:child_process";
import { mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { TILE_HEX, encodeIco, iconPng, spriteSvg, statusBarVector } from "./pixel-icon.mjs";

const root = new URL("..", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const run = (cmd) => execSync(cmd, { cwd: root, stdio: "inherit" });
const write = (path, data) => {
  mkdirSync(join(root, path, ".."), { recursive: true });
  writeFileSync(join(root, path), data);
};

// The desktop icons and the favicon are the tomato alone on a transparent
// background, so it sits directly on the taskbar, dock or browser tab.
const bare = { tile: false };

// 1. Master image. Tauri builds the macOS .icns from it.
write("assets/app-icon.png", iconPng(1024, bare));
run("npx tauri icon assets/app-icon.png");

// 2. Sizes that people see most, redrawn at whole-pixel scales so the pixel
//    art stays sharp instead of being resampled from the 1024 px master.
const icons = "src-tauri/icons";
for (const [file, size] of [["32x32.png", 32], ["128x128.png", 128], ["128x128@2x.png", 256]]) {
  write(`${icons}/${file}`, iconPng(size, bare));
}
write(`${icons}/icon.ico`, encodeIco([16, 24, 32, 48, 64, 256].map((size) => ({ size, png: iconPng(size, bare) }))));

// 3. Android launcher icons, also the tomato alone. Android 8 and later build
//    the icon from a background (transparent here) and a foreground layer,
//    then cut it to the launcher's shape; the tomato stays inside the middle
//    72% so round and squircle masks never clip it.
const res = "android/app/src/main/res";
const densities = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
for (const [d, scale] of Object.entries(densities)) {
  const legacy = iconPng(48 * scale, bare);
  write(`${res}/mipmap-${d}/ic_launcher.png`, legacy);
  write(`${res}/mipmap-${d}/ic_launcher_round.png`, legacy);
  write(`${res}/mipmap-${d}/ic_launcher_foreground.png`, iconPng(108 * scale, { tile: false, fit: 0.72 }));
}
const adaptive = `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/ic_launcher_background"/>
    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>
</adaptive-icon>
`;
write(`${res}/mipmap-anydpi-v26/ic_launcher.xml`, adaptive);
write(`${res}/mipmap-anydpi-v26/ic_launcher_round.xml`, adaptive);
// The splash screen keeps a solid navy behind the tomato; a transparent
// splash would show as a black or flickering screen.
write(
  `${res}/values/ic_launcher_background.xml`,
  `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="ic_launcher_background">#00000000</color>
    <color name="splash_background">${TILE_HEX}</color>
</resources>
`,
);
write(`${res}/drawable/ic_stat_sprigtime.xml`, statusBarVector());

// 4. Browser tab icon.
write("public/favicon.svg", spriteSvg("large", bare));

// Tauri also writes phone sets, Windows Store logos and extra sizes that this
// project doesn't use. Keep only the files listed in src-tauri/tauri.conf.json.
const used = new Set(["32x32.png", "128x128.png", "128x128@2x.png", "icon.icns", "icon.ico"]);
for (const name of readdirSync(join(root, icons))) {
  if (!used.has(name)) rmSync(join(root, icons, name), { recursive: true, force: true });
}
console.log("Icons updated. Run `cargo clean --release -p sprigtime` in src-tauri before the next desktop build so it picks them up.");
