// Token contrast test (docs/spec/10 §2.1): every text/background pair in styles.css must reach 4.5:1, in light and dark.
// Run: node packages/ui/scripts/contrast.test.mjs
import fs from "node:fs";
const css = fs.readFileSync(new URL("../src/styles.css", import.meta.url), "utf8");
const block = (sel) => Object.fromEntries([...css.split(sel + " {")[1].split("}")[0].matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})/gi)].map((m) => [m[1], m[2]]));
const lum = (h) => { const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
const pairs = [["text", "bg"], ["text", "surface"], ["text", "surface-2"], ["text-muted", "bg"], ["text-muted", "surface"], ["text-muted", "surface-2"],
  ["primary", "bg"], ["primary", "surface"], ["primary", "primary-soft"], ["primary-fg", "primary"], ["highlight-fg", "highlight"],
  ["success", "bg"], ["success", "success-soft"], ["warning", "bg"], ["warning", "warning-soft"], ["danger", "bg"], ["danger", "danger-soft"],
  ["ai", "bg"], ["ai", "ai-soft"], ["sponsored", "sponsored-soft"]];
let failed = 0;
for (const [name, sel] of [["light", ":root"], ["dark", ".dark"]]) {
  const t = block(sel);
  for (const [fg, bg] of pairs) {
    const r = ratio(t[fg], t[bg]);
    if (!(r >= 4.5)) { failed++; console.error(`FAIL ${name}: --${fg} on --${bg} = ${r.toFixed(2)}:1`); }
  }
}
if (failed) process.exit(1);
console.log(`ok: ${pairs.length * 2} token pairs ≥ 4.5:1`);
