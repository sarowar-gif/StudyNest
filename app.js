// StudyNest — app logic.
import { initializeApp } from "https://www.gstatic.com/firebasejs/11.1.0/firebase-app.js";
import {
  getAuth, onAuthStateChanged, createUserWithEmailAndPassword,
  signInWithEmailAndPassword, signOut as fbSignOut, sendEmailVerification,
  sendPasswordResetEmail, reauthenticateWithCredential, EmailAuthProvider,
  updatePassword, updateProfile, connectAuthEmulator,
} from "https://www.gstatic.com/firebasejs/11.1.0/firebase-auth.js";
import {
  getFirestore, doc, setDoc, getDoc, getDocs, collection,
  writeBatch, deleteField, connectFirestoreEmulator,
} from "https://www.gstatic.com/firebasejs/11.1.0/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyDbxX69RYq_HzI0CeUZ0w2e_b5WfbON0YA",
  authDomain: "studynest-bd.firebaseapp.com",
  projectId: "studynest-bd",
  storageBucket: "studynest-bd.firebasestorage.app",
  messagingSenderId: "28289067292",
  appId: "1:28289067292:web:bd69c8fc34b444f21532d9",
  measurementId: "G-SJS6WK1J27",
};
const fbApp = initializeApp(firebaseConfig);
const auth = getAuth(fbApp);
const db = getFirestore(fbApp);

const OWNER_EMAIL = "ananda127499@gmail.com";
function isOwnerUser(email) {
  return email === OWNER_EMAIL;
}
const $ = (id) => document.getElementById(id);
const store = {
  read(key, fallback) { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } },
  write(key, value) { localStorage.setItem(key, JSON.stringify(value)); },
};

let fbUser = null; // the Firebase Auth user object

// Friendly words for Firebase sign-in problems.
function friendlyAuthError(e) {
  const code = e?.code || "";
  if (code === "auth/email-already-in-use") return "An account with this email already exists. Sign in instead.";
  if (code === "auth/invalid-email") return "That email address does not look right. Please check it.";
  if (code === "auth/weak-password") return "Password must be at least 8 characters.";
  if (code === "auth/user-not-found" || code === "auth/wrong-password" || code === "auth/invalid-credential") return "Wrong email or password. Try again.";
  if (code === "auth/too-many-requests") return "Too many tries. Please wait a little while and try again.";
  if (code === "auth/network-request-failed") return "No internet connection. Please check your connection and try again.";
  return e?.message || "Something went wrong. Please try again.";
}
// Email verification banner: shown until the email is verified.
function refreshVerifyBanner() {
  const show = !!fbUser && !fbUser.emailVerified && !demoMode;
  $("verifyBanner").classList.toggle("hidden", !show);
  if (show) $("verifyEmail").textContent = fbUser.email;
}
$("verifyResendBtn").onclick = async () => {
  try {
    await sendEmailVerification(fbUser);
    $("verifyNote").textContent = "Sent again — check your inbox (and spam folder).";
  } catch (err) {
    $("verifyNote").textContent = friendlyAuthError(err);
  }
  $("verifyNote").classList.remove("hidden");
};
$("verifyCheckBtn").onclick = async () => {
  try {
    await fbUser.reload();
    if (currentUser) currentUser.emailVerified = fbUser.emailVerified;
    refreshVerifyBanner();
  } catch (err) {
    $("verifyNote").textContent = friendlyAuthError(err);
    $("verifyNote").classList.remove("hidden");
  }
};
// Hosted colour palette:
const ITEM_COLOURS = [
  { name: "No colour", hex: "" },
  { name: "Blue", hex: "#3b5bdb" },
  { name: "Teal", hex: "#14b8a6" },
  { name: "Green", hex: "#22c55e" },
  { name: "Amber", hex: "#f59e0b" },
  { name: "Rust", hex: "#c2410c" },
  { name: "Pink", hex: "#ec4899" },
  { name: "Plum", hex: "#9333a6" },
  { name: "Slate", hex: "#64748b" },
];
const PROG_COLOURS = ["#3b5bdb", "#14b8a6", "#22c55e", "#f59e0b", "#c2410c", "#ec4899", "#9333a6", "#64748b"];
const PROG_PRESETS = ["General", "Computer Science", "Data Science", "Artificial Intelligence", "Robotics", "Software Engineering"];
// Old kit colours mapped onto the hosted palette.
const OLD_COLOUR_MAP = { "#a855f7": "#9333a6", "#f97316": "#c2410c", "#ef4444": "#64748b" };
function normaliseColour(c) { return OLD_COLOUR_MAP[c] || c || ""; }
function colourName(hex) { return (ITEM_COLOURS.find((c) => c.hex === hex) || {}).name || ""; }

