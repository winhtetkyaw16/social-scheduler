import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, sep } from "node:path";
import { fileURLToPath } from "node:url";

const src = (rel) => readFileSync(new URL(rel, import.meta.url), "utf8");
const root = fileURLToPath(new URL(".", import.meta.url));
// The Create post preview keeps its own legacy look; Win asked for it to stay as it was.
const PREVIEW = new Set(["PostPreviews.jsx", "previewLayout.js", "igFrame.js", "LivePreview.jsx", "composer-v2.css", "preview-legacy.css"]);

function files(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) files(p, out);
    else if (/\.(css|jsx|js)$/.test(name) && !/\.test\./.test(name) && !PREVIEW.has(name)) out.push(p);
  }
  return out;
}

test("fix19: accent is solid blue-slate; no gradient token at the source", () => {
  const tokens = src("./theme/tokens.css");
  assert.doesNotMatch(tokens, /--grad\s*:/);
  assert.doesNotMatch(tokens, /--grad-hover\s*:/);
  const [light, dark] = tokens.split("[data-theme=dark], html.dark {");
  assert.match(light, /--primary: #2563EB;/);
  assert.match(light, /--primary-hover: #1D4ED8;/);
  assert.match(light, /--primary-active: #1E40AF;/);
  assert.match(dark, /--primary: #2563EB;/);
  assert.match(dark, /--primary-hover: #3B82F6;/);
  for (const t of [light, dark]) assert.doesNotMatch(t, /#4F46E5|#7C3AED|#6366F1|#4338CA|#818CF8|rgba\(79, ?70, ?229/i);
});

test("fix19: nothing outside the preview reads the gradient or hard-codes the old purple gradient", () => {
  for (const f of files(root)) {
    const s = readFileSync(f, "utf8");
    const rel = f.slice(root.length).split(sep).join("/");
    if (rel === "bs/blue-slate.css") continue; // checked line by line below (.c2-pv only)
    assert.doesNotMatch(s, /var\(--grad/, rel);
    assert.doesNotMatch(s, /linear-gradient\(135deg,\s*#4F46E5,\s*#7C3AED\)/i, rel);
  }
  const bs = src("./bs/blue-slate.css");
  assert.match(bs, /\.scd \.btn-primary, \.scd \.btn-grad \{ background: var\(--primary\);[^}]*box-shadow: none/);
  assert.match(bs, /\.scd \.btn-primary:hover:not\(:disabled\)[^{]*\{ background: var\(--primary-hover\)/);
  assert.match(bs, /\.scd \.btn-primary:active:not\(:disabled\)[^{]*\{ background: var\(--primary-active\)/);
  // The only gradient left in blue-slate.css is the preview panel's own (.c2-pv) legacy token.
  for (const line of bs.split(/\r?\n/).filter((l) => /#7C3AED/i.test(l))) assert.match(line, /\.c2-pv/);
});

test("fix19: composer drag-over tint is neutral slate, not blue", () => {
  const css = src("./bs/screens.css");
  const drop = css.split(/\r?\n/).filter((l) => /\.ed-drop/.test(l) && !/no-drop/.test(l)).join("\n");
  assert.match(drop, /outline: 1\.5px dashed #94A3B8/);
  assert.match(drop, /color: #475569/);
  assert.match(drop, /outline-color: #64748B/);
  assert.match(drop, /color: #CBD5E1/);
  assert.doesNotMatch(drop, /37, 99, 235|59, 130, 246|#1D4ED8|#BFDBFE/);
});
