// Lists the licence of every npm package that ships in the app (production
// dependencies, recursively) and flags anything that isn't a known FOSS licence.
//   node scripts/check-licenses.mjs
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const FOSS = new Set([
  "MIT", "ISC", "BSD-2-Clause", "BSD-3-Clause", "0BSD", "Apache-2.0", "MPL-2.0",
  "OFL-1.1", "Unlicense", "CC0-1.0", "BlueOak-1.0.0", "Python-2.0", "Zlib",
]);

// A licence expression like "(MIT OR Apache-2.0)" is fine if any option is
// FOSS, but with AND every part has to be.
function isFoss(expr) {
  return String(expr)
    .replace(/[()]/g, "")
    .split(/\s+OR\s+/)
    .some((option) => option.split(/\s+AND\s+/).every((id) => FOSS.has(id.trim())));
}

const tree = JSON.parse(execSync("npm ls --omit=dev --all --json", { encoding: "utf8", maxBuffer: 64 << 20 }));
const seen = new Map();

function walk(deps) {
  for (const [name, info] of Object.entries(deps ?? {})) {
    if (seen.has(name)) continue;
    let license = "UNKNOWN";
    try {
      const pkg = JSON.parse(readFileSync(join("node_modules", name, "package.json"), "utf8"));
      license = typeof pkg.license === "string" ? pkg.license : pkg.license?.type ?? "UNKNOWN";
    } catch {
      // Not hoisted to the top level; the version npm reported is enough for the list.
    }
    seen.set(name, license);
    walk(info.dependencies);
  }
}
walk(tree.dependencies);

const byLicense = {};
for (const [name, lic] of seen) (byLicense[lic] ??= []).push(name);
for (const [lic, names] of Object.entries(byLicense).sort()) {
  console.log(`${isFoss(lic) ? "ok " : "!! "} ${lic} (${names.length}): ${names.sort().join(", ")}`);
}

const bad = [...seen].filter(([, lic]) => !isFoss(lic));
console.log(bad.length ? `\n${bad.length} package(s) need a look.` : `\nAll ${seen.size} runtime packages use FOSS licences.`);
process.exitCode = bad.length ? 1 : 0;