const localDateStr = (d = new Date()) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
const todayStr = () => localDateStr();
let demoMode = false;
let toastTimer = null;
function toast(msg) {
  const el = document.getElementById("toast");
  if (!el) return;
  el.textContent = msg;
  el.classList.remove("hidden");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add("hidden"), 4500);
}
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const initials = (name) => (name || "?").trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase() || "?";
const fmtDateLong = (ds) => { try { return new Date(ds + "T00:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }); } catch { return ds || ""; } };

let mode = "signin"; // "create" or "signin" — Sign in opens by default on every load
let offlineMode = false; // true when Firestore could not be reached (local copy used)
let currentUser = null; // set by Firebase Authentication (see enterApp)
let pendingAuthMessage = ""; // a message to show on the sign-in screen
let hubTab = "home";


const themeMedia = window.matchMedia("(prefers-color-scheme: dark)");
function themeKey(uid) { return `studynest:fb:${uid}:theme-mode`; }
function savedThemeChoice() {
  if (currentUser) {
    const perAccount = store.read(themeKey(currentUser.uid), null);
    if (perAccount) return perAccount;
  }
  return store.read("studynest:theme", "system");
}
const MODE_ICONS = {
  light: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
  dark: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>',
  system: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8M12 17v4"/></svg>',
};
function applyTheme(choice) {
  const dark = choice === "dark" || (choice === "system" && themeMedia.matches);
  document.documentElement.setAttribute("data-theme", dark ? "dark" : "light");
  const icon = $("modeBtnIcon");
  if (icon) icon.innerHTML = MODE_ICONS[choice] || MODE_ICONS.system;
  document.querySelectorAll("#modeMenu .mode-option").forEach((b) =>
    b.classList.toggle("active", b.dataset.modeChoice === choice));
  // Keep the Mode section in the hamburger menu in sync
  document.querySelectorAll("[data-theme-choice]").forEach((b) =>
    b.classList.toggle("active", b.dataset.themeChoice === choice));
}
function setTheme(choice) {
  if (currentUser) {
    store.write(themeKey(currentUser.uid), choice);
    scheduleSettingsSync(); // so the mode follows the account to any device
  }
  store.write("studynest:theme", choice); // so the sign-in page keeps the last choice too
  applyTheme(choice);
}
themeMedia.addEventListener("change", () => { if (savedThemeChoice() === "system") applyTheme("system"); });
document.querySelectorAll("[data-theme-choice]").forEach((b) => b.onclick = () => setTheme(b.dataset.themeChoice));
document.querySelectorAll("#modeMenu .mode-option").forEach((b) => b.onclick = () => { setTheme(b.dataset.modeChoice); closeModeMenu(); });
$("modeBtn").onclick = (e) => {
  e.stopPropagation();
  const menu = $("modeMenu");
  const open = menu.classList.toggle("hidden");
  $("modeBtn").setAttribute("aria-expanded", String(!open));
};
function closeModeMenu() {
  $("modeMenu").classList.add("hidden");
  $("modeBtn").setAttribute("aria-expanded", "false");
}
document.addEventListener("click", (e) => {
  if (!e.target.closest(".mode-wrap")) closeModeMenu();
});
applyTheme(savedThemeChoice());

// ---- Auth ----
function setMode(m) {
  mode = m;
  $("tabCreate").classList.toggle("active", m === "create");
  $("tabSignin").classList.toggle("active", m === "signin");
  $("nameField").classList.toggle("hidden", m === "signin");
  $("confirmField").classList.toggle("hidden", m === "signin");
  $("authPass2").required = m === "create";
  $("authTitle").textContent = m === "create" ? "Create your StudyNest account" : "Welcome back to StudyNest";
  $("authSub").textContent = m === "create" ? "One account for all your programmes, notes and homework." : "Sign in to see your programmes, notes and homework.";
  $("authSubmit").textContent = m === "create" ? "Create my account" : "Sign in";
  $("switchText").textContent = m === "create" ? "Already have an account?" : "New to StudyNest?";
  $("switchLink").textContent = m === "create" ? "Sign in" : "Create account";
  $("authError").classList.add("hidden");
}
$("tabCreate").onclick = () => setMode("create");
$("tabSignin").onclick = () => setMode("signin");
$("switchLink").onclick = (e) => { e.preventDefault(); setMode(mode === "create" ? "signin" : "create"); };

// Show / hide password (eye button)
document.querySelectorAll(".eye").forEach((btn) => {
  btn.onclick = () => {
    const input = $(btn.dataset.eye);
    const show = input.type === "password";
    input.type = show ? "text" : "password";
    btn.setAttribute("aria-label", show ? "Hide password" : "Show password"); btn.classList.toggle("eye-on", show);
  };
});



$("authForm").onsubmit = async (e) => {
  e.preventDefault();
  const name = $("authName").value.trim();
  const email = $("authEmail").value.trim().toLowerCase();
  const pass = $("authPass").value;
  const pass2 = $("authPass2").value;
  const fail = (msg) => { const el = $("authError"); el.textContent = msg; el.classList.remove("hidden"); $("authOk").classList.add("hidden"); };
  const ok = (msg) => { const el = $("authOk"); el.textContent = msg; el.classList.remove("hidden"); $("authError").classList.add("hidden"); };
  $("authError").classList.add("hidden");
  $("authOk").classList.add("hidden");
  if (pass.length < 8) return fail("Password must be at least 8 characters.");
  $("authSubmit").disabled = true;
  try {
    if (mode === "create") {
      if (!name) return fail("Please enter your name.");
      if (pass !== pass2) return fail("Passwords do not match. Please type the same password twice.");
      const cred = await createUserWithEmailAndPassword(auth, email, pass);
      await updateProfile(cred.user, { displayName: name });
      await sendEmailVerification(cred.user);
      ok("Account created. We sent a verification email to " + email + " — please check your inbox.");
      enterApp(cred.user, name);
    } else {
      const cred = await signInWithEmailAndPassword(auth, email, pass);
      enterApp(cred.user, "");
    }
  } catch (err) {
    fail(friendlyAuthError(err));
  } finally {
    $("authSubmit").disabled = false;
  }
};

// "Forgot password?" — Firebase sends a reset link to the email typed above.
$("forgotLink").onclick = async (e) => {
  e.preventDefault();
  const email = $("authEmail").value.trim().toLowerCase();
  const fail = (msg) => { const el = $("authError"); el.textContent = msg; el.classList.remove("hidden"); $("authOk").classList.add("hidden"); };
  const ok = (msg) => { const el = $("authOk"); el.textContent = msg; el.classList.remove("hidden"); $("authError").classList.add("hidden"); };
  if (!email) return fail("Type your email above first, then tap Forgot password.");
  try {
    await sendPasswordResetEmail(auth, email);
    ok("Password reset email sent to " + email + ". Check your inbox.");
  } catch (err) {
    fail(friendlyAuthError(err));
  }
};

// Open the app for a signed-in user: load their data, then show the hub.
let loadPromise = null;
let loadUid = null;
function enterApp(user, fallbackName) {
  if (demoMode) return Promise.resolve(); // demo data must never be overwritten by account load
  if (loadPromise && loadUid === user.uid) return loadPromise;
  loadUid = user.uid;
  fbUser = user;
  loadPromise = (async () => {
    offlineMode = false;
    try {
      const res = await loadUserData(user, fallbackName);
      if (demoMode || res.aborted) return;
      if (res.removed) {
        pendingAuthMessage = "This account was removed by the owner of StudyNest.";
        try { await fbSignOut(auth); } catch (e) { /* already signed out */ }
        return;
      }
      applyTheme(savedThemeChoice());
      showApp();
    } catch (e) {
      if (demoMode) return;
      console.warn("StudyNest: could not load from Firestore, using this device's saved copy.", e);
      currentUser = {
        uid: user.uid, email: user.email,
        name: user.displayName || fallbackName || "",
        created: "", profile: null, emailVerified: user.emailVerified,
      };
      for (const kind of SYNCED_KINDS) cache[kind] = readMirror(kind, []);
      cache.pageattachments = readMirror("pageattachments", []);
      cache.studylog = readMirror("studylog", {});
      cache.timersettings = readMirror("timersettings", { study: 60, break: 5 });
      applyTheme(savedThemeChoice());
      showApp();
      showSyncBanner();
    }
  })();
  return loadPromise;
}

$("logoutBtn").onclick = async () => {
  if (demoMode) { exitDemo(); return; }
  try { await fbSignOut(auth); } catch (e) { console.warn("sign out failed", e); }
  fbUser = null;
  currentUser = null;
  applyTheme(savedThemeChoice());
  showAuth();
};

// Change password (Account tab): Firebase checks the current password first.
$("changePassForm").onsubmit = async (e) => {
  e.preventDefault();
  if (demoMode) { toast("Demo mode: create an account to change a password."); return; }
  const fail = (msg) => { const el = $("cpError"); el.textContent = msg; el.classList.remove("hidden"); $("cpOk").classList.add("hidden"); };
  const current = $("cpCurrent").value;
  const next = $("cpNew").value;
  const next2 = $("cpNew2").value;
  if (next.length < 8) return fail("New password must be at least 8 characters.");
  if (next !== next2) return fail("New passwords do not match. Please type the same password twice.");
  try {
    const cred = EmailAuthProvider.credential(currentUser.email, current);
    await reauthenticateWithCredential(fbUser, cred);
    await updatePassword(fbUser, next);
  } catch (err) {
    return fail(friendlyAuthError(err));
  }
  e.target.reset();
  $("cpError").classList.add("hidden");
  $("cpOk").classList.remove("hidden");
};

// ---- Data: programmes, notes, homework, goals, resources, study time ----
// Every learner's data lives in Cloud Firestore under users/{uid}/.
// The page reads and writes a fast in-memory copy (cache) and saves every
// change to Firestore a moment later, so the app stays instant.
// A backup copy is also kept in this browser (localStorage): if Firestore
// cannot be reached, the app keeps working from the backup and syncs later.
// Attachments never go to Firestore (documents are too small for files).
const SYNCED_KINDS = ["programmes", "notes", "homework", "goals", "resources", "dates", "timersessions"];
const LOCAL_ONLY_KINDS = ["pageattachments"]; // attachment-only: this browser only
const SINGLETON_KINDS = ["studylog", "timersettings"];
let cache = {}; // kind -> items (array) or object (singletons)
let lastSynced = {}; // kind -> Map(id -> stripped JSON) for cheap change checks
let kindSyncTimers = {};
let learners = []; // kept empty: learner data is private per account

// 1 note / 2 notes (and the same for other counted words).
const plural = (n, one, many) => (n === 1 ? one : many);

// Firestore documents are at most 1 MB, so files never go there.
function stripForCloud(item) {
  if (!item || typeof item !== "object") return item;
  const out = {};
  for (const [k, v] of Object.entries(item)) {
    if (k === "attachments" || k === "file" || v === undefined) continue;
    out[k] = v;
  }
  return out;
}

// Backup copy in this browser (localStorage), per account.
function mirrorKey(kind) { return `studynest:fb:${fbUser ? fbUser.uid : "anon"}:${kind}`; }
function writeMirror(kind, value) {
  if (demoMode) return true;
  try { store.write(mirrorKey(kind), value); return true; }
  catch (e) {
    try { store.write(mirrorKey(kind), Array.isArray(value) ? value.map(stripForCloud) : value); return true; }
    catch (e2) { return false; }
  }
}
function readMirror(kind, fallback) { return store.read(mirrorKey(kind), fallback); }

// Kinds whose online save failed: try again after the next sign-in.
function pendingKey() { return `studynest:fb:${fbUser ? fbUser.uid : "anon"}:syncpending`; }
function markSyncPending(kind) {
  try { const list = new Set(store.read(pendingKey(), [])); list.add(kind); store.write(pendingKey(), [...list]); } catch { /* ignore */ }
}
function clearSyncPending(kind) {
  try { store.write(pendingKey(), store.read(pendingKey(), []).filter((k) => k !== kind)); } catch { /* ignore */ }
}
function readPendingKinds() { try { return store.read(pendingKey(), []); } catch { return []; } }

// "You are offline" bar at the top of the app.
function showSyncBanner() { offlineMode = true; $("syncBanner").classList.remove("hidden"); }
function hideSyncBanner() { offlineMode = false; $("syncBanner").classList.add("hidden"); }

// Read the in-memory copy (fast, synchronous — the whole app uses this).
const getAll = (kind) => cache[kind] ?? [];
// Save: update the in-memory copy + backup, then save online a moment later.
const saveAll = (kind, items) => {
  if (!currentUser) return;
  cache[kind] = items;
  writeMirror(kind, items);
  if (SYNCED_KINDS.includes(kind)) scheduleKindSync(kind);
  if (kind === "programmes" || kind === "notes" || kind === "homework") scheduleCountsSync();
};
function scheduleKindSync(kind) {
  clearTimeout(kindSyncTimers[kind]);
  kindSyncTimers[kind] = setTimeout(() => syncKind(kind), 400);
}
async function syncKind(kind) {
  if (!fbUser || !currentUser) return;
  const items = cache[kind] || [];
  const prev = lastSynced[kind] || new Map();
  const next = new Map();
  const colRef = collection(db, "users", fbUser.uid, kind);
  const batch = writeBatch(db);
  let ops = 0;
  for (const item of items) {
    const stripped = stripForCloud(item);
    const json = JSON.stringify(stripped);
    next.set(item.id, json);
    if (prev.get(item.id) !== json) { batch.set(doc(colRef, item.id), stripped); ops++; }
  }
  for (const id of prev.keys()) {
    if (!next.has(id)) { batch.delete(doc(colRef, id)); ops++; }
  }
  if (ops === 0) { lastSynced[kind] = next; return; }
  try {
    await batch.commit();
    lastSynced[kind] = next;
    clearSyncPending(kind);
  } catch (e) {
    console.warn("StudyNest: could not save " + kind + " online yet", e);
    markSyncPending(kind);
    showSyncBanner();
  }
}

// Singletons: study log, timer settings, theme.
let singletonTimers = {};
function scheduleSingletonSync(kind) {
  clearTimeout(singletonTimers[kind]);
  singletonTimers[kind] = setTimeout(() => syncSingleton(kind), 400);
}
async function syncSingleton(kind) {
  if (!fbUser || !currentUser) return;
  try {
    if (kind === "studylog") await setDoc(doc(db, "users", fbUser.uid, "meta", "studylog"), { days: cache.studylog || {} });
    if (kind === "timersettings") await setDoc(doc(db, "users", fbUser.uid, "meta", "timersettings"), cache.timersettings || { study: 60, break: 5 });
    clearSyncPending(kind);
  } catch (e) {
    console.warn("StudyNest: could not save " + kind + " online yet", e);
    markSyncPending(kind);
    showSyncBanner();
  }
}
let settingsTimer = null;
function scheduleSettingsSync() {
  if (!fbUser || !currentUser) return;
  clearTimeout(settingsTimer);
  settingsTimer = setTimeout(async () => {
    try {
      await setDoc(doc(db, "users", fbUser.uid, "meta", "settings"), { theme: savedThemeChoice() }, { merge: true });
    } catch (e) { console.warn("StudyNest: could not save theme online yet", e); }
  }, 500);
}

// Totals shown on the Owner panel (kept on the learner's own profile doc).
function computeOwnCounts() {
  const hw = getAll("homework");
  return { programmes: getAll("programmes").length, notes: getAll("notes").length, homework: hw.length, homeworkDone: hw.filter((h) => h.done).length };
}
let countsTimer = null;
function scheduleCountsSync() {
  if (!fbUser || !currentUser) return;
  clearTimeout(countsTimer);
  countsTimer = setTimeout(async () => {
    try {
      await setDoc(doc(db, "users", fbUser.uid), { counts: computeOwnCounts() }, { merge: true });
    } catch (e) { console.warn("StudyNest: could not save totals online yet", e); }
  }, 600);
}

// How many programmes / notes / homework one learner has.
function userDataCounts(email) {
  if (currentUser && email === currentUser.email) return computeOwnCounts();
  return { programmes: 0, notes: 0, homework: 0, homeworkDone: 0 };
}

const progMap = () => Object.fromEntries(getAll("programmes").map((p) => [p.id, p]));
const firstName = () => (currentUser.name || "").split(" ")[0] || currentUser.name;
const isOwner = () => !!currentUser && isOwnerUser(currentUser.email);

// Merge this browser's saved attachments back into items loaded online.
function mergeLocalAttachments(kind, items) {
  const mirror = readMirror(kind, []);
  if (!Array.isArray(mirror) || !mirror.length) return items;
  const byId = new Map(mirror.map((m) => [m.id, m]));
  return items.map((it) => {
    const m = byId.get(it.id);
    if (!m) return it;
    const out = { ...it };
    if (m.attachments) out.attachments = m.attachments;
    if (m.file) out.file = m.file;
    return out;
  });
}

// Load the signed-in learner's data from Firestore.
// Returns { removed: true } if the owner removed this account.
async function loadUserData(user, fallbackName) {
  const uid = user.uid;
  const userRef = doc(db, "users", uid);
  let snap = await getDoc(userRef);
  if (!snap.exists()) {
    await setDoc(userRef, {
      name: fallbackName || user.displayName || "",
      email: user.email,
      created: new Date().toISOString(),
      profile: null,
      counts: { programmes: 0, notes: 0, homework: 0, homeworkDone: 0 },
    });
    snap = await getDoc(userRef);
  }
  const data = snap.data() || {};
  if (data.removed === true) return { removed: true };
  currentUser = {
    uid, email: user.email,
    name: data.name || user.displayName || fallbackName || "",
    created: data.created || "",
    profile: data.profile || null,
    emailVerified: user.emailVerified,
  };
  const pending = readPendingKinds();
  const stashed = {};
  for (const kind of pending) stashed[kind] = readMirror(kind, null);
  for (const kind of SYNCED_KINDS) {
    if (demoMode) return { aborted: true };
    const qs = await getDocs(collection(db, "users", uid, kind));
    if (demoMode) return { aborted: true };
    const items = qs.docs.map((d) => ({ ...d.data(), id: d.id }));
    cache[kind] = mergeLocalAttachments(kind, items);
    lastSynced[kind] = new Map(items.map((it) => [it.id, JSON.stringify(stripForCloud(it))]));
    writeMirror(kind, cache[kind]);
  }
  cache.pageattachments = readMirror("pageattachments", []);
  const slog = await getDoc(doc(db, "users", uid, "meta", "studylog"));
  cache.studylog = slog.exists() ? (slog.data().days || {}) : {};
  const ts = await getDoc(doc(db, "users", uid, "meta", "timersettings"));
  cache.timersettings = ts.exists()
    ? { study: ts.data().study ?? 60, break: ts.data().break ?? 5 }
    : { study: 60, break: 5 };
  writeMirror("studylog", cache.studylog);
  writeMirror("timersettings", cache.timersettings);
  const st = await getDoc(doc(db, "users", uid, "meta", "settings"));
  if (st.exists() && st.data().theme) {
    store.write(themeKey(uid), st.data().theme);
    store.write("studynest:theme", st.data().theme);
  }
  if (demoMode) return { aborted: true };
  await loadMotivation();
  if (demoMode) return { aborted: true };
  for (const kind of pending) {
    if (stashed[kind] === null || stashed[kind] === undefined) continue;
    if (SYNCED_KINDS.includes(kind)) {
      cache[kind] = stashed[kind];
      writeMirror(kind, cache[kind]);
      await syncKind(kind);
    } else if (kind === "studylog" || kind === "timersettings") {
      cache[kind] = stashed[kind];
      writeMirror(kind, cache[kind]);
      await syncSingleton(kind);
    }
  }
  if (readPendingKinds().length === 0) hideSyncBanner();
  return { removed: false };
}


// All subjects the user has typed anywhere — used only as suggestions.
function allSubjects() {
  const set = new Set();
  getAll("programmes").forEach((p) => (p.subjects || []).forEach((s) => set.add(s)));
  getAll("notes").forEach((n) => n.subject && set.add(n.subject));
  getAll("homework").forEach((h) => h.subject && set.add(h.subject));
  getAll("resources").forEach((r) => r.subject && set.add(r.subject));
  return [...set].sort();
}
function refreshSubjectSuggestions() {
  $("subjectSuggestions").innerHTML = allSubjects().map((s) => `<option value="${esc(s)}">`).join("");
}

// An empty value means General,
function resolveProgId(value) {
  const progs = getAll("programmes");
  if (!value) return "";
  const own = progs.find((p) => p.id === value);
  if (own) return own.id;
  const name = (value || "").replace(/^preset:/, "").trim();
  if (!name) return "";
  const existing = progs.find((p) => p.name.toLowerCase() === name.toLowerCase());
  if (existing) return existing.id;
  const np = {
    id: uid(), name, institution: "", category: "", goal: "", description: "", subjects: [],
    start: "", end: "", status: "active", colour: PROG_COLOURS[progs.length % PROG_COLOURS.length],
    attachments: [], created: new Date().toISOString(),
  };
  progs.push(np);
  saveAll("programmes", progs);
  refreshProgrammes();
  return np.id;
}
function progNameOf(id) {
  if (!id) return "General";
  return progMap()[id]?.name || "General";
}

// ---- Attachments:
const ATTACH_MAX = 2 * 1024 * 1024; // attachments live in localStorage, so keep them small and honest
function downscaleImage(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const max = 1200;
        const scale = Math.min(1, max / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext("2d");
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", 0.8));
      };
      img.onerror = () => reject(new Error("bad image"));
      img.src = reader.result;
    };
    reader.onerror = () => reject(new Error("read failed"));
    reader.readAsDataURL(file);
  });
}
async function fileToAttachment(file) {
  if (file.type.startsWith("image/")) {
    try {
      const dataUrl = await downscaleImage(file);
      return { id: uid(), kind: "image", name: file.name, size: file.size, dataUrl };
    } catch { return { error: "That picture could not be read. Please try another picture." }; }
  }
  if (file.size > ATTACH_MAX) return { error: "File too big (max 2 MB, stored in this browser): " + file.name };
  const dataUrl = await new Promise((resolve) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => resolve(null);
    r.readAsDataURL(file);
  });
  if (!dataUrl) return { error: "That file could not be read: " + file.name };
  return { id: uid(), kind: "file", name: file.name, mime: file.type || "", size: file.size, dataUrl };
}
function normaliseLink(url) {
  url = (url || "").trim();
  if (!url) return "";
  if (!/^https?:\/\//i.test(url)) url = "https://" + url;
  try { new URL(url); return url; } catch { return ""; }
}
// YouTube / Vimeo links play embedded in the page instead of a plain row.
function embedUrl(url) {
  try {
    const u = new URL(url);
    if (u.hostname.includes("youtube.com")) {
      const v = u.searchParams.get("v");
      if (v) return "https://www.youtube.com/embed/" + v;
    }
    if (u.hostname === "youtu.be") {
      const id = u.pathname.slice(1).split("/")[0];
      if (id) return "https://www.youtube.com/embed/" + id;
    }
    if (u.hostname.includes("vimeo.com")) {
      const id = u.pathname.split("/").filter(Boolean)[0];
      if (id && /^\d+$/.test(id)) return "https://player.vimeo.com/video/" + id;
    }
  } catch { /* not a URL */ }
  return null;
}
function attachIcon(a) {
  if (a.kind === "link") return `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>`;
  if (a.kind === "image") return `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/></svg>`;
  if (a.mime && a.mime.startsWith("video/")) return `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="5" width="15" height="14" rx="2"/><path d="M17 10l5-3v10l-5-3"/></svg>`;
  if (a.mime && a.mime.startsWith("audio/")) return `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>`;
  return `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/></svg>`;
}
function kindLabel(a) {
  if (a.kind === "link") return "Link";
  if (a.kind === "image") return "Picture";
  if (a.mime === "application/pdf") return "PDF";
  if (a.mime && a.mime.startsWith("video/")) return "Video";
  if (a.mime && a.mime.startsWith("audio/")) return "Audio";
  return "Document";
}
// One saved attachment:
function attachItemHTML(a, kind, itemId) {
  const del = `<button type="button" data-del-attach="${kind}|${itemId}|${a.id}">Delete</button>`;
  if (a.kind === "image") {
    return `<div class="attach"><a href="${a.dataUrl}" target="_blank" rel="noopener"><img src="${a.dataUrl}" alt="${esc(a.name)}" class="attach-thumb"></a><div class="attach-row"><span>${esc(a.name)}</span>${del}</div></div>`;
  }
  if (a.kind === "link") {
    const embed = embedUrl(a.url);
    if (embed) {
      return `<div class="attach attach-wide"><iframe class="attach-embed" src="${esc(embed)}" title="${esc(a.name)}" allowfullscreen></iframe><div class="attach-row"><span><svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg> ${esc(a.name)}</span><span><a href="${esc(a.url)}" target="_blank" rel="noopener">Open link</a> ${del}</span></div></div>`;
    }
    return `<div class="attach attach-file-row"><span><svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg> ${esc(a.name)}</span><span><a href="${esc(a.url)}" target="_blank" rel="noopener">Open link</a> ${del}</span></div>`;
  }
  if (a.mime && a.mime.startsWith("video/")) {
    return `<div class="attach attach-wide"><video controls src="${a.dataUrl}"></video><div class="attach-row"><span><svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="5" width="15" height="14" rx="2"/><path d="M17 10l5-3v10l-5-3"/></svg> ${esc(a.name)}</span>${del}</div></div>`;
  }
  if (a.mime && a.mime.startsWith("audio/")) {
    return `<div class="attach attach-wide"><audio controls src="${a.dataUrl}"></audio><div class="attach-row"><span><svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg> ${esc(a.name)}</span>${del}</div></div>`;
  }
  if (a.mime === "application/pdf") {
    return `<div class="attach attach-wide"><div class="attach-file-row"><span><svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/></svg> ${esc(a.name)}</span><span><button type="button" data-pdf-toggle="${kind}|${itemId}|${a.id}">View PDF</button> ${del}</span></div><div class="attach-pdf-view hidden" data-pdf-view="${kind}|${itemId}|${a.id}"><iframe src="${a.dataUrl}" width="100%" height="400" title="${esc(a.name)}"></iframe></div></div>`;
  }
  const size = a.size ? ` <small>(${(a.size / 1024).toFixed(0)} KB)</small>` : "";
  return `<div class="attach attach-file-row"><span>${attachIcon(a)} ${esc(a.name)} <small>· ${kindLabel(a)}</small></span><span><a href="${a.dataUrl}" download="${esc(a.name)}">Download</a>${size} ${del}</span></div>`;
}
function attachListHTML(atts, kind, itemId) {
  if (!atts || !atts.length) return "";
  return `<div class="attach-list">${atts.map((a) => attachItemHTML(a, kind, itemId)).join("")}</div>`;
}
// Attachments chosen in a form but not saved yet.
const pendingAttach = { note: [], hw: [], date: [], goal: [], res: [], prog: [] };
const ATTACH_PREVIEWS = { note: "noteAttachPreview", hw: "hwAttachPreview", date: "dateAttachPreview", goal: "goalAttachPreview", res: "resAttachPreview", prog: "progAttachPreview" };
function renderAttachPreview(key) {
  const el = $(ATTACH_PREVIEWS[key]);
  if (!el) return;
  const list = pendingAttach[key];
  el.innerHTML = list.length ? `<div class="attach-list">${list.map((a) => {
    if (a.kind === "image") return `<div class="attach"><img src="${a.dataUrl}" alt="" class="attach-thumb"><div class="attach-row"><span>${esc(a.name)}</span><button type="button" data-del-pending="${key}|${a.id}">Remove</button></div></div>`;
    return `<div class="attach attach-file-row"><span>${attachIcon(a)} ${esc(a.name)}</span><button type="button" data-del-pending="${key}|${a.id}">Remove</button></div>`;
  }).join("")}</div>` : "";
}
function setupAttachPicker(key) {
  const fileEl = $(key + "AttachFile");
  if (fileEl) fileEl.addEventListener("change", async (e) => {
    for (const f of [...e.target.files]) {
      const res = await fileToAttachment(f);
      if (res.error) { toast(res.error); continue; }
      pendingAttach[key].push(res);
    }
    e.target.value = "";
    renderAttachPreview(key);
  });
  const addBtn = $(key + "AttachAddLink");
  if (addBtn) addBtn.addEventListener("click", () => {
    const url = normaliseLink($(key + "AttachUrl").value);
    if (!url) { toast("Please paste a valid link, starting with http:// or https://"); return; }
    const title = $(key + "AttachTitle").value.trim();
    pendingAttach[key].push({ id: uid(), kind: "link", name: title || url, url });
    $(key + "AttachUrl").value = "";
    $(key + "AttachTitle").value = "";
    renderAttachPreview(key);
  });
}
["note", "hw", "date", "goal", "res", "prog"].forEach(setupAttachPicker);

function saveItemWithAttachments(kind, items, item) {
  try { saveAll(kind, items); return true; }
  catch (e) {
    if (item.attachments) item.attachments = [];
    if (item.cover) delete item.cover;
    try { saveAll(kind, items); }
    catch (e2) { toast("Your device storage is full, so this could not be saved. Try deleting something old first."); return false; }
    toast("Your device storage is full, so this was saved without its attachment(s). Try a smaller picture.");
    return true;
  }
}

// ---- Page attachments:
const PAGE_ATTACH_PAGES = ["home", "calendar", "timer", "report", "account", "owner"];
function getPageAttachments(page) {
  const item = getAll("pageattachments").find((x) => x.id === page);
  return item ? (item.attachments || []) : [];
}
function savePageAttachments(page, atts) {
  const items = getAll("pageattachments");
  let item = items.find((x) => x.id === page);
  if (!item) { item = { id: page, attachments: [] }; items.push(item); }
  item.attachments = atts;
  try { saveAll("pageattachments", items); return true; }
  catch (e) {
    item.attachments = [];
    try { saveAll("pageattachments", items); } catch (e2) { /* still full */ }
    toast("Your device storage is full, so this attachment was not saved. Try a smaller picture.");
    return false;
  }
}
function renderPageAttachments(page) {
  if (!document.getElementById(page + "AttachList")) return;
  const el = $(page + "AttachList");
  if (!el) return;
  const atts = getPageAttachments(page);
  el.innerHTML = atts.length
    ? attachListHTML(atts, "pageattachments", page)
    : "<p class='muted'>Nothing attached yet.</p>";
}
function refreshAllPageAttachments() {
  PAGE_ATTACH_PAGES.forEach(renderPageAttachments);
}
function setupPageAttachments(page) {
  const fileEl = $(page + "AttachFile");
  if (fileEl) fileEl.addEventListener("change", async (e) => {
    for (const f of [...e.target.files]) {
      const res = await fileToAttachment(f);
      if (res.error) { toast(res.error); continue; }
      const atts = getPageAttachments(page);
      atts.push(res);
      if (!savePageAttachments(page, atts)) break;
    }
    e.target.value = "";
    renderPageAttachments(page);
  });
  const linkBtn = $(page + "AttachAddLinkBtn");
  const linkForm = $(page + "AttachLinkForm");
  if (linkBtn && linkForm) linkBtn.addEventListener("click", () => {
    linkForm.classList.toggle("hidden");
    if (!linkForm.classList.contains("hidden")) $(page + "AttachUrl").focus();
  });
  const saveBtn = $(page + "AttachSaveLink");
  if (saveBtn) saveBtn.addEventListener("click", () => {
    const url = normaliseLink($(page + "AttachUrl").value);
    if (!url) { toast("Please paste a valid link, starting with http:// or https://"); return; }
    const title = $(page + "AttachTitle").value.trim();
    const atts = getPageAttachments(page);
    atts.push({ id: uid(), kind: "link", name: title || url, url });
    if (savePageAttachments(page, atts)) {
      $(page + "AttachUrl").value = "";
      $(page + "AttachTitle").value = "";
      linkForm.classList.add("hidden");
      renderPageAttachments(page);
    }
  });
}
PAGE_ATTACH_PAGES.forEach((p) => { if (document.getElementById(p + "AttachList")) setupPageAttachments(p); });

// ---- Per-item colour (optional):
const pendingColour = { prog: "", note: "", hw: "", goal: "", res: "", date: "" };
function renderColourPickers() {
  document.querySelectorAll("[data-colour-picker]").forEach((box) => {
    const key = box.dataset.colourPicker;
    const current = pendingColour[key] || "";
    box.innerHTML = `<span class="colour-picker-label">Colour (optional) — pick one so you can find it easily</span>
      <div class="colour-swatches">${ITEM_COLOURS.map((c) => {
        const sel = (c.hex || "") === current;
        return c.hex
          ? `<button type="button" class="colour-swatch${sel ? " selected" : ""}" data-colour-pick="${key}|${c.hex}" style="background:${c.hex}" title="${esc(c.name)}" aria-label="${esc(c.name)}">${sel ? "✓" : ""}</button>`
          : `<button type="button" class="colour-swatch none${sel ? " selected" : ""}" data-colour-pick="${key}|" title="No colour" aria-label="No colour">✕</button>`;
      }).join("")}</div>`;
  });
}

function colourStyle(c) { return c ? `border-left:4px solid ${esc(c)}` : ""; }
function colourTint(c) { return c ? `background:${esc(c)}14` : ""; }
function colourDot(c) { return c ? `<span class="colour-dot" style="background:${esc(c)}"></span>` : ""; }
function colourChip(c) {
  if (!c) return "";
  return `<span class="chip colour-chip">${colourDot(c)}${esc(colourName(c))}</span>`;
}
renderColourPickers();

// ---- Edit an item:
let editing = null; // { kind, id } or null
const EDIT_FORMS = {
  programmes: { form: "progForm", label: "Add programme" },
  notes: { form: "noteForm", label: "Save note" },
  homework: { form: "hwForm", label: "Add homework" },
  goals: { form: "goalForm", label: "Add goal" },
  resources: { form: "resForm", label: "Add resource" },
  dates: { form: "dateForm", label: "Save date" },
};
function setEditing(kind, id) {
  editing = kind && id ? { kind, id } : null;
  Object.entries(EDIT_FORMS).forEach(([k, info]) => {
    const form = $(info.form);
    if (!form) return;
    const btn = form.querySelector("button[type=submit]");
    const cancel = form.querySelector(".edit-cancel");
    const isThis = editing && editing.kind === k;
    if (btn) btn.textContent = isThis ? "Save changes" : info.label;
    if (cancel) cancel.classList.toggle("hidden", !isThis);
  });
}
function cancelEdit() {
  editing = null;
  setEditing(null);
  Object.values(EDIT_FORMS).forEach((info) => $(info.form)?.reset());
  Object.keys(pendingAttach).forEach((k) => { pendingAttach[k] = []; renderAttachPreview(k); });
  Object.keys(pendingColour).forEach((k) => { pendingColour[k] = ""; });
  renderColourPickers();
  closeSheet();
  $("hwFileExisting").innerHTML = "";
  $("resFileExisting").innerHTML = "";
  $("goalSlider").value = 0;
  updateGoalSliderLabel();
}
document.querySelectorAll(".edit-cancel").forEach((b) => b.addEventListener("click", cancelEdit));

// ---- Sheet modal:
const SHEET_KINDS = { programmes: "form-programmes", notes: "form-notes", homework: "form-homework", goals: "form-goals", resources: "form-resources" };
const SHEET_TITLES = {
  programmes: "Add a programme", notes: "Add a note", homework: "Add homework",
  goals: "Add a goal", resources: "Add a resource",
};
function openSheet(kind, titleOverride) {
  document.querySelectorAll(".sheet-form").forEach((f) => f.classList.add("hidden"));
  const form = $(SHEET_KINDS[kind]);
  if (!form) return;
  form.classList.remove("hidden");
  $("sheetTitle").textContent = titleOverride || SHEET_TITLES[kind] || "Add";
  $("sheetOverlay").classList.remove("hidden");
  $("sheetOverlay").setAttribute("aria-hidden", "false");
  const first = form.querySelector("input, select, textarea");
  if (first) setTimeout(() => first.focus(), 60);
}
function closeSheet() {
  $("sheetOverlay").classList.add("hidden");
  $("sheetOverlay").setAttribute("aria-hidden", "true");
  document.querySelectorAll(".sheet-form").forEach((f) => f.classList.add("hidden"));
}
$("sheetClose").onclick = () => cancelEdit();
$("sheetOverlay").addEventListener("click", (e) => { if (e.target === $("sheetOverlay")) cancelEdit(); });
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !$("sheetOverlay").classList.contains("hidden")) cancelEdit();
});

