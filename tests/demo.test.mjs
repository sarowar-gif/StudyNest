import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Functional demo/calendar test: run app.js against a minimal DOM stub with
// Firebase stubbed out. Regression guard for 2026-12-29 live FAIL where a
// leftover refreshOwnerList() call crashed showApp before refreshAll, so
// demo data, calendar and empty states never rendered.
function loadApp() {
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  let src = readFileSync(new URL("../app.js", import.meta.url), "utf8");
  src = src.replace(/^import[\s\S]*?;\n/gm, "");
  class El {
    constructor(id) {
      this.id = id; this.dataset = {}; this.style = { setProperty() {} };
      this.value = ""; this.textContent = ""; this.innerHTML = "";
      this.checked = false; this.disabled = false; this._cls = new Set();
      const s = this._cls;
      this.classList = {
        add: (...c) => c.forEach((x) => s.add(x)),
        remove: (...c) => c.forEach((x) => s.delete(x)),
        toggle: (c, f) => { f ? s.add(c) : s.delete(c); return s.has(c); },
        contains: (c) => s.has(c),
      };
    }
    setAttribute() {} getAttribute() { return null; }
    addEventListener() {} querySelectorAll() { return []; }
    querySelector() { return null; } closest() { return null; }
    focus() {} reset() {}
    click() { this.onclick && this.onclick({ preventDefault() {}, target: this }); }
  }
  const els = {};
  for (const m of html.matchAll(/id="([^"]+)"/g)) els[m[1]] = new El(m[1]);
  for (const m of html.matchAll(/<[^>]*id="([^"]+)"[^>]*class="([^"]*)"/g))
    m[2].split(/\s+/).forEach((c) => els[m[1]]._cls.add(c));
  for (const m of html.matchAll(/<[^>]*class="([^"]*)"[^>]*id="([^"]+)"/g))
    m[1].split(/\s+/).forEach((c) => els[m[2]]._cls.add(c));
  const g = globalThis;
  g.document = {
    getElementById: (id) => els[id] || null,
    querySelectorAll: () => [], querySelector: () => null,
    addEventListener() {}, documentElement: new El("html"),
    createElement: () => new El("x"), body: new El("body"),
  };
  g.window = { matchMedia: () => ({ matches: false, addEventListener() {} }), scrollTo() {} };
  const storage = {};
  g.localStorage = {
    getItem: (k) => storage[k] ?? null,
    setItem: (k, v) => { storage[k] = v; },
  };
  for (const n of ["initializeApp", "getAuth", "getFirestore",
    "createUserWithEmailAndPassword", "signInWithEmailAndPassword",
    "sendEmailVerification", "sendPasswordResetEmail",
    "reauthenticateWithCredential", "updatePassword", "updateProfile",
    "doc", "setDoc", "getDoc", "getDocs", "collection", "writeBatch", "deleteField"])
    g[n] = () => ({ exists: () => false, data: () => ({}), docs: [] });
  g.fbSignOut = async () => {};
  g.EmailAuthProvider = { credential: () => ({}) };
  let authCb = null;
  g.onAuthStateChanged = (a, cb) => { authCb = cb; };
  eval(src);
  return { els, authCb, storage };
}

test("demo entry populates sample data, calendar and report", () => {
  const { els, authCb, storage } = loadApp();
  authCb(null);
  els.demoBtn.click();
  assert.equal(String(els.statProgrammes.textContent), "2");
  assert.equal(String(els.statNotes.textContent), "2");
  assert.match(els.progGrid.innerHTML, /Computer Engineering \(sample\)/);
  assert.match(els.notesGrid.innerHTML, /Limits — sample note/);
  assert.match(els.hwList.innerHTML, /Chapter 3 exercises \(sample\)/);
  assert.match(els.goalList.innerHTML, /Finish 12 chapters \(sample\)/);
  assert.match(els.resList.innerHTML, /Sample resource link/);
  assert.ok(els.emptyHome._cls.has("hidden"), "empty home hidden in demo");
  assert.ok(!els.homeContent._cls.has("hidden"), "home content shown in demo");
  // Calendar renders month heading + 42 day cells + sample exam chip.
  assert.match(els.calTitle.textContent, /\w+ \d{4}/);
  assert.equal((els.calGrid.innerHTML.match(/cal-day[ "]/g) || []).length >= 42, true);
  assert.match(els.calGrid.innerHTML, /Sample exam|Chapter 3 exercises/);
  assert.notEqual(els.repStudy.textContent, "0 min");
  // Demo must not write account data to localStorage.
  assert.deepEqual(Object.keys(storage).filter((k) => k.startsWith("studynest:fb:demo")), []);
});

test("demo exit and re-entry reseeds sample data", () => {
  const { els, authCb } = loadApp();
  authCb(null);
  els.demoBtn.click();
  els.demoExitBtn.click();
  els.demoBtn.click();
  assert.equal(String(els.statProgrammes.textContent), "2");
  assert.match(els.progGrid.innerHTML, /IELTS Preparation \(sample\)/);
  assert.match(els.calTitle.textContent, /\w+ \d{4}/);
});

test("no leftover owner-list call can crash showApp again", () => {
  const app = readFileSync(new URL("../app.js", import.meta.url), "utf8");
  assert.doesNotMatch(app, /refreshOwnerList/);
  assert.match(app, /One broken panel must never blank/);
});
