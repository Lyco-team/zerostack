// Verifies that every locale dictionary in src/lib/i18n.tsx exposes the same key set.
// (lilyco convention: zh/en shape must match before shipping, like locale-build.ts.)
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const src = readFileSync(resolve(root, "src/lib/i18n.tsx"), "utf8");

function objectKeys(name) {
  const start = src.indexOf(`const ${name}: Record<string, string> = {`);
  if (start < 0) throw new Error(`dictionary ${name} not found`);
  const open = src.indexOf("{", start);
  let depth = 0;
  let i = open;
  for (; i < src.length; i++) {
    if (src[i] === "{") depth++;
    else if (src[i] === "}") {
      depth--;
      if (depth === 0) break;
    }
  }
  const body = src.slice(open + 1, i);
  const keys = new Set();
  for (const line of body.split("\n")) {
    const m = line.match(/^\s*"([^"]+)":/);
    if (m) keys.add(m[1]);
  }
  return keys;
}

const zh = objectKeys("zh");
const en = objectKeys("en");
const missingInEn = [...zh].filter((k) => !en.has(k));
const missingInZh = [...en].filter((k) => !zh.has(k));
if (missingInEn.length || missingInZh.length) {
  if (missingInEn.length) console.error("Missing in en:", missingInEn.join(", "));
  if (missingInZh.length) console.error("Missing in zh:", missingInZh.join(", "));
  process.exit(1);
}
console.log(`i18n ok: ${zh.size} keys in zh-CN and en`);