function openSheetAdd(kind) {
  cancelEditSilent();
  openSheet(kind);
}
function cancelEditSilent() {
  editing = null;
  setEditing(null);
  Object.values(EDIT_FORMS).forEach((info) => $(info.form)?.reset());
  Object.keys(pendingAttach).forEach((k) => { pendingAttach[k] = []; renderAttachPreview(k); });
  Object.keys(pendingColour).forEach((k) => { pendingColour[k] = ""; });
  renderColourPickers();
  $("hwFileExisting").innerHTML = "";
  $("resFileExisting").innerHTML = "";
  $("goalSlider").value = 0;
  updateGoalSliderLabel();
}
document.addEventListener("click", (e) => {
  const s = e.target.closest("[data-sheet]");
  if (s) {
    openSheetAdd(s.dataset.sheet);
    // QuickAdd from a programme's detail page:
    if (s.dataset.prog) {
      const selId = { homework: "hwProg", notes: "noteProg", goals: "goalProg", resources: "resProg" }[s.dataset.sheet];
      if (selId && $(selId)) $(selId).value = s.dataset.prog;
    }
    return;
  }
});

// ---- Hamburger menu {slide-in drawer} + hub tabs ----
function refreshTopAccount() {
  if (!currentUser) return;
  const p = currentUser.profile || {};
  $("accountBtnAvatar").innerHTML = p.photo
    ? `<img src="${p.photo}" alt="Profile picture">`
    : `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/></svg>`;
}
function openMenu() {
  $("menuPanel").classList.add("open");
  $("menuBackdrop").classList.add("open");
  $("menuBtn").setAttribute("aria-expanded", "true");
}
function closeMenu() {
  $("menuPanel").classList.remove("open");
  $("menuBackdrop").classList.remove("open");
  $("menuBtn").setAttribute("aria-expanded", "false");
}
$("menuBtn").onclick = (e) => {
  e.stopPropagation();
  if ($("menuPanel").classList.contains("open")) closeMenu(); else openMenu();
};
$("menuClose").onclick = () => closeMenu();
$("menuBackdrop").onclick = () => closeMenu();
document.addEventListener("click", (e) => {
  if ($("menuPanel").classList.contains("open") && !e.target.closest("#menuPanel") && !e.target.closest("#menuBtn")) closeMenu();
});
document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeMenu(); });

// ---- Banner: ----
function setBanner(name) {
  const banner = $("heroBanner");
  if (!banner) return;
  banner.classList.toggle("hidden", name !== "home");
}

function showTab(name) {
  if (name === "owner" && !isOwner()) name = "account";
  if (name === "progdetail") {
    hubTab = "progdetail";
    setBanner("progdetail");
    document.querySelectorAll(".menu-item").forEach((b) => b.classList.toggle("active", b.dataset.tab === "programmes"));
    $("accountBtn").classList.toggle("active", false);
    document.querySelectorAll(".tab-panel").forEach((p) => p.classList.add("hidden"));
    $("tab-progdetail").classList.remove("hidden");
    closeMenu();
    window.scrollTo({ top: 0 });
    return;
  }
  hubTab = name;
  setBanner(name);
  document.querySelectorAll(".menu-item").forEach((b) => b.classList.toggle("active", b.dataset.tab === name));
  $("accountBtn").classList.toggle("active", name === "account");
  document.querySelectorAll(".tab-panel").forEach((p) => p.classList.add("hidden"));
  $("tab-" + name).classList.remove("hidden");
  closeMenu();
  window.scrollTo({ top: 0 });
}
document.querySelectorAll(".menu-item[data-tab]").forEach((b) => b.onclick = () => showTab(b.dataset.tab));
$("accountBtn").onclick = () => showTab("account");
document.addEventListener("click", (e) => {
  const go = e.target.closest("[data-goto]");
  if (go) { showTab(go.dataset.goto); }
});

// Delete confirmation (notes + programmes):
let pendingDelete = null;

function refreshAll() {
  const progs = getAll("programmes");
  $("statProgrammes").textContent = progs.length;
  $("statNotes").textContent = getAll("notes").length;
  $("emptyHome").classList.toggle("hidden", progs.length > 0);
  $("homeContent").classList.toggle("hidden", progs.length === 0);
  // One broken panel must never blank the rest of the app.
  for (const refresh of [refreshHome, refreshProgrammes, refreshNotes, refreshHomework,
    refreshCalendar, refreshGoals, refreshResources, refreshReport, refreshTimerPanel,
    refreshMotivation, refreshOwnerPanel, refreshProfile, refreshTopAccount,
    refreshAllPageAttachments, refreshSubjectSuggestions]) {
    try { refresh(); } catch (e) { console.warn("StudyNest: a panel could not refresh", e); }
  }
  if (hubTab === "progdetail" && currentDetailProgId) renderProgDetail(currentDetailProgId);
}

// ---- Home ----
function refreshHome() {
  const hw = getAll("homework");
  const open = hw.filter((h) => h.status !== "done");
  const done = hw.filter((h) => h.status === "done").length;
  const overdue = hw.filter((h) => h.status !== "done" && h.due && h.due < todayStr()).length;
  const d = new Date();
  const datePart = d.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  $("dateLine").textContent = datePart + " · " + (overdue ? overdue + " homework overdue" : open.length ? open.length + " homework still open" : "no homework open");
  $("statHomework").textContent = open.length;
  $("statDone").textContent = done + " · " + (hw.length ? Math.round((done / hw.length) * 100) + "%" : "0%");
  
  const due = [...open].sort((a, b) => (a.due || "9999").localeCompare(b.due || "9999")).slice(0, 6);
  const progs = progMap();
  $("dueList").innerHTML = due.length
    ? due.map((h) => hwItem(h, progs)).join("")
    : `<p><span class="pill green">Nothing open. All homework is done — well done.</span></p>`;
  
  const progs6 = getAll("programmes").slice(0, 6);
  $("homeProgGrid").innerHTML = progs6.length ? progs6.map(progCard).join("") : "";
  
  const recent = [...getAll("notes")].sort((a, b) => (b.updatedAt || b.created || "").localeCompare(a.updatedAt || a.created || "")).slice(0, 4);
  $("recentNotes").innerHTML = recent.length ? recent.map((n) => noteCard(n, true)).join("") : "<p class='muted'>No notes yet.</p>";
}

// ---- Motivation sentence ----

let motivationCache = { text: "", likes: [], dislikes: [] };
async function loadMotivation() {
  try {
    const snap = await getDoc(doc(db, "app", "motivation"));
    if (snap.exists()) {
      const d = snap.data();
      const votes = d.votes || {};
      motivationCache = {
        text: d.text || "",
        likes: Object.keys(votes).filter((k) => votes[k] === "like"),
        dislikes: Object.keys(votes).filter((k) => votes[k] === "dislike"),
      };
    } else {
      motivationCache = { text: "", likes: [], dislikes: [] };
    }
  } catch (e) {
    console.warn("StudyNest: could not load the motivation sentence", e);
    motivationCache = { text: "", likes: [], dislikes: [] };
  }
}
function getMotivation() { return motivationCache; }
function saveMotivation(m) {
  motivationCache = m;
  if (!fbUser) return;
  const votes = {};
  m.likes.forEach((u) => { votes[u] = "like"; });
  m.dislikes.forEach((u) => { votes[u] = "dislike"; });
  setDoc(doc(db, "app", "motivation"), { text: m.text || "", votes }).catch((e) => {
    console.warn("StudyNest: could not save the motivation sentence online yet", e);
    showSyncBanner();
  });
}
function refreshMotivation() {
  const m = getMotivation();
  const hasText = !!m.text;
  $("motivationBox").classList.toggle("hidden", !hasText);
  $("motivationEmpty").classList.toggle("hidden", hasText || isOwner());
  $("motivationOwner").classList.toggle("hidden", !isOwner() || (hasText && !$("motivationOwner").dataset.editing));
  $("motivationOwnerBtns").classList.toggle("hidden", !hasText || !isOwner());
  if (hasText) {
    $("motivationText").textContent = m.text;
    $("likeCount").textContent = m.likes.length;
    $("dislikeCount").textContent = m.dislikes.length;
    $("likeBtn").classList.toggle("voted", m.likes.includes(currentUser.uid));
    $("dislikeBtn").classList.toggle("voted", m.dislikes.includes(currentUser.uid));
  }
  if (isOwner()) {
    $("motivationInput").value = m.text || "";
    $("motivationCancel").classList.toggle("hidden", !hasText);
  }
}
function vote(kind) {
  const m = getMotivation();
  if (!m.text) return;
  const other = kind === "likes" ? "dislikes" : "likes";
  const i = m[kind].indexOf(currentUser.uid);
  if (i >= 0) m[kind].splice(i, 1); 
  else {
    m[kind].push(currentUser.uid);
    const j = m[other].indexOf(currentUser.uid);
    if (j >= 0) m[other].splice(j, 1); 
  }
  saveMotivation(m);
  refreshMotivation();
}
$("likeBtn").onclick = () => vote("likes");
$("dislikeBtn").onclick = () => vote("dislikes");
$("motivationSave").onclick = () => {
  const text = $("motivationInput").value.trim();
  if (!text) return;
  const m = getMotivation();
  if (m.text !== text) saveMotivation({ text, likes: [], dislikes: [] }); 
  delete $("motivationOwner").dataset.editing;
  refreshMotivation();
};
$("motivationRemove").onclick = () => {
  saveMotivation({ text: "", likes: [], dislikes: [] });
  delete $("motivationOwner").dataset.editing;
  refreshMotivation();
  refreshOwnerPanel();
};
$("motivationEditBtn").onclick = () => {
  $("motivationOwner").dataset.editing = "1";
  $("motivationOwner").classList.remove("hidden");
  $("motivationInput").value = getMotivation().text || "";
  $("motivationCancel").classList.remove("hidden");
  $("motivationInput").focus();
};
$("motivationCancel").onclick = () => {
  delete $("motivationOwner").dataset.editing;
  refreshMotivation();
};

