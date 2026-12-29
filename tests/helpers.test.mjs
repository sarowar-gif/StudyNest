import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Helpers mirrored from app.js (the app is a browser module, so the pure
// helpers are tested here in isolation and guarded by source assertions).
const localDateStr = (d = new Date()) =>
  d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const plural = (n, one, many) => (n === 1 ? one : many);

test("localDateStr uses local calendar date, not UTC", () => {
  // 00:30 local on 1 Jan must stay 1 Jan in every timezone.
  assert.equal(localDateStr(new Date(2027, 0, 1, 0, 30)), "2027-01-01");
  assert.equal(localDateStr(new Date(2026, 11, 9, 23, 59)), "2026-12-09");
});

test("esc neutralises HTML", () => {
  assert.equal(esc('<script>alert("x")</script>'), "&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;");
  assert.equal(esc(null), "");
});

test("plural picks singular only for one", () => {
  assert.equal(plural(1, "note", "notes"), "note");
  assert.equal(plural(0, "note", "notes"), "notes");
  assert.equal(plural(3, "note", "notes"), "notes");
});

test("homework progress percent", () => {
  const pct = (done, total) => (total ? Math.round((done / total) * 100) : 0);
  assert.equal(pct(1, 3), 33);
  assert.equal(pct(0, 0), 0);
  assert.equal(pct(3, 3), 100);
});

test("app source keeps the fixed behaviours", () => {
  const app = readFileSync(new URL("../app.js", import.meta.url), "utf8");
  assert.match(app, /const localDateStr/);
  assert.doesNotMatch(app, /todayStr = \(\) => new Date\(\)\.toISOString/);
  assert.doesNotMatch(app, /\balert\(/);
  assert.match(app, /function enterDemo/);
  assert.match(app, /ATTACH_MAX = 2 \* 1024 \* 1024/);
  assert.doesNotMatch(app, /loadLearners/);
});

test("index has demo entry and social meta", () => {
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.match(html, /id="demoBtn"/);
  assert.match(html, /property="og:image"/);
  assert.match(html, /rel="icon"/);
  assert.doesNotMatch(html, /All registered learners/);
});

test("stat cards use SVG icons and round controls stay round", () => {
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  const css = readFileSync(new URL("../styles.css", import.meta.url), "utf8");
  assert.equal((html.match(/class="stat-icon"/g) || []).length, 4);
  assert.doesNotMatch(css, /[\u{1F000}-\u{1FAFF}]/u);
  assert.match(css, /\.check\{min-height:26px;min-width:26px;aspect-ratio:1/);
  assert.match(css, /\.colour-swatch\{min-height:32px;min-width:32px;aspect-ratio:1/);
});