// ---- Programmes ----
function progStats(p) {
  const notes = getAll("notes").filter((n) => n.progId === p.id).length;
  const hw = getAll("homework").filter((h) => h.progId === p.id);
  const done = hw.filter((h) => h.status === "done").length;
  const atts = (p.attachments || []).length;
  return { notes, hw: hw.length, pct: hw.length ? Math.round((done / hw.length) * 100) : 0, atts };
}
function progCover(p) {
  const img = (p.attachments || []).find((a) => a.kind === "image");
  return img ? img.dataUrl : "";
}
function progCard(p) {
  const s = progStats(p);
  const cover = progCover(p);
  const subjects = (p.subjects || []).slice(0, 4).map((s2) => `<span class="chip">${esc(s2)}</span>`).join("");
  const more = (p.subjects || []).length > 4 ? `<span class="chip">+${(p.subjects || []).length - 4} more</span>` : "";
  const statusPill = p.status === "finished" ? `<span class="pill green">Finished</span>` : p.status === "paused" ? `<span class="pill amber">Paused</span>` : "";
  return `<article class="prog-card" style="${colourStyle(p.colour)}">
    ${cover ? `<img class="prog-cover" src="${cover}" alt="Cover picture for ${esc(p.name)}">` : ""}
    <div class="prog-strip" style="background:${esc(p.colour || "#2f4bd7")}"></div>
    <div class="prog-body">
      <h3><button type="button" data-open-prog="${p.id}">${esc(p.name)}</button> ${statusPill}</h3>
      <p class="prog-meta">${esc(p.institution || "")}${p.institution && p.category ? " · " : ""}${esc(p.category || "")}</p>
      ${p.goal ? `<p class="prog-goal-line">Goal: ${esc(p.goal)}</p>` : ""}
      ${subjects || more ? `<div class="chips">${subjects}${more}</div>` : ""}
      <div class="prog-foot"><span>${s.notes} ${plural(s.notes, "note", "notes")} · ${s.hw} homework · ${s.atts} ${plural(s.atts, "attachment", "attachments")}</span><span>${s.pct}% done</span></div>
      <div class="progress"><i style="width:${s.pct}%"></i></div>
    </div>
  </article>`;
}
function progSelectOptions(selectedId) {
  const progs = getAll("programmes");
  const owned = new Set(progs.map((p) => p.name.toLowerCase()));
  const presetOptions = PROG_PRESETS.filter((n) => !owned.has(n.toLowerCase()))
    .map((n) => `<option value="preset:${esc(n)}">${esc(n)}</option>`).join("");
  return `<option value="">General</option>` + progs.map((p) => `<option value="${p.id}"${p.id === selectedId ? " selected" : ""}>${esc(p.name)}</option>`).join("") + presetOptions;
}
function refreshProgrammes() {
  const progs = getAll("programmes");
  $("progGrid").innerHTML = progs.length ? progs.map(progCard).join("") : "<p class='muted'>No programmes yet — add your first one above.</p>";
  ["noteProg", "hwProg", "goalProg", "resProg"].forEach((id) => { const el = $(id); if (el) el.innerHTML = progSelectOptions(el.value || ""); });
}

// Programme detail
let currentDetailProgId = null;
let pendingDeleteProg = false;
function renderProgDetail(id) {
  const p = getAll("programmes").find((x) => x.id === id);
  if (!p) { showTab("programmes"); return; }
  currentDetailProgId = id;
  const s = progStats(p);
  const cover = progCover(p);
  const statusPill = p.status === "finished" ? `<span class="pill green">Finished</span>` : p.status === "paused" ? `<span class="pill amber">Paused</span>` : `<span class="pill grey">Active</span>`;
  const subjects = (p.subjects || []).map((s2) => `<span class="chip">${esc(s2)} <button type="button" data-del-subject="${esc(s2)}" aria-label="Remove ${esc(s2)}">✕</button></span>`).join("");
  const progs = progMap();
  const hw = getAll("homework").filter((h) => h.progId === p.id);
  const notes = [...getAll("notes")].filter((n) => n.progId === p.id).sort((a, b) => (b.updatedAt || b.created || "").localeCompare(a.updatedAt || a.created || ""));
  $("progDetailContent").innerHTML = `
    <div class="card detail-header" style="${colourStyle(p.colour)}">
      ${cover ? `<img class="detail-cover" src="${cover}" alt="Cover picture for ${esc(p.name)}">` : ""}
      <div class="prog-body">
        <h1>${esc(p.name)} ${statusPill}</h1>
        <p class="prog-meta">${esc(p.institution || "")}${p.institution && p.category ? " · " : ""}${esc(p.category || "")}${p.start ? " · " + esc(p.start) : ""}${p.end ? " → " + esc(p.end) : ""}</p>
        ${p.goal ? `<p><strong>Goal:</strong> ${esc(p.goal)}</p>` : ""}
        ${p.description ? `<p>${esc(p.description)}</p>` : ""}
        <div class="prog-foot"><span>${s.notes} ${plural(s.notes, "note", "notes")} · ${s.hw} homework · ${s.atts} ${plural(s.atts, "attachment", "attachments")}</span><span>${s.pct}% done</span></div>
        <div class="progress"><i style="width:${s.pct}%"></i></div>
        <p style="margin-top:16px"><button class="btn primary" data-edit-prog="${p.id}" type="button">Edit</button> <button class="btn ghost" data-del-prog="${p.id}" type="button">Delete programme</button></p>
        ${pendingDeleteProg ? `<div class="remove-confirm delete-confirm"><p><strong>Delete this programme?</strong> Its subjects will be deleted, but its notes and homework will be kept as general items.</p><p><button class="btn primary" data-confirm-del-prog="${p.id}" type="button">Yes, delete programme</button> <button class="btn ghost" data-cancel-del type="button">Keep it</button></p></div>` : ""}
      </div>
    </div>
    <div class="card attach-card">
      <h2>Programme attachments</h2>
      <div id="progDetailAttachList">${attachListHTML(p.attachments, "programmes", p.id) || "<p class='muted'>Nothing attached yet.</p>"}</div>
      <div class="attach-actions">
        <label class="btn outline-pill attach-file-btn"><svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21.4 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.2-9.19a4 4 0 1 1 5.65 5.66l-9.2 9.19a2 2 0 0 1-2.82-2.83l8.49-8.48"/></svg> Attach picture, PDF, video or file<input type="file" id="progDetailAttachFile" multiple hidden></label>
        <button class="btn attach-link-btn" id="progDetailAttachAddLinkBtn" type="button"><svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg> Add a link</button>
      </div>
      <div class="attach-link-form hidden" id="progDetailAttachLinkForm">
        <input id="progDetailAttachUrl" type="text" placeholder="Paste a link https://...">
        <input id="progDetailAttachTitle" type="text" placeholder="Link title (optional)">
        <button class="btn primary" id="progDetailAttachSaveLink" type="button">Save link</button>
      </div>
      <p class="tiny">The first picture you attach shows as the cover picture on the programme card. Files up to 10 MB each.</p>
    </div>
    <h2>Subjects</h2>
    <div class="chips">${subjects || "<span class='muted'>No subjects yet.</span>"}</div>
    <div class="subject-add-row">
      <input id="subjectAddInput" type="text" placeholder="Add a subject, e.g. Mathematics">
      <button class="btn primary" id="subjectAddBtn" type="button">Add a subject</button>
    </div>
    <div class="section-head"><h2>Homework</h2><button class="btn outline-pill" data-sheet="homework" data-prog="${p.id}" type="button">+ Homework</button></div>
    <div class="list divided">${hw.length ? hw.map((h) => hwItem(h, progs)).join("") : "<p class='muted'>No homework in this programme yet.</p>"}</div>
    <div class="section-head"><h2>Notes</h2><button class="btn outline-pill" data-sheet="notes" data-prog="${p.id}" type="button">+ Note</button></div>
    <div class="notes-grid">${notes.length ? notes.map((n) => noteCard(n, true)).join("") : "<p class='muted'>No notes in this programme yet.</p>"}</div>`;
  
  const fileEl = $("progDetailAttachFile");
  if (fileEl) fileEl.onchange = async (e) => {
    const progs2 = getAll("programmes");
    const pp = progs2.find((x) => x.id === currentDetailProgId);
    if (!pp) return;
    for (const f of [...e.target.files]) {
      const res = await fileToAttachment(f);
      if (res.error) { toast(res.error); continue; }
      pp.attachments = [...(pp.attachments || []), res];
    }
    saveItemWithAttachments("programmes", progs2, pp);
    e.target.value = "";
    renderProgDetail(currentDetailProgId);
    refreshAll();
  };
  const linkBtn = $("progDetailAttachAddLinkBtn");
  if (linkBtn) linkBtn.onclick = () => {
    $("progDetailAttachLinkForm").classList.toggle("hidden");
    if (!$("progDetailAttachLinkForm").classList.contains("hidden")) $("progDetailAttachUrl").focus();
  };
  const saveLink = $("progDetailAttachSaveLink");
  if (saveLink) saveLink.onclick = () => {
    const url = normaliseLink($("progDetailAttachUrl").value);
    if (!url) { toast("Please paste a valid link, starting with http:// or https://"); return; }
    const title = $("progDetailAttachTitle").value.trim();
    const progs2 = getAll("programmes");
    const pp = progs2.find((x) => x.id === currentDetailProgId);
    if (!pp) return;
    pp.attachments = [...(pp.attachments || []), { id: uid(), kind: "link", name: title || url, url }];
    saveItemWithAttachments("programmes", progs2, pp);
    renderProgDetail(currentDetailProgId);
    refreshAll();
  };
  const addBtn = $("subjectAddBtn");
  if (addBtn) addBtn.onclick = () => {
    const val = $("subjectAddInput").value.trim();
    if (!val) return;
    const progs2 = getAll("programmes");
    const pp = progs2.find((x) => x.id === currentDetailProgId);
    if (!pp) return;
    pp.subjects = [...(pp.subjects || [])];
    if (!pp.subjects.some((s2) => s2.toLowerCase() === val.toLowerCase())) pp.subjects.push(val);
    saveAll("programmes", progs2);
    renderProgDetail(currentDetailProgId);
    refreshAll();
  };
  showTab("progdetail");
}

// ---- Notes ----
let noteSearchQ = "", noteProgFilter = "", noteColourFilter = "";
function usedColours(kind) {
  const set = new Set();
  getAll(kind).forEach((x) => { if (x.colour) set.add(x.colour); });
  return [...set];
}
function renderColourFilter(elId, kind, current, onPick) {
  const el = $(elId);
  if (!el) return;
  const used = usedColours(kind);
  if (!used.length) { el.classList.add("hidden"); el.innerHTML = ""; return; }
  el.classList.remove("hidden");
  el.innerHTML = `<span class="muted tiny">Colour:</span>` + [`<button type="button" class="filter-pill${!current ? " active" : ""}" data-colour-filter="">All</button>`]
    .concat(used.map((c) => `<button type="button" class="filter-pill${current === c ? " active" : ""}" data-colour-filter="${esc(c)}">${colourDot(c)}${esc(colourName(c))}</button>`)).join("");
  el.querySelectorAll("[data-colour-filter]").forEach((b) => b.onclick = () => onPick(b.dataset.colourFilter || ""));
}
function noteCard(n, compact) {
  const progs = progMap();
  const isConfirming = pendingDelete && pendingDelete.kind === "notes" && pendingDelete.id === n.id;
  return `<article class="item note-card ${n.pinned ? "pinned" : ""}" style="${colourStyle(n.colour)}; ${colourTint(n.colour)}">
    <div class="row"><button type="button" class="note-title-btn" data-edit-note="${n.id}">${esc(n.title)}</button>
    <span><button type="button" class="pin-btn${n.pinned ? " pinned" : ""}" data-pin-note="${n.id}" aria-label="Pin note"><svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 17v5"/><path d="M9 3h6l1 7 3 3H5l3-3z"/></svg></button> <button type="button" data-edit-note="${n.id}">Edit</button> <button type="button" data-del-note="${n.id}" aria-label="Delete note"><svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg></button></span></div>
    ${isConfirming ? `<div class="remove-confirm"><p><strong>Delete this note?</strong></p><p><button class="btn primary" data-confirm-del type="button">Delete</button> <button class="btn ghost" data-cancel-del type="button">Keep</button></p></div>` : ""}
    <p class="note-body-preview">${esc(n.body)}</p>
    <div class="item-foot"><span class="chip">${colourDot(n.colour)}${esc(progNameOf(n.progId))}${n.subject ? " · " + esc(n.subject) : ""}</span>${colourChip(n.colour)}<span>Updated ${esc(fmtDateLong((n.updatedAt || n.created || "").slice(0, 10)))}</span></div>
    ${attachListHTML(n.attachments, "notes", n.id)}
  </article>`;
}
function refreshNotes() {
  const q = noteSearchQ.toLowerCase();
  const progs = progMap();
  const pinnedCount = getAll("notes").filter((n) => n.pinned).length;
  $("notesSubtitle").textContent = pinnedCount
    ? `Your notes, pinned ones first. ${pinnedCount} pinned.`
    : "Your notes, pinned ones first.";
  const withNotes = new Set(getAll("notes").map((n) => n.progId || ""));
  const opts = [`<option value="">All programmes</option>`]
    .concat(getAll("programmes").filter((p) => withNotes.has(p.id)).map((p) => `<option value="${p.id}">${esc(p.name)}</option>`));
  if (withNotes.has("")) opts.push(`<option value="__general">General</option>`);
  const sel = $("noteProgFilter");
  const prev = noteProgFilter;
  sel.innerHTML = opts.join("");
  sel.value = prev || "";
  renderColourFilter("noteColourFilter", "notes", noteColourFilter, (c) => { noteColourFilter = c; refreshNotes(); });
  const notes = [...getAll("notes")]
    .sort((a, b) => (b.pinned - a.pinned) || (b.updatedAt || b.created || "").localeCompare(a.updatedAt || a.created || ""))
    .filter((n) => !q || (n.title + " " + n.body + " " + n.subject).toLowerCase().includes(q))
    .filter((n) => !noteProgFilter || (noteProgFilter === "__general" ? !n.progId : n.progId === noteProgFilter))
    .filter((n) => !noteColourFilter || n.colour === noteColourFilter);
  $("notesGrid").innerHTML = notes.length ? notes.map((n) => noteCard(n, false)).join("") : "<p class='muted'>No notes yet.</p>";
}
$("noteSearch").oninput = (e) => { noteSearchQ = e.target.value || ""; refreshNotes(); };
$("noteProgFilter").onchange = (e) => { noteProgFilter = e.target.value || ""; refreshNotes(); };

// ---- Homework ----
let hwSearchQ = "", hwFilter = "all", hwColourFilter = "";
function hwStatusLabel(h) {
  return h.status === "done" ? "done" : h.status === "inprogress" ? "inprogress" : "todo";
}
function dueBadge(h) {
  const today = todayStr();
  if (h.status === "done") return `<span class="pill green">Done</span>`;
  if (!h.due) return "";
  if (h.due < today) return `<span class="pill red">Overdue · ${esc(h.due)}</span>`;
  if (h.due === today) return `<span class="pill amber">Due today</span>`;
  const tomorrow = new Date(); tomorrow.setDate(tomorrow.getDate() + 1);
  if (h.due === localDateStr(tomorrow)) return `<span class="pill amber">Due tomorrow</span>`;
  return `<span class="pill grey">Due ${esc(h.due)}</span>`;
}
function hwItem(h, progs) {
  const overdue = h.status !== "done" && h.due && h.due < todayStr();
  return `<div class="item" style="${colourStyle(h.colour)}; ${colourTint(h.colour)}"><div class="hw-main">
    <button class="check ${h.status === "done" ? "done" : ""}" data-toggle-hw="${h.id}" aria-label="Mark done">${h.status === "done" ? "✓" : ""}</button>
    <div style="flex:1"><div class="row"><span class="${h.status === "done" ? "done" : ""}"><strong>${esc(h.task)}</strong></span>
    <span><button type="button" data-edit-hw="${h.id}">Edit</button> <button type="button" data-del-hw="${h.id}">Delete</button></span></div>
    <small>${colourDot(h.colour)}${esc(progNameOf(h.progId))}${h.subject ? " · " + esc(h.subject) : ""}</small>
    ${h.details ? `<p>${esc(h.details)}</p>` : ""}
    ${dueBadge(h)}${h.priority === "High" ? `<span class="pill red">High priority</span>` : ""}${h.priority === "Low" ? `<span class="pill grey">Low priority</span>` : ""}${colourChip(h.colour)}
    ${overdue ? `<span class="overdue"> · OVERDUE</span>` : ""}
    ${h.file ? `<p><svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21.4 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.2-9.19a4 4 0 1 1 5.65 5.66l-9.2 9.19a2 2 0 0 1-2.82-2.83l8.49-8.48"/></svg> <a href="${h.file.dataUrl}" download="${esc(h.file.name)}">${esc(h.file.name)}</a> <small>(${(h.file.size / 1024).toFixed(0)} KB)</small></p>` : ""}
    ${attachListHTML(h.attachments, "homework", h.id)}</div></div></div>`;
}
function overdueCount() {
  return getAll("homework").filter((h) => h.status !== "done" && h.due && h.due < todayStr()).length;
}
function refreshHomework() {
  const progs = progMap();
  const all = getAll("homework");
  const counts = {
    all: all.length,
    todo: all.filter((h) => h.status === "todo").length,
    inprogress: all.filter((h) => h.status === "inprogress").length,
    overdue: all.filter((h) => h.status !== "done" && h.due && h.due < todayStr()).length,
    done: all.filter((h) => h.status === "done").length,
  };
  const pills = [["all", "All"], ["todo", "To do"], ["inprogress", "In progress"], ["overdue", "Overdue"], ["done", "Done"]];
  $("hwFilterPills").innerHTML = pills.map(([k, label]) =>
    `<button type="button" class="filter-pill${hwFilter === k ? " active" : ""}" data-hw-filter="${k}">${label} · ${counts[k]}</button>`).join("");
  $("hwFilterPills").querySelectorAll("[data-hw-filter]").forEach((b) => b.onclick = () => { hwFilter = b.dataset.hwFilter; refreshHomework(); });
  renderColourFilter("hwColourFilter", "homework", hwColourFilter, (c) => { hwColourFilter = c; refreshHomework(); });
  const q = hwSearchQ.toLowerCase();
  const hw = [...all]
    .sort((a, b) => (a.due || "9999").localeCompare(b.due || "9999"))
    .filter((h) => !q || (h.task + " " + (h.details || "") + " " + (h.subject || "")).toLowerCase().includes(q))
    .filter((h) => hwFilter === "all" ? true : hwFilter === "overdue" ? (h.status !== "done" && h.due && h.due < todayStr()) : h.status === hwFilter)
    .filter((h) => !hwColourFilter || h.colour === hwColourFilter);
  $("hwList").innerHTML = hw.length ? hw.map((h) => hwItem(h, progs)).join("") : "<p class='muted'>No homework here yet.</p>";
  const overdue = counts.overdue;
  const badge = $("menuHwBadge");
  badge.classList.toggle("hidden", overdue === 0);
  badge.textContent = overdue || "";
  $("menuDot").classList.toggle("hidden", overdue === 0);
}
$("hwSearch").oninput = (e) => { hwSearchQ = e.target.value || ""; refreshHomework(); };

// ---- Calendar ----
let calYear = new Date().getFullYear();
let calMonth = new Date().getMonth();
let selectedCalDate = todayStr();

function specialDatesOn(dateStr) {
  const [y, m, d] = dateStr.split("-");
  return getAll("dates").filter((s) => {
    if (!s.date) return false;
    if (s.date === dateStr) return true;
    return !!s.yearly && s.date.slice(5) === `${m}-${d}`;
  });
}
function hwChip(h) {
  const cls = h.status === "done" ? "done" : (h.due && h.due < todayStr() ? "overdue" : "due");
  const style = (!h.colour || h.status === "done" || cls === "overdue") ? "" : ` style="background:${esc(h.colour)}1a;color:${esc(h.colour)}"`;
  return `<span class="cal-chip ${cls}"${style}>${esc(h.task)}</span>`;
}
function refreshCalendar() {
  const first = new Date(calYear, calMonth, 1);
  const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
  const startWeekday = (first.getDay() + 6) % 7; // Monday first
  $("calTitle").textContent = first.toLocaleDateString("en-GB", { month: "long", year: "numeric" });
  const byDate = {};
  getAll("homework").filter((h) => h.due).forEach((h) => {
    (byDate[h.due] = byDate[h.due] || []).push(h);
  });
  const today = todayStr();
  let cells = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => `<div class="cal-dayname">${d}</div>`).join("");
  
  const prevMonthDays = new Date(calYear, calMonth, 0).getDate();
  const totalCells = 42;
  for (let i = 0; i < totalCells; i++) {
    const dayNum = i - startWeekday + 1;
    let date, outMonth = false, num = dayNum;
    if (dayNum < 1) { date = `${calMonth === 0 ? calYear - 1 : calYear}-${String(calMonth === 0 ? 12 : calMonth).padStart(2, "0")}-${String(prevMonthDays + dayNum).padStart(2, "0")}`; num = prevMonthDays + dayNum; outMonth = true; }
    else if (dayNum > daysInMonth) { const nm = calMonth === 11 ? 1 : calMonth + 2; const ny = calMonth === 11 ? calYear + 1 : calYear; date = `${ny}-${String(nm).padStart(2, "0")}-${String(dayNum - daysInMonth).padStart(2, "0")}`; num = dayNum - daysInMonth; outMonth = true; }
    else date = `${calYear}-${String(calMonth + 1).padStart(2, "0")}-${String(dayNum).padStart(2, "0")}`;
    const items = byDate[date] || [];
    const specials = specialDatesOn(date);
    const chips = [];
    items.slice(0, 2).forEach((h) => chips.push(hwChip(h)));
    specials.slice(0, Math.max(0, 2 - chips.length)).forEach((s) => chips.push(`<span class="cal-chip special"><svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 21h16M5 21v-6a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v6"/><path d="M12 9V5M12 5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z"/></svg> ${esc(s.title)}</span>`));
    const extra = (items.length + specials.length) - chips.length;
    cells += `<div class="cal-day ${date === today ? "today" : ""} ${date === selectedCalDate ? "selected" : ""} ${outMonth ? "out-month" : ""}" data-cal-date="${date}"><span class="cal-num">${num}</span>${chips.join("")}${extra > 0 ? `<span class="cal-more">+${extra} more</span>` : ""}</div>`;
  }
  $("calGrid").innerHTML = cells;
  refreshDateList();
  const progs = progMap();
  const sel = selectedCalDate || today;
  $("calDueTitle").textContent = sel === today ? "Due today" : "Due " + fmtDateLong(sel);
  const dueSel = [...getAll("homework")].filter((h) => h.due === sel).sort((a, b) => (a.status === "done" ? 1 : 0) - (b.status === "done" ? 1 : 0));
  $("calDueList").innerHTML = dueSel.length ? dueSel.map((h) => hwItem(h, progs)).join("") : "<p class='muted'>Nothing due on this day.</p>";
  
  const weekEnd = new Date(); weekEnd.setDate(weekEnd.getDate() + 6);
  const weekEndStr = localDateStr(weekEnd);
  const dueWeek = [...getAll("homework")]
    .filter((h) => h.status !== "done" && h.due && h.due >= today && h.due <= weekEndStr)
    .sort((a, b) => a.due.localeCompare(b.due));
  $("dueWeekList").innerHTML = dueWeek.length ? dueWeek.map((h) => hwItem(h, progs)).join("") : "<p class='muted'>Nothing due this week.</p>";
}
$("calPrev").onclick = () => { calMonth--; if (calMonth < 0) { calMonth = 11; calYear--; } refreshCalendar(); };
$("calNext").onclick = () => { calMonth++; if (calMonth > 11) { calMonth = 0; calYear++; } refreshCalendar(); };
$("calToday").onclick = () => { const n = new Date(); calYear = n.getFullYear(); calMonth = n.getMonth(); selectedCalDate = todayStr(); refreshCalendar(); };
$("calGrid").onclick = (e) => {
  const cell = e.target.closest(".cal-day[data-cal-date]");
  if (!cell) return;
  selectedCalDate = cell.dataset.calDate;
  $("dateDate").value = selectedCalDate;
  refreshCalendar();
};

function refreshDateList() {
  const dates = [...getAll("dates")].sort((a, b) => (a.date.slice(5) + a.date.slice(0, 4)).localeCompare(b.date.slice(5) + b.date.slice(0, 4)));
  $("dateList").innerHTML = dates.length ? dates.map((s) => {
    const [, m, d] = s.date.split("-");
    const shown = s.yearly
      ? `${parseInt(d, 10)} ${new Date(2000, parseInt(m, 10) - 1, 1).toLocaleDateString("en-GB", { month: "long" })} · every year`
      : fmtDateLong(s.date);
    return `<div class="item" style="${colourStyle(s.colour)}; ${colourTint(s.colour)}"><div class="row"><strong><svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 21h16M5 21v-6a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v6"/><path d="M12 9V5M12 5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z"/></svg> ${esc(s.title)}</strong>
    <span><button type="button" data-edit-date="${s.id}">Edit</button> <button type="button" data-del-date="${s.id}">Delete</button></span></div>
    <small>${colourDot(s.colour)}${shown} · ${esc(s.type)}${s.note ? ` · ${esc(s.note)}` : ""}</small>${colourChip(s.colour)}${attachListHTML(s.attachments, "dates", s.id)}</div>`;
  }).join("") : "<p class='muted'>No special dates yet — click a day on the calendar and save your first one.</p>";
}

$("dateType").onchange = () => { $("dateYearly").checked = $("dateType").value === "Birthday"; };

$("dateForm").onsubmit = (e) => {
  e.preventDefault();
  const dates = getAll("dates");
  if (editing && editing.kind === "dates") {
    const s = dates.find((x) => x.id === editing.id);
    if (s) {
      s.date = $("dateDate").value;
      s.title = $("dateTitle").value.trim();
      s.type = $("dateType").value;
      s.note = $("dateNote").value.trim();
      s.yearly = $("dateYearly").checked;
      s.colour = pendingColour.date || "";
      s.attachments = [...(s.attachments || []), ...pendingAttach.date];
      saveItemWithAttachments("dates", dates, s);
    }
    setEditing(null);
  } else {
    const item = {
      id: uid(), date: $("dateDate").value, title: $("dateTitle").value.trim(),
      type: $("dateType").value, note: $("dateNote").value.trim(),
      yearly: $("dateYearly").checked, created: new Date().toISOString(),
      colour: pendingColour.date || "",
      attachments: pendingAttach.date.slice(),
    };
    dates.push(item);
    saveItemWithAttachments("dates", dates, item);
  }
  pendingAttach.date = [];
  pendingColour.date = "";
  renderAttachPreview("date");
  renderColourPickers();
  e.target.reset();
  $("dateType").value = "Birthday";
  $("dateYearly").checked = true;
  if (selectedCalDate) $("dateDate").value = selectedCalDate;
  refreshAll();
};

// ---- Goals (percent model) ----
let goalColourFilter = "";
function goalSliderLabelText(pct) {
  if (pct >= 100) return "Achieved";
  if (pct >= 75) return "Almost there";
  if (pct >= 50) return "Getting there";
  if (pct > 0) return "Started";
  return "Just starting";
}
function updateGoalSliderLabel() {
  const pct = parseInt($("goalSlider").value, 10) || 0;
  $("goalSliderValue").textContent = pct + "%";
  $("goalSliderLabel").textContent = goalSliderLabelText(pct);
}
$("goalSlider").addEventListener("input", updateGoalSliderLabel);
updateGoalSliderLabel();

function refreshGoals() {
  const progs = progMap();
  const goals = getAll("goals");
  renderColourFilter("goalColourFilter", "goals", goalColourFilter, (c) => { goalColourFilter = c; refreshGoals(); });
  const list = goals.filter((g) => !goalColourFilter || g.colour === goalColourFilter);
  $("goalList").innerHTML = list.length ? list.map((g) => {
    const pct = g.percent || 0;
    const achieved = pct >= 100;
    return `<article class="item note-card" style="${colourStyle(g.colour)}; ${colourTint(g.colour)}">
      <div class="row"><strong style="font-family:var(--serif);font-size:18px">${esc(g.title)}</strong>
      <span><button type="button" data-edit-goal="${g.id}">Edit</button> <button type="button" data-del-goal="${g.id}">Delete</button></span></div>
      <small>${colourDot(g.colour)}${esc(progNameOf(g.progId))}${g.targetDate ? " · by " + esc(fmtDateLong(g.targetDate)) : ""}</small>
      <div style="margin:8px 0 4px">${colourChip(g.colour)}${achieved ? `<span class="pill green">Achieved</span>` : ""}</div>
      <div class="prog-foot"><span>Progress</span><span>${pct}%</span></div>
      <div class="progress"><i style="width:${pct}%"></i></div>
      ${achieved ? "" : `<div class="goal-actions"><button type="button" class="btn ghost" data-goal-minus="${g.id}">−10%</button><button type="button" class="btn ghost" data-goal-plus="${g.id}">+10%</button><button type="button" class="btn primary" data-goal-achieved="${g.id}">Mark achieved</button></div>`}
      ${attachListHTML(g.attachments, "goals", g.id)}
    </article>`;
  }).join("") : "<p class='muted'>No goals yet — set your first target above.</p>";
  // Report tab copy
  $("repGoalsList").innerHTML = goals.length ? goals.map((g) => {
    const pct = g.percent || 0;
    return `<div class="item" style="${colourStyle(g.colour)}"><strong>${esc(g.title)}</strong>
    <div class="prog-foot"><span>${esc(progNameOf(g.progId))}</span><span>${pct}%</span></div>
    <div class="progress"><i style="width:${pct}%"></i></div></div>`;
  }).join("") : "<p class='muted'>No goals yet.</p>";
  $("repGoalsCard").classList.toggle("hidden", goals.length === 0);
}

// ---- Resources ----
let resSearchQ = "", resProgFilter = "", resColourFilter = "";
function refreshResources() {
  const q = resSearchQ.toLowerCase();
  const progs = progMap();
  const res = [...getAll("resources")]
    .sort((a, b) => (a.subject || "").localeCompare(b.subject || ""))
    .filter((r) => !q || (r.title + " " + (r.subject || "") + " " + (r.note || "") + " " + (r.link || "")).toLowerCase().includes(q))
    .filter((r) => !resProgFilter || (resProgFilter === "__general" ? !r.progId : r.progId === resProgFilter))
    .filter((r) => !resColourFilter || r.colour === resColourFilter);
  // Programme filter options (only when resources exist).
  const sel = $("resProgFilter");
  const withRes = new Set(getAll("resources").map((r) => r.progId || ""));
  const opts = [`<option value="">All programmes</option>`]
    .concat(getAll("programmes").filter((p) => withRes.has(p.id)).map((p) => `<option value="${p.id}">${esc(p.name)}</option>`));
  if (withRes.has("")) opts.push(`<option value="__general">General</option>`);
  sel.innerHTML = opts.join("");
  sel.value = resProgFilter || "";
  sel.style.display = getAll("resources").length ? "" : "none";
  renderColourFilter("resColourFilter", "resources", resColourFilter, (c) => { resColourFilter = c; refreshResources(); });
  $("resList").innerHTML = res.length ? res.map((r) => {
    const icon = r.link ? `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>` : `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>`;
    return `<div class="item" style="${colourStyle(r.colour)}; ${colourTint(r.colour)}"><div class="hw-main">
      <span class="feature-icon" style="flex:0 0 36px">${icon}</span>
      <div style="flex:1"><div class="row"><strong>${esc(r.title)}</strong>
      <span><button type="button" data-edit-res="${r.id}">Edit</button> <button type="button" data-del-res="${r.id}">Delete</button></span></div>
      <small>${colourDot(r.colour)}${esc(progNameOf(r.progId))}${r.subject ? " · " + esc(r.subject) : ""}</small>
      ${r.note ? `<p>${esc(r.note)}</p>` : ""}
      ${r.link ? `<p><svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg> <a href="${esc(r.link)}" target="_blank" rel="noopener">${esc(r.link)}</a></p>` : ""}
      ${r.file ? `<p><svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21.4 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.2-9.19a4 4 0 1 1 5.65 5.66l-9.2 9.19a2 2 0 0 1-2.82-2.83l8.49-8.48"/></svg> <a href="${r.file.dataUrl}" download="${esc(r.file.name)}">${esc(r.file.name)}</a> <small>(${(r.file.size / 1024).toFixed(0)} KB)</small></p>` : ""}
      <p>${colourChip(r.colour)}
      ${r.link ? `<a class="btn outline-pill" href="${esc(r.link)}" target="_blank" rel="noopener" style="text-decoration:none">Open link</a>` : ""}
      ${r.file ? `<a class="btn outline-pill" href="${r.file.dataUrl}" download="${esc(r.file.name)}" style="text-decoration:none">Download</a>` : ""}</p>
      ${attachListHTML(r.attachments, "resources", r.id)}</div></div></div>`;
  }).join("") : "<p class='muted'>No resources yet.</p>";
}
$("resSearch").oninput = (e) => { resSearchQ = e.target.value || ""; refreshResources(); };
$("resProgFilter").onchange = (e) => { resProgFilter = e.target.value || ""; refreshResources(); };

// ---- Study timer ----
// Learners choose their own minutes (saved per account, under "timersettings").
// Default is 60 study / 5 break; study 1–720 minutes, break 1–180 minutes.
const TIMER_DEFAULTS = { study: 60, break: 5 };
const clampStudyMin = (v, fallback) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n >= 1 && n <= 720 ? n : fallback;
};
const clampBreakMin = (v, fallback) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n >= 1 && n <= 180 ? n : fallback;
};
function timerMinutes() {
  const saved = cache.timersettings || null;
  return {
    study: clampStudyMin(saved?.study, TIMER_DEFAULTS.study),
    break: clampBreakMin(saved?.break, TIMER_DEFAULTS.break),
  };
}
function saveTimerMinutes(study, brk) {
  if (!currentUser) return;
  cache.timersettings = { study: clampStudyMin(study, TIMER_DEFAULTS.study), break: clampBreakMin(brk, TIMER_DEFAULTS.break) };
  writeMirror("timersettings", cache.timersettings);
  scheduleSingletonSync("timersettings");
}
let timerMode = "study";
let timerLeft = TIMER_DEFAULTS.study * 60;
let timerRunning = false;
let timerPaused = false;
let timerId = null;
let studyElapsed = 0; // seconds of study in the current session

function fmtTime(s) { return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`; }
function beep() {
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    const ctx = new AC();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.connect(g); g.connect(ctx.destination);
    o.frequency.value = 880; g.gain.value = 0.15;
    o.start(); o.stop(ctx.currentTime + 0.5);
  } catch { /* sound not available in this browser */ }
}
function studyLog() { return cache.studylog || {}; }
function saveStudyLog(log) {
  cache.studylog = log;
  writeMirror("studylog", log);
  scheduleSingletonSync("studylog");
}
function addStudyMinutes(min) {
  if (min <= 0) return;
  const log = studyLog();
  const d = todayStr();
  log[d] = (log[d] || 0) + min;
  saveStudyLog(log);
  refreshTimerPanel();
}
function refreshTimerToday() {
  $("todayMinutes").textContent = (studyLog()[todayStr()] || 0) + " min";
  const week = $("weekMinutes");
  if (week) week.textContent = weekStudyMinutes() + " min";
}
function weekStudyMinutes() {
  const log = studyLog();
  let total = 0;
  for (let i = 0; i < 7; i++) {
    const d = new Date(); d.setDate(d.getDate() - i);
    total += log[localDateStr(d)] || 0;
  }
  return total;
}
// Finished study sessions,
function timerSessions() { return getAll("timersessions"); }
function saveTimerSessions(list) { saveAll("timersessions", list); }
function recordTimerSession(min, mode) {
  if (!currentUser || min <= 0) return;
  const list = timerSessions();
  list.unshift({ id: uid(), date: todayStr(), minutes: min, mode: mode || "study", at: new Date().toISOString() });
  saveTimerSessions(list.slice(0, 30));
  refreshTimerSessions();
}
function refreshTimerSessions() {
  const el = $("timerSessions");
  if (!el) return;
  const list = timerSessions().slice(0, 6);
  el.innerHTML = list.length
    ? list.map((s) => `<div class="item"><div class="row"><strong>${s.minutes} min · ${(s.mode || s.kind) === "study" ? "Study" : "Break"}</strong><span>${esc(s.date)} <button type="button" data-del-session="${s.id}" aria-label="Delete session"><svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg></button></span></div></div>`).join("")
    : "<p class='muted'>No finished sessions yet — finish a study round or add minutes by hand.</p>";
}
function refreshTimerWeekChart() {
  const el = $("timerWeekChart");
  if (!el) return;
  const log = studyLog();
  const days = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(); d.setDate(d.getDate() - i);
    const ds = localDateStr(d);
    days.push({ label: i === 0 ? "Today" : d.toLocaleDateString("en-GB", { weekday: "short" }), min: log[ds] || 0 });
  }
  const max = Math.max(1, ...days.map((d) => d.min));
  el.innerHTML = days.map((d) => `<div class="timer-bar"><b>${d.min}</b><i style="height:${Math.max(4, Math.round((d.min / max) * 88))}px"></i><span>${d.label}</span></div>`).join("");
}
function refreshTimerPanel() {
  refreshTimerToday();
  refreshTimerWeekChart();
  refreshTimerSessions();
}
function renderTimer() {
  $("timerDisplay").textContent = fmtTime(timerLeft);
  $("timerStart").textContent = timerRunning ? "Pause" : (timerPaused ? "Continue" : "Start");
  $("modeStudy").classList.toggle("active", timerMode === "study");
  $("modeBreak").classList.toggle("active", timerMode === "break");
  const mins = timerMinutes();
  const total = (timerMode === "study" ? mins.study : mins.break) * 60;
  const pct = total > 0 ? Math.max(0, Math.min(1, 1 - timerLeft / total)) : 0;
  const ring = $("timerRing");
  if (ring) ring.style.setProperty("--p", (pct * 100).toFixed(1));
  const status = $("timerStatus");
  if (status) {
    status.textContent = timerRunning
      ? (timerMode === "study" ? "Study in progress" : "Break in progress")
      : (timerMode === "study" ? "Ready to study" : "Ready for a break");
  }
  // The minute boxes and preset chips are disabled while the timer runs.
  const disabled = timerRunning;
  $("studyMinutes").disabled = disabled;
  $("breakMinutes").disabled = disabled;
  document.querySelectorAll(".timer-presets button").forEach((b) => { b.disabled = disabled; });
  const finish = $("timerFinish");
  const showFinish = timerMode === "study" && studyElapsed > 0 && !timerRunning;
  finish.classList.toggle("hidden", !showFinish);
  if (showFinish) finish.textContent = "Finish & save " + Math.max(1, Math.floor(studyElapsed / 60)) + " min";
}
function setTimerMode(m) {
  stopTimer(false);
  timerMode = m;
  const mins = timerMinutes();
  timerLeft = (m === "study" ? mins.study : mins.break) * 60;
  studyElapsed = 0;
  $("timerNote").textContent = m === "study" ? "Study for " + mins.study + " minutes, then take a break." : "Break time — rest for " + mins.break + " minutes.";
  renderTimer();
}
function stopTimer(savePartial) {
  if (timerId) { clearInterval(timerId); timerId = null; }
  if (savePartial && timerMode === "study" && studyElapsed >= 60) {
    const savedMin = Math.floor(studyElapsed / 60);
    addStudyMinutes(savedMin);
    recordTimerSession(savedMin, "study");
    $("timerNote").textContent = "Saved " + savedMin + " min of study time for today.";
  }
  const wasPaused = timerRunning && savePartial && timerMode === "study" && studyElapsed > 0;
  timerRunning = false;
  timerPaused = wasPaused;
  if (!savePartial) studyElapsed = 0;
  else if (timerMode === "study" && studyElapsed >= 60) studyElapsed = 0;
}
function timerTick() {
  timerLeft--;
  if (timerMode === "study") studyElapsed++;
  if (timerLeft <= 0) {
    clearInterval(timerId); timerId = null; timerRunning = false; timerPaused = false;
    beep();
    const mins = timerMinutes();
    if (timerMode === "study") {
      addStudyMinutes(mins.study);
      recordTimerSession(mins.study, "study");
      $("timerNote").textContent = "Well done — " + mins.study + " minutes saved. Time for a " + mins.break + " minute break.";
      setTimerMode("break");
    } else {
      $("timerNote").textContent = "Break over — ready for another " + mins.study + " minutes?";
      setTimerMode("study");
    }
    timerRunning = true;
timerPaused = false;
timerId = setInterval(timerTick, 1000);
renderTimer();
    refreshReport();
    return;
  }
  renderTimer();
}
$("modeStudy").onclick = () => setTimerMode("study");
$("modeBreak").onclick = () => setTimerMode("break");
$("timerStart").onclick = () => {
  if (timerRunning) { stopTimer(true); renderTimer(); return; }
  timerRunning = true;
  timerPaused = false;
  timerId = setInterval(timerTick, 1000);
  renderTimer();
};
$("timerReset").onclick = () => { stopTimer(false); timerPaused = false; timerLeft = (timerMode === "study" ? timerMinutes().study : timerMinutes().break) * 60; $("timerNote").textContent = "Ready when you are."; renderTimer(); };
$("timerFinish").onclick = () => {
  if (timerMode !== "study" || studyElapsed <= 0) return;
  const min = Math.max(1, Math.floor(studyElapsed / 60));
  addStudyMinutes(min);
  recordTimerSession(min, "study");
  $("timerNote").textContent = "Saved " + min + " min of study time for today.";
  stopTimer(false);
  timerPaused = false;
  timerLeft = timerMinutes().study * 60;
  renderTimer();
  refreshReport();
};

function refreshTimerSettingsUI(override) {
  const mins = override || timerMinutes();
  $("studyMinutes").value = mins.study;
  $("breakMinutes").value = mins.break;
  document.querySelectorAll(".timer-presets").forEach((box) => {
    const target = box.dataset.target === "studyMinutes" ? mins.study : mins.break;
    box.querySelectorAll("button").forEach((b) => b.classList.toggle("active", Number(b.dataset.min) === target));
  });
  $("modeStudy").textContent = "Study " + mins.study + " min";
  $("modeBreak").textContent = "Break " + mins.break + " min";
  $("timerIntro").textContent = "Choose your own minutes below — focus for " + mins.study + ", then take a " + mins.break + "-minute break. Finished study sessions are saved to your day automatically.";
  if (!timerRunning) {
    timerLeft = (timerMode === "study" ? mins.study : mins.break) * 60;
    renderTimer();
  }
}
function readTimerInputs() {
  const saved = timerMinutes();
  const s = parseInt($("studyMinutes").value, 10);
  const b = parseInt($("breakMinutes").value, 10);
  return {
    study: clampStudyMin(Number.isFinite(s) ? s : saved.study, saved.study),
    break: clampBreakMin(Number.isFinite(b) ? b : saved.break, saved.break),
  };
}
function previewTimerMinutes(mins) {
  document.querySelectorAll(".timer-presets").forEach((box) => {
    const target = box.dataset.target === "studyMinutes" ? mins.study : mins.break;
    box.querySelectorAll("button").forEach((b) => b.classList.toggle("active", Number(b.dataset.min) === target));
  });
  $("modeStudy").textContent = "Study " + mins.study + " min";
  $("modeBreak").textContent = "Break " + mins.break + " min";
  $("timerIntro").textContent = "Choose your own minutes below — focus for " + mins.study + ", then take a " + mins.break + "-minute break. Finished study sessions are saved to your day automatically.";
  if (!timerRunning) {
    timerLeft = (timerMode === "study" ? mins.study : mins.break) * 60;
    renderTimer();
  }
}
let timerSaveDebounce = null;
function scheduleTimerSave() {
  clearTimeout(timerSaveDebounce);
  timerSaveDebounce = setTimeout(() => {
    const m = readTimerInputs();
    saveTimerMinutes(m.study, m.break);
    refreshTimerSettingsUI();
  }, 500); // saved per account after a 500 ms pause in typing
}
function applyTimerMinutes() {
  const m = readTimerInputs();
  saveTimerMinutes(m.study, m.break);
  refreshTimerSettingsUI();
}
$("studyMinutes").addEventListener("input", () => { previewTimerMinutes(readTimerInputs()); scheduleTimerSave(); });
$("breakMinutes").addEventListener("input", () => { previewTimerMinutes(readTimerInputs()); scheduleTimerSave(); });
$("studyMinutes").addEventListener("change", applyTimerMinutes);
$("breakMinutes").addEventListener("change", applyTimerMinutes);
document.querySelectorAll(".timer-presets button").forEach((b) => {
  b.onclick = () => {
    const box = b.closest(".timer-presets");
    $(box.dataset.target).value = b.dataset.min;
    applyTimerMinutes();
  };
});
refreshTimerSettingsUI();

$("manualAddBtn").onclick = () => {
  const raw = parseInt($("manualMinutes").value, 10);
  const n = Number.isFinite(raw) && raw >= 1 && raw <= 720 ? raw : 0;
  if (!n) { $("manualNote").textContent = "Type how many minutes, from 1 to 720."; return; }
  addStudyMinutes(n);
  recordTimerSession(n, "study");
  $("manualNote").textContent = "Added " + n + " min to today.";
  $("manualMinutes").value = "";
  refreshTimerPanel();
  refreshReport();
};

// ---- Progress report (Monday–Sunday week) ----
function mondayOfWeek(d) {
  const x = new Date(d);
  const day = (x.getDay() + 6) % 7;
  x.setDate(x.getDate() - day);
  return x;
}
function refreshReport() {
  const today = new Date();
  const mon = mondayOfWeek(today);
  const sun = new Date(mon); sun.setDate(sun.getDate() + 6);
  const monStr = localDateStr(mon);
  const sunStr = localDateStr(sun);
  const fmtShort = (d) => d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  $("repWeekTitle").textContent = `Your week so far · ${fmtShort(mon)} – ${fmtShort(sun)}`;
  const doneHw = getAll("homework").filter((h) => h.status === "done" && h.doneAt && h.doneAt >= monStr && h.doneAt <= sunStr).length;
  const notesWeek = getAll("notes").filter((n) => (n.created || "").slice(0, 10) >= monStr && (n.created || "").slice(0, 10) <= sunStr).length;
  const goals = getAll("goals");
  const goalsDone = goals.filter((g) => (g.percent || 0) >= 100).length;
  const log = studyLog();
  let studyMin = 0;
  const days = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(mon); d.setDate(d.getDate() + i);
    const ds = localDateStr(d);
    const m = log[ds] || 0;
    studyMin += m;
    const notesDay = getAll("notes").filter((n) => (n.created || "").slice(0, 10) === ds).length;
    const hwDay = getAll("homework").filter((h) => h.status === "done" && h.doneAt === ds).length;
    days.push({ label: d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" }), min: m, notes: notesDay, hw: hwDay });
  }
  $("repHomework").textContent = doneHw;
  $("repNotes").textContent = notesWeek;
  $("repStudy").textContent = studyMin + " min";
  $("repGoals").textContent = goalsDone + " of " + goals.length;
  const emptyWeek = doneHw === 0 && notesWeek === 0 && studyMin === 0 && goalsDone === 0;
  $("repEmpty").classList.toggle("hidden", !emptyWeek);
  $("repSummary").classList.toggle("hidden", emptyWeek);
  if (!emptyWeek) {
    const parts = [];
    if (doneHw) parts.push(`finished ${doneHw} homework`);
    if (notesWeek) parts.push(`wrote ${notesWeek} note${notesWeek === 1 ? "" : "s"}`);
    if (studyMin) parts.push(`studied ${studyMin} min`);
    if (goalsDone) parts.push(`achieved ${goalsDone} goal${goalsDone === 1 ? "" : "s"}`);
    $("repSummary").textContent = "Great week — you " + parts.join(", ") + ".";
  }
  const max = Math.max(1, ...days.map((d) => d.min));
  $("repChart").innerHTML = days.map((d) => `<div class="timer-bar"><b>${d.min}</b><i style="height:${Math.max(4, Math.round((d.min / max) * 88))}px"></i><span>${d.label.split(" ")[0]}</span></div>`).join("");
  $("repDays").innerHTML = days.map((d) => `<div class="item"><div class="row"><strong>${esc(d.label)}</strong><span>${d.min} min studied</span></div><small>${d.notes} note${d.notes === 1 ? "" : "s"} · ${d.hw} homework done</small></div>`).join("");
  // All-time footer
  const allLog = Object.values(log).reduce((a, b) => a + b, 0);
  const allNotes = getAll("notes").length;
  const allHwDone = getAll("homework").filter((h) => h.status === "done").length;
  $("repAllTime").textContent = `All time in StudyNest: ${allLog} min studied · ${allNotes} notes · ${allHwDone} homework done · ${goalsDone} goal${goalsDone === 1 ? "" : "s"} achieved.`;
}

// ---- Profile (Account tab) ----
let profileEditing = false;
function avatarHTML(user) {
  const p = user.profile || {};
  if (p.photo) return `<img src="${p.photo}" alt="Profile picture">`;
  return esc(initials(user.name));
}
function refreshProfile() {
  const p = currentUser.profile || {};
  const hasProfile = !!currentUser.profile;
  $("accountTitle").textContent = `Signed in as ${currentUser.name} · ${currentUser.email}`;
  $("profileName").textContent = currentUser.name;
  $("profileEmail").textContent = currentUser.email;
  const from = [p.city, p.country].filter(Boolean).join(", ");
  $("profileFrom").textContent = from ? "From " + from : "";
  $("profileEdu").textContent = [p.level, p.school].filter(Boolean).join(" — ") || "";
  $("profileSubjects").textContent = p.subjects ? "Studying " + p.subjects : "";
  $("profileBio").textContent = p.bio || "";
  $("profileEmptyText").classList.toggle("hidden", hasProfile);
  $("avatarBox").innerHTML = avatarHTML(currentUser);
  // The profile form shows while editing, or when no profile exists yet.
  $("profileFormWrap").classList.toggle("hidden", hasProfile && !profileEditing);
  if (!hasProfile || profileEditing) {
    $("profName").value = currentUser.name || "";
    $("profCountry").value = p.country || "";
    $("profCity").value = p.city || "";
    $("profLevel").value = p.level || "";
    $("profSchool").value = p.school || "";
    $("profSubjects").value = p.subjects || "";
    $("profBio").value = p.bio || "";
  }
  refreshTopAccount();
  // CV stats.
  const goals = getAll("goals");
  const goalsDone = goals.filter((g) => (g.percent || 0) >= 100).length;
  const log = studyLog();
  const totalMin = Object.values(log).reduce((a, b) => a + b, 0);
  const joined = currentUser.created ? fmtDateLong(currentUser.created.slice(0, 10)) : "—";
  $("cvStats").innerHTML = [
    ["Programmes", getAll("programmes").length],
    ["Notes", getAll("notes").length],
    ["Homework done", `${getAll("homework").filter((h) => h.status === "done").length} of ${getAll("homework").length}`],
    ["Study time (all time)", totalMin + " min"],
    ["Goals achieved", `${goalsDone} of ${goals.length}`],
    ["Member since", joined],
  ].map(([k, v]) => `<div class="item"><div class="row"><span>${esc(k)}</span><strong>${esc(String(v))}</strong></div></div>`).join("");
}
$("editProfileBtn").onclick = () => {
  profileEditing = true;
  refreshProfile();
  $("profName").focus();
};
$("profileCancelBtn").onclick = () => { profileEditing = false; refreshProfile(); };
 $("profileForm").onsubmit = async (e) => {
  e.preventDefault();
  const name = $("profName").value.trim() || currentUser.name;
  const profile = {
    ...(currentUser.profile || {}),
    country: $("profCountry").value.trim(),
    city: $("profCity").value.trim(),
    level: $("profLevel").value,
    school: $("profSchool").value.trim(),
    subjects: $("profSubjects").value.trim(),
    bio: $("profBio").value.trim(),
  };
  currentUser.name = name;
  currentUser.profile = profile;
  try {
    await setDoc(doc(db, "users", fbUser.uid), { name, profile }, { merge: true });
    if (name !== fbUser.displayName) { try { await updateProfile(fbUser, { displayName: name }); } catch (err) { /* the name is still saved above */ } }
  } catch (err) {
    console.warn("StudyNest: could not save the profile online yet", err);
    showSyncBanner();
  }
  profileEditing = false;
  $("greeting").textContent = "Hello, " + firstName();
  refreshProfile();
  refreshSubjectSuggestions();
};

// Profile picture:
$("photoInput").onchange = (e) => {
  const file = e.target.files[0];
  if (!file) return;
  if (!file.type.startsWith("image/")) { toast("Please choose a picture file."); return; }
  const reader = new FileReader();
  reader.onload = () => {
    const img = new Image();
    img.onload = () => {
      const max = 512;
      const scale = Math.min(1, max / Math.max(img.width, img.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL("image/jpeg", 0.85);
      currentUser.profile = { ...(currentUser.profile || {}), photo: dataUrl };
setDoc(doc(db, "users", fbUser.uid), { profile: currentUser.profile }, { merge: true }).catch((err) => {
  console.warn("StudyNest: could not save the picture online yet", err);
  showSyncBanner();
});
refreshProfile();
    };
    img.src = reader.result;
  };
  reader.readAsDataURL(file);
  e.target.value = "";
};
$("removePhotoBtn").onclick = () => {
  if (!currentUser.profile?.photo) return;
  delete currentUser.profile.photo;
  setDoc(doc(db, "users", fbUser.uid), { profile: { photo: deleteField() } }, { merge: true }).catch((err) => {
    console.warn("StudyNest: could not remove the picture online yet", err);
    showSyncBanner();
  });
  refreshProfile();
};

// CV summary:
$("copyCvBtn").onclick = async () => {
  const text = $("cvSummary").textContent;
  try { await navigator.clipboard.writeText(text); }
  catch {
    const ta = document.createElement("textarea");
    ta.value = text; document.body.appendChild(ta); ta.select();
    try { document.execCommand("copy"); } catch { /* clipboard unavailable */ }
    ta.remove();
  }
  $("cvCopied").classList.remove("hidden");
  setTimeout(() => $("cvCopied").classList.add("hidden"), 2000);
};

// Owner tools: motivational sentence only. Learner data is private per
// account (see firestore.rules); there is no learner list in this app.
function refreshOwnerPanel() {
  const item = $("ownerMenuItem");
  if (item) item.classList.toggle("hidden", !isOwner());
  if (!isOwner()) return;
  const m = getMotivation();
  const input = $("ownerMotivationInput");
  if (input) input.value = m.text || "";
  const remove = $("ownerMotivationRemove");
  if (remove) remove.classList.toggle("hidden", !m.text);
  const now = $("ownerMotivationNow");
  if (now) now.textContent = m.text
    ? `Showing now: "${m.text}" — ${m.likes.length} likes, ${m.dislikes.length} dislikes.`
    : "No motivational sentence yet.";
}

// Motivational sentence
$("ownerMotivationSave").onclick = () => {
  const text = $("ownerMotivationInput").value.trim();
  if (!text) return;
  const m = getMotivation();
  if (m.text !== text) saveMotivation({ text, likes: [], dislikes: [] }); // counts reset when the sentence changes
  refreshMotivation();
  refreshOwnerPanel();
};
$("ownerMotivationRemove").onclick = () => {
  saveMotivation({ text: "", likes: [], dislikes: [] });
  refreshMotivation();
  refreshOwnerPanel();
};

// ---- Load an item into its sheet form for editing ----
function editProg(id) {
  const p = getAll("programmes").find((x) => x.id === id); if (!p) return;
  pendingColour.prog = p.colour || "";
  pendingAttach.prog = []; renderAttachPreview("prog");
  $("progName").value = p.name || "";
  $("progInstitution").value = p.institution || "";
  $("progCategory").value = p.category || "";
  $("progGoal").value = p.goal || "";
  $("progDescription").value = p.description || "";
  $("progStatus").value = p.status || "active";
  $("progStart").value = p.start || "";
  $("progEnd").value = p.end || "";
  $("progSubjects").value = (p.subjects || []).join(", ");
  renderColourPickers();
  setEditing("programmes", id);
  openSheet("programmes", "Edit programme");
  $("progName").focus();
}
function editNote(id) {
  const n = getAll("notes").find((x) => x.id === id); if (!n) return;
  pendingColour.note = n.colour || "";
  pendingAttach.note = []; renderAttachPreview("note");
  $("noteProg").value = n.progId || "";
  $("noteSubject").value = n.subject || "";
  $("noteTitle").value = n.title || "";
  $("noteBody").value = n.body || "";
  renderColourPickers();
  setEditing("notes", id);
  openSheet("notes", "Edit note");
  $("noteTitle").focus();
}
function editHw(id) {
  const h = getAll("homework").find((x) => x.id === id); if (!h) return;
  pendingColour.hw = h.colour || "";
  pendingAttach.hw = []; renderAttachPreview("hw");
  $("hwProg").value = h.progId || "";
  $("hwSubject").value = h.subject || "";
  $("hwTask").value = h.task || "";
  $("hwDetails").value = h.details || "";
  $("hwDue").value = h.due || "";
  $("hwPriority").value = h.priority || "Normal";
  $("hwStatus").value = h.status || "todo";
  $("hwFileExisting").innerHTML = h.file
    ? `<p><svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21.4 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.2-9.19a4 4 0 1 1 5.65 5.66l-9.2 9.19a2 2 0 0 1-2.82-2.83l8.49-8.48"/></svg> <a href="${h.file.dataUrl}" download="${esc(h.file.name)}">${esc(h.file.name)}</a> <small>(${(h.file.size / 1024).toFixed(0)} KB)</small> <button type="button" class="btn ghost" data-remove-hwfile="${h.id}">Remove</button></p>` : "";
  renderColourPickers();
  setEditing("homework", id);
  openSheet("homework", "Edit homework");
  $("hwTask").focus();
}
function editGoal(id) {
  const g = getAll("goals").find((x) => x.id === id); if (!g) return;
  pendingColour.goal = g.colour || "";
  pendingAttach.goal = []; renderAttachPreview("goal");
  $("goalProg").value = g.progId || "";
  $("goalTitle").value = g.title || "";
  $("goalTargetDate").value = g.targetDate || "";
  $("goalSlider").value = g.percent || 0;
  updateGoalSliderLabel();
  renderColourPickers();
  setEditing("goals", id);
  openSheet("goals", "Edit goal");
  $("goalTitle").focus();
}
function editRes(id) {
  const r = getAll("resources").find((x) => x.id === id); if (!r) return;
  pendingColour.res = r.colour || "";
  pendingAttach.res = []; renderAttachPreview("res");
  $("resProg").value = r.progId || "";
  $("resSubject").value = r.subject || "";
  $("resTitle").value = r.title || "";
  $("resLink").value = r.link || "";
  $("resNote").value = r.note || "";
  $("resFileExisting").innerHTML = r.file
    ? `<p><svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21.4 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.2-9.19a4 4 0 1 1 5.65 5.66l-9.2 9.19a2 2 0 0 1-2.82-2.83l8.49-8.48"/></svg> <a href="${r.file.dataUrl}" download="${esc(r.file.name)}">${esc(r.file.name)}</a> <small>(${(r.file.size / 1024).toFixed(0)} KB)</small> <button type="button" class="btn ghost" data-remove-resfile="${r.id}">Remove</button></p>` : "";
  renderColourPickers();
  setEditing("resources", id);
  openSheet("resources", "Edit resource");
  $("resTitle").focus();
}
function editDate(id) {
  const s = getAll("dates").find((x) => x.id === id); if (!s) return;
  pendingColour.date = s.colour || "";
  pendingAttach.date = []; renderAttachPreview("date");
  $("dateDate").value = s.date || "";
  $("dateTitle").value = s.title || "";
  $("dateType").value = s.type || "Other";
  $("dateNote").value = s.note || "";
  $("dateYearly").checked = !!s.yearly;
  renderColourPickers();
  setEditing("dates", id);
  showTab("calendar");
  $("dateTitle").focus();
}

// ---- Forms ----
document.querySelectorAll(".preset").forEach((b) => {
  b.onclick = () => { $("progName").value = b.dataset.preset; $("progName").focus(); };
});
$("progForm").onsubmit = (e) => {
  e.preventDefault();
  const progs = getAll("programmes");
  const subjects = $("progSubjects").value.split(",").map((s) => s.trim()).filter(Boolean);
  if (editing && editing.kind === "programmes") {
    const p = progs.find((x) => x.id === editing.id);
    if (p) {
      p.name = $("progName").value.trim();
      p.institution = $("progInstitution").value.trim();
      p.category = $("progCategory").value.trim();
      p.goal = $("progGoal").value.trim();
      p.description = $("progDescription").value.trim();
      p.status = $("progStatus").value;
      p.subjects = subjects;
      p.start = $("progStart").value;
      p.end = $("progEnd").value;
      p.colour = pendingColour.prog || PROG_COLOURS[progs.indexOf(p) % PROG_COLOURS.length];
      p.attachments = [...(p.attachments || []), ...pendingAttach.prog];
      saveItemWithAttachments("programmes", progs, p);
    }
    setEditing(null);
  } else {
    const item = {
      id: uid(), name: $("progName").value.trim(), institution: $("progInstitution").value.trim(),
      category: $("progCategory").value.trim(), goal: $("progGoal").value.trim(),
      description: $("progDescription").value.trim(), status: $("progStatus").value,
      subjects, start: $("progStart").value, end: $("progEnd").value,
      colour: pendingColour.prog || PROG_COLOURS[progs.length % PROG_COLOURS.length],
      attachments: pendingAttach.prog.slice(), created: new Date().toISOString(),
    };
    progs.push(item);
    saveItemWithAttachments("programmes", progs, item);
  }
  pendingAttach.prog = [];
  pendingColour.prog = "";
  renderAttachPreview("prog");
  renderColourPickers();
  e.target.reset();
  closeSheet();
  refreshAll();
};
$("noteForm").onsubmit = (e) => {
  e.preventDefault();
  const notes = getAll("notes");
  if (editing && editing.kind === "notes") {
    const n = notes.find((x) => x.id === editing.id);
    if (n) {
      n.progId = resolveProgId($("noteProg").value);
      n.subject = $("noteSubject").value.trim();
      n.title = $("noteTitle").value.trim();
      n.body = $("noteBody").value.trim();
      n.colour = pendingColour.note || "";
      n.attachments = [...(n.attachments || []), ...pendingAttach.note];
      n.updatedAt = new Date().toISOString();
      saveItemWithAttachments("notes", notes, n);
    }
    setEditing(null);
  } else {
    const item = {
      id: uid(), progId: resolveProgId($("noteProg").value), subject: $("noteSubject").value.trim(),
      title: $("noteTitle").value.trim(), body: $("noteBody").value.trim(),
      pinned: false, created: new Date().toISOString(), updatedAt: new Date().toISOString(),
      colour: pendingColour.note || "",
      attachments: pendingAttach.note.slice(),
    };
    notes.unshift(item);
    saveItemWithAttachments("notes", notes, item);
  }
  pendingAttach.note = [];
  pendingColour.note = "";
  renderAttachPreview("note");
  renderColourPickers();
  e.target.reset();
  closeSheet();
  refreshAll();
};
$("hwForm").onsubmit = (e) => {
  e.preventDefault();
  const file = $("hwFile").files[0];
  const addHw = (fileData) => {
    const hw = getAll("homework");
    let task = $("hwTask").value.trim();
    if (!task && fileData) task = fileData.name;
    if (editing && editing.kind === "homework") {
      const h = hw.find((x) => x.id === editing.id);
      if (h) {
        h.progId = resolveProgId($("hwProg").value);
        h.subject = $("hwSubject").value.trim();
        h.task = task || h.task;
        h.details = $("hwDetails").value.trim();
        h.due = $("hwDue").value;
        h.priority = $("hwPriority").value;
        h.status = $("hwStatus").value;
        h.done = h.status === "done";
        h.doneAt = h.status === "done" ? (h.doneAt || todayStr()) : null;
        h.colour = pendingColour.hw || "";
        if (fileData) h.file = fileData;
        h.attachments = [...(h.attachments || []), ...pendingAttach.hw];
        saveItemWithAttachments("homework", hw, h);
      }
      setEditing(null);
    } else {
      if (!task) { toast("Please write the task, or attach a file."); return; }
      const item = {
        id: uid(), progId: resolveProgId($("hwProg").value), subject: $("hwSubject").value.trim(),
        task, details: $("hwDetails").value.trim(),
        due: $("hwDue").value, priority: $("hwPriority").value, status: $("hwStatus").value,
        done: $("hwStatus").value === "done", doneAt: $("hwStatus").value === "done" ? todayStr() : null,
        file: fileData, colour: pendingColour.hw || "",
        attachments: pendingAttach.hw.slice(), created: new Date().toISOString(),
      };
      hw.push(item);
      saveItemWithAttachments("homework", hw, item);
    }
    pendingAttach.hw = [];
    pendingColour.hw = "";
    renderAttachPreview("hw");
    renderColourPickers();
    $("hwFileExisting").innerHTML = "";
    e.target.reset();
    closeSheet();
    refreshAll();
  };
  if (file) {
    if (file.size > ATTACH_MAX) { toast("That file is too big to save in the browser (over 2 MB). Please use a smaller file, or add its link instead."); return; }
    const reader = new FileReader();
    reader.onload = () => addHw({ name: file.name, size: file.size, dataUrl: reader.result });
    reader.readAsDataURL(file);
  } else addHw(null);
};
$("goalForm").onsubmit = (e) => {
  e.preventDefault();
  const goals = getAll("goals");
  const pct = parseInt($("goalSlider").value, 10) || 0;
  if (editing && editing.kind === "goals") {
    const g = goals.find((x) => x.id === editing.id);
    if (g) {
      g.progId = resolveProgId($("goalProg").value);
      g.title = $("goalTitle").value.trim();
      g.targetDate = $("goalTargetDate").value;
      g.percent = pct;
      g.colour = pendingColour.goal || "";
      g.attachments = [...(g.attachments || []), ...pendingAttach.goal];
      saveItemWithAttachments("goals", goals, g);
    }
    setEditing(null);
  } else {
    const item = {
      id: uid(), progId: resolveProgId($("goalProg").value), title: $("goalTitle").value.trim(),
      targetDate: $("goalTargetDate").value, percent: pct,
      created: new Date().toISOString(),
      colour: pendingColour.goal || "",
      attachments: pendingAttach.goal.slice(),
    };
    goals.push(item);
    saveItemWithAttachments("goals", goals, item);
  }
  pendingAttach.goal = [];
  pendingColour.goal = "";
  renderAttachPreview("goal");
  renderColourPickers();
  e.target.reset();
  $("goalSlider").value = 0;
  updateGoalSliderLabel();
  closeSheet();
  refreshAll();
};
$("resForm").onsubmit = (e) => {
  e.preventDefault();
  const file = $("resFile").files[0];
  const addRes = (fileData) => {
    const res = getAll("resources");
    if (editing && editing.kind === "resources") {
      const r = res.find((x) => x.id === editing.id);
      if (r) {
        r.progId = resolveProgId($("resProg").value);
        r.subject = $("resSubject").value.trim();
        r.title = $("resTitle").value.trim();
        r.link = normaliseLink($("resLink").value);
        r.note = $("resNote").value.trim();
        r.colour = pendingColour.res || "";
        if (fileData) r.file = fileData;
        r.attachments = [...(r.attachments || []), ...pendingAttach.res];
        saveItemWithAttachments("resources", res, r);
      }
      setEditing(null);
    } else {
      const item = {
        id: uid(), progId: resolveProgId($("resProg").value), subject: $("resSubject").value.trim(),
        title: $("resTitle").value.trim(), link: normaliseLink($("resLink").value),
        note: $("resNote").value.trim(), file: fileData,
        colour: pendingColour.res || "",
        attachments: pendingAttach.res.slice(), created: new Date().toISOString(),
      };
      res.unshift(item);
      saveItemWithAttachments("resources", res, item);
    }
    pendingAttach.res = [];
    pendingColour.res = "";
    renderAttachPreview("res");
    renderColourPickers();
    $("resFileExisting").innerHTML = "";
    e.target.reset();
    closeSheet();
    refreshAll();
  };
  if (file) {
    if (file.size > ATTACH_MAX) { toast("That file is too big to save in the browser (over 2 MB). Please use a smaller file, or add its link instead."); return; }
    const reader = new FileReader();
    reader.onload = () => addRes({ name: file.name, size: file.size, dataUrl: reader.result });
    reader.readAsDataURL(file);
  } else addRes(null);
};

// ---- Global action buttons ----
document.addEventListener("click", (e) => {
  const t = e.target.closest("button"); if (!t) return;
  if (t.dataset.colourPick !== undefined) {
    const [key, hex] = t.dataset.colourPick.split("|");
    pendingColour[key] = hex || "";
    renderColourPickers();
    return;
  }
  if (t.dataset.openProg) return renderProgDetail(t.dataset.openProg);
  if (t.dataset.editProg) return editProg(t.dataset.editProg);
  if (t.dataset.editNote) return editNote(t.dataset.editNote);
  if (t.dataset.editHw) return editHw(t.dataset.editHw);
  if (t.dataset.editGoal) return editGoal(t.dataset.editGoal);
  if (t.dataset.editRes) return editRes(t.dataset.editRes);
  if (t.dataset.editDate) return editDate(t.dataset.editDate);
  if (t.dataset.delNote) { pendingDelete = { kind: "notes", id: t.dataset.delNote }; refreshAll(); return; }
  if (t.dataset.delProg) { pendingDeleteProg = true; renderProgDetail(currentDetailProgId); return; }
  if (t.dataset.confirmDel !== undefined) {
    if (pendingDelete && pendingDelete.kind === "notes") {
      saveAll("notes", getAll("notes").filter((x) => x.id !== pendingDelete.id));
    }
    pendingDelete = null;
    refreshAll();
    return;
  }
  if (t.dataset.confirmDelProg) {
    const id = t.dataset.confirmDelProg;
    // Notes and homework stay, as general items;
    const notes = getAll("notes").map((n) => n.progId === id ? { ...n, progId: "" } : n);
    saveAll("notes", notes);
    const hw = getAll("homework").map((h) => h.progId === id ? { ...h, progId: "" } : h);
    saveAll("homework", hw);
    saveAll("programmes", getAll("programmes").filter((x) => x.id !== id));
    pendingDeleteProg = false;
    currentDetailProgId = null;
    showTab("programmes");
    refreshAll();
    return;
  }
  if (t.dataset.cancelDel !== undefined) { pendingDelete = null; pendingDeleteProg = false; refreshAll(); if (hubTab === "progdetail" && currentDetailProgId) renderProgDetail(currentDetailProgId); return; }
  // Immediate deletes (homework, goals, resources, special dates).
  const del = (kind, attr) => { const id = t.dataset[attr]; if (!id) return true; saveAll(kind, getAll(kind).filter((x) => x.id !== id)); refreshAll(); return true; };
  if (t.dataset.delHw) return del("homework", "delHw");
  if (t.dataset.delGoal) return del("goals", "delGoal");
  if (t.dataset.delRes) return del("resources", "delRes");
  if (t.dataset.delDate) return del("dates", "delDate");
  if (t.dataset.delAttach) {
    const [kind, itemId, attId] = t.dataset.delAttach.split("|");
    if (kind === "pageattachments") {
      const atts = getPageAttachments(itemId).filter((a) => a.id !== attId);
      savePageAttachments(itemId, atts);
      renderPageAttachments(itemId);
      return;
    }
    const items = getAll(kind);
    const it = items.find((x) => x.id === itemId);
    if (it && it.attachments) { it.attachments = it.attachments.filter((a) => a.id !== attId); saveAll(kind, items); }
    refreshAll();
    if (hubTab === "progdetail" && currentDetailProgId) renderProgDetail(currentDetailProgId);
    return;
  }
  if (t.dataset.delPending) {
    const [key, attId] = t.dataset.delPending.split("|");
    pendingAttach[key] = (pendingAttach[key] || []).filter((a) => a.id !== attId);
    renderAttachPreview(key);
    return;
  }
  if (t.dataset.pdfToggle) {
    const view = document.querySelector(`[data-pdf-view="${t.dataset.pdfToggle}"]`);
    if (view) {
      const hidden = view.classList.toggle("hidden");
      t.textContent = hidden ? "View PDF" : "Hide PDF";
    }
    return;
  }
  if (t.dataset.delSubject) {
    const progs = getAll("programmes");
    const p = progs.find((x) => x.id === currentDetailProgId);
    if (p) { p.subjects = (p.subjects || []).filter((s2) => s2 !== t.dataset.delSubject); saveAll("programmes", progs); renderProgDetail(currentDetailProgId); refreshAll(); }
    return;
  }
  if (t.dataset.removeHwfile) {
    const hw = getAll("homework");
    const h = hw.find((x) => x.id === t.dataset.removeHwfile);
    if (h) { h.file = null; saveAll("homework", hw); $("hwFileExisting").innerHTML = ""; refreshAll(); }
    return;
  }
  if (t.dataset.removeResfile) {
    const res = getAll("resources");
    const r = res.find((x) => x.id === t.dataset.removeResfile);
    if (r) { r.file = null; saveAll("resources", res); $("resFileExisting").innerHTML = ""; refreshAll(); }
    return;
  }
  if (t.dataset.pinNote) { const notes = getAll("notes"); const n = notes.find((x) => x.id === t.dataset.pinNote); if (n) n.pinned = !n.pinned; saveAll("notes", notes); refreshAll(); return; }
  if (t.dataset.toggleHw) {
    const hw = getAll("homework"); const h = hw.find((x) => x.id === t.dataset.toggleHw);
    if (h) {
      const done = h.status !== "done";
      h.status = done ? "done" : "todo";
      h.done = done;
      h.doneAt = done ? todayStr() : null;
    }
    saveAll("homework", hw); refreshAll(); return;
  }
  if (t.dataset.goalMinus || t.dataset.goalPlus || t.dataset.goalAchieved) {
    const goals = getAll("goals");
    const id = t.dataset.goalMinus || t.dataset.goalPlus || t.dataset.goalAchieved;
    const g = goals.find((x) => x.id === id);
    if (g) {
      if (t.dataset.goalAchieved) g.percent = 100;
      else g.percent = Math.max(0, Math.min(100, (g.percent || 0) + (t.dataset.goalPlus ? 10 : -10)));
      saveAll("goals", goals); refreshAll();
    }
    return;
  }
  if (t.dataset.delSession) {
    saveTimerSessions(timerSessions().filter((s) => s.id !== t.dataset.delSession));
    refreshTimerPanel();
    return;
  }
});
$("exportBtn").onclick = () => {
  const data = {
    user: currentUser.email, name: currentUser.name, profile: currentUser.profile || null,
    programmes: getAll("programmes"), notes: getAll("notes"), homework: getAll("homework"),
    goals: getAll("goals"), resources: getAll("resources"), dates: getAll("dates"),
    studyLog: studyLog(), timerSessions: timerSessions(), pageAttachments: getAll("pageattachments"),
  };
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
  a.download = "studynest-export.json";
  a.click();
};


// ---- Demo mode: sample data, browser only, never saved to an account ----
function enterDemo() {
  demoMode = true;
  fbUser = null;
  const t = new Date(); const iso = (off) => { const d = new Date(t); d.setDate(d.getDate() + off); return localDateStr(d); };
  currentUser = { uid: "demo", email: "demo@studynest.local", name: "Demo Learner", created: "", profile: null, emailVerified: true };
  cache = {
    programmes: [
      { id: "demo-prog-1", name: "Computer Engineering (sample)", institution: "Sample University", category: "Bachelor's degree", goal: "Finish first year modules", description: "Sample programme shown in demo mode.", subjects: ["Calculus", "Programming", "Physics"], start: iso(-60), end: iso(300), status: "active", colour: "#3b5bdb", attachments: [], created: new Date().toISOString() },
      { id: "demo-prog-2", name: "IELTS Preparation (sample)", institution: "", category: "Course", goal: "Band 7.5", description: "Sample language course.", subjects: ["Reading", "Writing"], start: iso(-20), end: iso(90), status: "active", colour: "#14b8a6", attachments: [], created: new Date().toISOString() },
    ],
    notes: [
      { id: "demo-note-1", progId: "demo-prog-1", subject: "Calculus", title: "Limits — sample note", body: "A limit describes the value a function approaches. This is sample demo content.", pinned: true, colour: "", attachments: [], created: new Date().toISOString(), updatedAt: new Date().toISOString() },
      { id: "demo-note-2", progId: "demo-prog-1", subject: "Programming", title: "Loops in C — sample note", body: "for, while and do while. Sample demo content.", pinned: false, colour: "", attachments: [], created: new Date().toISOString(), updatedAt: new Date().toISOString() },
    ],
    homework: [
      { id: "demo-hw-1", progId: "demo-prog-1", subject: "Calculus", task: "Chapter 3 exercises (sample)", details: "Questions 1 to 10.", due: iso(1), priority: "High", status: "todo", done: false, doneAt: null, file: null, colour: "", attachments: [], created: new Date().toISOString() },
      { id: "demo-hw-2", progId: "demo-prog-2", subject: "Writing", task: "Essay draft (sample)", details: "", due: iso(4), priority: "Normal", status: "inprogress", done: false, doneAt: null, file: null, colour: "", attachments: [], created: new Date().toISOString() },
      { id: "demo-hw-3", progId: "demo-prog-1", subject: "Physics", task: "Lab report (sample)", details: "", due: iso(-2), priority: "Normal", status: "done", done: true, doneAt: iso(-2), file: null, colour: "", attachments: [], created: new Date().toISOString() },
    ],
    goals: [ { id: "demo-goal-1", progId: "demo-prog-1", title: "Finish 12 chapters (sample)", targetDate: iso(120), percent: 40, colour: "", attachments: [], created: new Date().toISOString() } ],
    resources: [ { id: "demo-res-1", progId: "demo-prog-1", subject: "Calculus", title: "Sample resource link", link: "https://example.com", note: "Sample demo resource.", file: null, colour: "", attachments: [], created: new Date().toISOString() } ],
    dates: [ { id: "demo-date-1", date: iso(7), title: "Sample exam", type: "Exam", note: "", yearly: false, created: new Date().toISOString(), colour: "", attachments: [] } ],
    timersessions: [], pageattachments: [],
    studylog: { [iso(-1)]: 45, [iso(-2)]: 60, [iso(0)]: 25 },
    timersettings: { study: 25, break: 5 },
  };
  motivationCache = { text: "Small steps every day. (sample)", likes: [], dislikes: [] };
  $("demoBanner").classList.remove("hidden");
  showApp();
}
function exitDemo() {
  demoMode = false;
  currentUser = null;
  cache = {};
  $("demoBanner").classList.add("hidden");
  showAuth();
}
$("demoBtn").onclick = enterDemo;
$("demoExitBtn").onclick = exitDemo;

function showApp() {
  $("authScreen").classList.add("hidden");
  $("appScreen").classList.remove("hidden");
  $("menuBtn").classList.remove("hidden");
  $("accountBtn").classList.remove("hidden");
  $("greeting").textContent = "Hello, " + firstName();
  refreshVerifyBanner();
  refreshProfile();
  renderTimer();
  refreshTimerSettingsUI();
  refreshTimerPanel();
  showTab("home");
  refreshAll();
}
function showAuth() {
  $("appScreen").classList.add("hidden");
  $("menuBtn").classList.add("hidden");
  $("accountBtn").classList.add("hidden");
  $("authScreen").classList.remove("hidden");
  setMode("signin"); // Sign in opens by default on every load
  if (pendingAuthMessage) {
    const el = $("authError");
    el.textContent = pendingAuthMessage;
    el.classList.remove("hidden");
    pendingAuthMessage = "";
  }
}
// Boot: Firebase Authentication decides which screen to show.
onAuthStateChanged(auth, (user) => {
  if (demoMode) return; // entering demo wins over any late auth callback
  if (user) {
    enterApp(user, "");
  } else {
    if (demoMode) return;
    fbUser = null;
    currentUser = null;
    loadPromise = null;
    loadUid = null;
    cache = {};
    lastSynced = {};
    learners = [];
    motivationCache = { text: "", likes: [], dislikes: [] };
    showAuth();
  }
});
