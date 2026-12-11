// StudyNest — app logic. All data is stored in this browser (localStorage).
// Files: index.html (page), styles.css (look), app.js (this file — behaviour).
// Demo only: passwords are hashed with SHA-256 in the browser. That is NOT
// real security. Real login, email verification and strong-password rules
// live only in the hosted StudyNest app. Accounts live per browser/origin
// in this file version — they do not carry over to the hosted version.
//
// Owner rule (local kit only): the account with the owner's email
// (ananda127499@gmail.com) is the owner of StudyNest. If that account
// does not exist in this browser yet, the first account created is the
// owner (fallback), exactly like the hosted app. Only the owner sees the
// "Owner panel" in the menu and on it can see the website totals, every
// registered learner, remove a learner, and write, change or remove the
// motivation sentence on the Home page. Every learner sees the sentence
// and can Like or Dislike it.
const OWNER_EMAIL = "ananda127499@gmail.com";
function isOwnerUser(email) {
  const users = getUsers();
  if (users[OWNER_EMAIL]) return email === OWNER_EMAIL;
  return !!users[email]?.isOwner; // fallback: first account created is the owner
}

const $ = (id) => document.getElementById(id);
const store = {
  read(key, fallback) { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } },
  write(key, value) { localStorage.setItem(key, JSON.stringify(value)); },
};
const hash = async (text) => {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
};

// Hosted colour palette: blue, teal, green, amber, rust, pink, plum, slate.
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
// Old kit colours mapped onto the hosted palette (Purple→Plum, Orange→Rust, Red→Slate).
const OLD_COLOUR_MAP = { "#a855f7": "#9333a6", "#f97316": "#c2410c", "#ef4444": "#64748b" };
function normaliseColour(c) { return OLD_COLOUR_MAP[c] || c || ""; }
function colourName(hex) { return (ITEM_COLOURS.find((c) => c.hex === hex) || {}).name || ""; }

const todayStr = () => new Date().toISOString().slice(0, 10);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const initials = (name) => (name || "?").trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase() || "?";
const fmtDateLong = (ds) => { try { return new Date(ds + "T00:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }); } catch { return ds || ""; } };

let mode = "signin"; // "create" or "signin" — Sign in opens by default on every load
let currentUser = store.read("studynest:session", null);
if (currentUser) {
  // The users store is authoritative: refresh the session copy from it, so a
  // saved profile always shows even if the session copy is older.
  const fresh = getUsers()[currentUser.email];
  if (fresh) currentUser = fresh;
}
let hubTab = "home";

// ---- Colour mode: Light / Dark / System (saved per account) ----
// Saved per account under "learner-hub-theme-mode". System follows the
// device setting and updates live if the device setting changes.
const themeMedia = window.matchMedia("(prefers-color-scheme: dark)");
function themeKey(email) { return `studynest:${email}:learner-hub-theme-mode`; }
function savedThemeChoice() {
  if (currentUser) {
    const perAccount = store.read(themeKey(currentUser.email), null);
    if (perAccount) return perAccount;
    const legacy = store.read(`studynest:${currentUser.email}:theme`, null);
    if (legacy) return legacy;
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
  // Keep the Mode section in the hamburger menu in sync (check mark on the active mode).
  document.querySelectorAll("[data-theme-choice]").forEach((b) =>
    b.classList.toggle("active", b.dataset.themeChoice === choice));
}
function setTheme(choice) {
  if (currentUser) store.write(themeKey(currentUser.email), choice);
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
    btn.textContent = show ? "🙈" : "👁️";
  };
});

function getUsers() { return store.read("studynest:users", {}); }
function saveUsers(users) { store.write("studynest:users", users); }

$("authForm").onsubmit = async (e) => {
  e.preventDefault();
  const name = $("authName").value.trim();
  const email = $("authEmail").value.trim().toLowerCase();
  const pass = $("authPass").value;
  const pass2 = $("authPass2").value;
  const users = getUsers();
  const fail = (msg) => { const el = $("authError"); el.textContent = msg; el.classList.remove("hidden"); };
  if (pass.length < 8) return fail("Password must be at least 8 characters.");
  if (mode === "create") {
    if (!name) return fail("Please enter your name.");
    if (pass !== pass2) return fail("Passwords do not match. Please type the same password twice.");
    if (users[email]) return fail("An account with this email already exists. Sign in instead.");
    // The first account created in this browser is the owner (fallback — see OWNER_EMAIL above).
    const isOwner = Object.keys(users).length === 0;
    users[email] = { name, email, passHash: await hash(pass), isOwner, created: new Date().toISOString(), profile: null };
    saveUsers(users);
    login(users[email]);
  } else {
    const user = users[email];
    if (!user || user.passHash !== (await hash(pass))) return fail("Wrong email or password. Try again.");
    login(user);
  }
};

function login(user) {
  currentUser = user;
  store.write("studynest:session", user);
  applyTheme(savedThemeChoice()); // each account keeps its own colour mode
  showApp();
}
$("logoutBtn").onclick = () => { currentUser = null; localStorage.removeItem("studynest:session"); applyTheme(savedThemeChoice()); showAuth(); };

// Change password (Account tab): current password must match, new one at least 8 characters.
$("changePassForm").onsubmit = async (e) => {
  e.preventDefault();
  const fail = (msg) => { const el = $("cpError"); el.textContent = msg; el.classList.remove("hidden"); $("cpOk").classList.add("hidden"); };
  const current = $("cpCurrent").value;
  const next = $("cpNew").value;
  const next2 = $("cpNew2").value;
  if (next.length < 8) return fail("New password must be at least 8 characters.");
  if (next !== next2) return fail("New passwords do not match. Please type the same password twice.");
  const users = getUsers();
  const user = users[currentUser.email];
  if (!user || user.passHash !== (await hash(current))) return fail("Current password is wrong. Try again.");
  user.passHash = await hash(next);
  saveUsers(users);
  currentUser = user;
  store.write("studynest:session", user);
  e.target.reset();
  $("cpError").classList.add("hidden");
  $("cpOk").classList.remove("hidden");
};

// ---- Data: programmes, notes, homework, goals, resources, study time (per user, in localStorage) ----
const key = (kind) => `studynest:${currentUser.email}:${kind}`;
const getAll = (kind) => store.read(key(kind), []);
const saveAll = (kind, items) => store.write(key(kind), items);
const progMap = () => Object.fromEntries(getAll("programmes").map((p) => [p.id, p]));
const firstName = () => (currentUser.name || "").split(" ")[0] || currentUser.name;
const isOwner = () => !!currentUser && isOwnerUser(currentUser.email);

// How many programmes / notes / homework one learner has (their own data keys).
function userDataCounts(email) {
  const read = (kind) => store.read(`studynest:${email}:${kind}`, []);
  const hw = read("homework");
  return { programmes: read("programmes").length, notes: read("notes").length, homework: hw.length, homeworkDone: hw.filter((h) => h.done).length };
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

// Turn a programme dropdown value into a real programme id.
// Own programmes pass their id through; a preset (value "preset:Name") is
// created as a real programme on first use, so the dropdowns are never empty.
// An empty value means "General" — notes/homework kept as general items.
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

// ---- One-time data migration: old kit shapes → hosted shapes ----
function migrateUserData() {
  if (!currentUser) return;
  let changed = false;
  // Programmes: type→category, cover→first attachment, hosted colours, status, attachments array.
  const progs = getAll("programmes").map((p) => {
    const q = { ...p };
    if (q.category === undefined) { q.category = q.type || ""; changed = true; }
    delete q.type;
    if (!q.attachments) q.attachments = [];
    if (q.cover) { q.attachments.unshift({ id: uid(), kind: "image", name: q.cover.name || "Cover picture", size: q.cover.size || 0, dataUrl: q.cover.dataUrl }); delete q.cover; changed = true; }
    if (q.status === undefined) { q.status = "active"; changed = true; }
    const nc = normaliseColour(q.colour);
    if (nc !== q.colour) { q.colour = nc; changed = true; }
    return q;
  });
  if (changed) saveAll("programmes", progs);
  // Notes: hosted colours, updatedAt, attachments array.
  changed = false;
  const notes = getAll("notes").map((n) => {
    const q = { ...n };
    const nc = normaliseColour(q.colour);
    if (nc !== q.colour) { q.colour = nc; changed = true; }
    if (!q.updatedAt) { q.updatedAt = q.created || new Date().toISOString(); changed = true; }
    if (!q.attachments) { q.attachments = []; changed = true; }
    return q;
  });
  if (changed) saveAll("notes", notes);
  // Homework: status + details, Normal priority, hosted colours.
  changed = false;
  const hw = getAll("homework").map((h) => {
    const q = { ...h };
    if (q.status === undefined) { q.status = q.done ? "done" : "todo"; changed = true; }
    if (q.status === "done") q.done = true;
    if (q.priority === "Medium") { q.priority = "Normal"; changed = true; }
    if (q.details === undefined) { q.details = ""; changed = true; }
    if (q.subject === undefined) { q.subject = ""; changed = true; }
    const nc = normaliseColour(q.colour);
    if (nc !== q.colour) { q.colour = nc; changed = true; }
    if (!q.attachments) { q.attachments = []; changed = true; }
    return q;
  });
  if (changed) saveAll("homework", hw);
  // Goals: percent model (from old target/current), targetDate, attachments.
  changed = false;
  const goals = getAll("goals").map((g) => {
    const q = { ...g };
    if (q.percent === undefined) {
      q.percent = g.target > 0 ? Math.min(100, Math.round(((g.current || 0) / g.target) * 100)) : 0;
      delete q.target; delete q.unit; delete q.current;
      changed = true;
    }
    if (q.targetDate === undefined) { q.targetDate = ""; changed = true; }
    const nc = normaliseColour(q.colour);
    if (nc !== q.colour) { q.colour = nc; changed = true; }
    if (!q.attachments) { q.attachments = []; changed = true; }
    return q;
  });
  if (changed) saveAll("goals", goals);
  // Resources: programme, link, file, note.
  changed = false;
  const res = getAll("resources").map((r) => {
    const q = { ...r };
    if (q.progId === undefined) { q.progId = ""; changed = true; }
    if (q.link === undefined) { q.link = ""; changed = true; }
    if (q.file === undefined) { q.file = null; changed = true; }
    if (q.note === undefined) { q.note = ""; changed = true; }
    const nc = normaliseColour(q.colour);
    if (nc !== q.colour) { q.colour = nc; changed = true; }
    if (!q.attachments) { q.attachments = []; changed = true; }
    return q;
  });
  if (changed) saveAll("resources", res);
  // Special dates: hosted colours, attachments array.
  changed = false;
  const dates = getAll("dates").map((s) => {
    const q = { ...s };
    const nc = normaliseColour(q.colour);
    if (nc !== q.colour) { q.colour = nc; changed = true; }
    if (!q.attachments) { q.attachments = []; changed = true; }
    return q;
  });
  if (changed) saveAll("dates", dates);
  // Old timer attachments (kind "timerattachments") move into page attachments.
  const oldTimer = store.read(key("timerattachments"), []);
  const timerItem = oldTimer.find((x) => x.id === "timer");
  if (timerItem && timerItem.attachments && timerItem.attachments.length) {
    const pages = getAll("pageattachments");
    let page = pages.find((x) => x.id === "timer");
    if (!page) { page = { id: "timer", attachments: [] }; pages.push(page); }
    page.attachments = [...(page.attachments || []), ...timerItem.attachments];
    saveAll("pageattachments", pages);
    localStorage.removeItem(key("timerattachments"));
  }
}

// ---- Attachments: pictures, PDF, video, audio, documents and links ----
// Learners can attach files to programmes, notes, homework, special dates,
// goals, resources and the page sections — only if they want to.
// An attachment is { id, kind: "image"|"file"|"link", name, mime, size, dataUrl?, url? }.
// Pictures are downscaled in the browser (max 1200 px wide, JPEG 0.8) so they
// fit in localStorage. Other files are saved only under 10 MB each. Links
// are just text. If the browser storage is full, the item is still saved —
// without its attachments — and the learner is told why.
const ATTACH_MAX = 10 * 1024 * 1024;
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
        ctx.fillStyle = "#ffffff"; // white behind transparent PNGs (JPEG has no transparency)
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
  if (file.size > ATTACH_MAX) return { error: "File too big (max 10 MB): " + file.name };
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
  if (a.kind === "link") return "🔗";
  if (a.kind === "image") return "🖼️";
  if (a.mime && a.mime.startsWith("video/")) return "🎬";
  if (a.mime && a.mime.startsWith("audio/")) return "🎵";
  return "📄";
}
function kindLabel(a) {
  if (a.kind === "link") return "Link";
  if (a.kind === "image") return "Picture";
  if (a.mime === "application/pdf") return "PDF";
  if (a.mime && a.mime.startsWith("video/")) return "Video";
  if (a.mime && a.mime.startsWith("audio/")) return "Audio";
  return "Document";
}
// One saved attachment: picture as a thumbnail (click opens it full-size),
// video/audio with native players, YouTube/Vimeo embedded, PDF behind a
// "View PDF" / "Hide PDF" in-page viewer, other files with kind + size +
// Download, links with "Open link". Every attachment has a Delete button.
function attachItemHTML(a, kind, itemId) {
  const del = `<button type="button" data-del-attach="${kind}|${itemId}|${a.id}">Delete</button>`;
  if (a.kind === "image") {
    return `<div class="attach"><a href="${a.dataUrl}" target="_blank" rel="noopener"><img src="${a.dataUrl}" alt="${esc(a.name)}" class="attach-thumb"></a><div class="attach-row"><span>${esc(a.name)}</span>${del}</div></div>`;
  }
  if (a.kind === "link") {
    const embed = embedUrl(a.url);
    if (embed) {
      return `<div class="attach attach-wide"><iframe class="attach-embed" src="${esc(embed)}" title="${esc(a.name)}" allowfullscreen></iframe><div class="attach-row"><span>🔗 ${esc(a.name)}</span><span><a href="${esc(a.url)}" target="_blank" rel="noopener">Open link</a> ${del}</span></div></div>`;
    }
    return `<div class="attach attach-file-row"><span>🔗 ${esc(a.name)}</span><span><a href="${esc(a.url)}" target="_blank" rel="noopener">Open link</a> ${del}</span></div>`;
  }
  if (a.mime && a.mime.startsWith("video/")) {
    return `<div class="attach attach-wide"><video controls src="${a.dataUrl}"></video><div class="attach-row"><span>🎬 ${esc(a.name)}</span>${del}</div></div>`;
  }
  if (a.mime && a.mime.startsWith("audio/")) {
    return `<div class="attach attach-wide"><audio controls src="${a.dataUrl}"></audio><div class="attach-row"><span>🎵 ${esc(a.name)}</span>${del}</div></div>`;
  }
  if (a.mime === "application/pdf") {
    return `<div class="attach attach-wide"><div class="attach-file-row"><span>📄 ${esc(a.name)}</span><span><button type="button" data-pdf-toggle="${kind}|${itemId}|${a.id}">View PDF</button> ${del}</span></div><div class="attach-pdf-view hidden" data-pdf-view="${kind}|${itemId}|${a.id}"><iframe src="${a.dataUrl}" width="100%" height="400" title="${esc(a.name)}"></iframe></div></div>`;
  }
  const size = a.size ? ` <small>(${(a.size / 1024).toFixed(0)} KB)</small>` : "";
  return `<div class="attach attach-file-row"><span>${attachIcon(a)} ${esc(a.name)} <small>· ${kindLabel(a)}</small></span><span><a href="${a.dataUrl}" download="${esc(a.name)}">Download</a>${size} ${del}</span></div>`;
}
function attachListHTML(atts, kind, itemId) {
  if (!atts || !atts.length) return "";
  return `<div class="attach-list">${atts.map((a) => attachItemHTML(a, kind, itemId)).join("")}</div>`;
}
// Attachments chosen in a form but not saved yet (cleared when the form is submitted).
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
      if (res.error) { alert(res.error); continue; }
      pendingAttach[key].push(res);
    }
    e.target.value = "";
    renderAttachPreview(key);
  });
  const addBtn = $(key + "AttachAddLink");
  if (addBtn) addBtn.addEventListener("click", () => {
    const url = normaliseLink($(key + "AttachUrl").value);
    if (!url) { alert("Please paste a valid link, starting with http:// or https://"); return; }
    const title = $(key + "AttachTitle").value.trim();
    pendingAttach[key].push({ id: uid(), kind: "link", name: title || url, url });
    $(key + "AttachUrl").value = "";
    $(key + "AttachTitle").value = "";
    renderAttachPreview(key);
  });
}
["note", "hw", "date", "goal", "res", "prog"].forEach(setupAttachPicker);
// Save an item that may carry attachments. If the browser storage is full,
// save the item again without its attachments and tell the learner why.
function saveItemWithAttachments(kind, items, item) {
  try { saveAll(kind, items); return true; }
  catch (e) {
    if (item.attachments) item.attachments = [];
    if (item.cover) delete item.cover;
    try { saveAll(kind, items); }
    catch (e2) { alert("Your device storage is full, so this could not be saved. Try deleting something old first."); return false; }
    alert("Your device storage is full, so this was saved without its attachment(s). Try a smaller picture.");
    return true;
  }
}

// ---- Page attachments: one "… attachments" area at the bottom of Home,
// Calendar, Timer, Report, Account and Owner. Saved per account under
// kind "pageattachments" as items { id: page, attachments: [...] }.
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
    alert("Your device storage is full, so this attachment was not saved. Try a smaller picture.");
    return false;
  }
}
function renderPageAttachments(page) {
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
      if (res.error) { alert(res.error); continue; }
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
    if (!url) { alert("Please paste a valid link, starting with http:// or https://"); return; }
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
PAGE_ATTACH_PAGES.forEach(setupPageAttachments);

// ---- Per-item colour (optional): the learner picks a colour when saving
// an item, so it is easy to find again among lots of items. Stored on the
// item as a hex string ("" = no colour). Shown as a 4px stripe on the left
// edge of the item card, a soft row tint, a small dot next to the
// programme/subject badge, a named chip, and — for programmes — on the
// card's top bar.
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
// Left-edge stripe for an item card (empty when the item has no colour).
function colourStyle(c) { return c ? `border-left:4px solid ${esc(c)}` : ""; }
// Soft tint of the item's own colour behind the row.
function colourTint(c) { return c ? `background:${esc(c)}14` : ""; }
// Small dot shown next to the programme/subject badge.
function colourDot(c) { return c ? `<span class="colour-dot" style="background:${esc(c)}"></span>` : ""; }
// Named colour chip ("Blue", "Rust", …).
function colourChip(c) {
  if (!c) return "";
  return `<span class="chip colour-chip">${colourDot(c)}${esc(colourName(c))}</span>`;
}
renderColourPickers();

// ---- Edit an item: load it into its sheet form, so the learner can change
// it (including its colour) and save it again. Only one item is edited at
// a time; the form's button reads "Save changes" and a Cancel button
// appears while editing. Cancelling resets every form.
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

// ---- Sheet modal: forms open as a bottom sheet on phones, a centred
// max-w-lg card on desktop. The sheet title is the form's heading.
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
// "+ Programme" / "+ Note" / "+ Homework" buttons open a fresh sheet form.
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
    // QuickAdd from a programme's detail page: preselect that programme.
    if (s.dataset.prog) {
      const selId = { homework: "hwProg", notes: "noteProg", goals: "goalProg", resources: "resProg" }[s.dataset.sheet];
      if (selId && $(selId)) $(selId).value = s.dataset.prog;
    }
    return;
  }
});

// ---- Hamburger menu (slide-in drawer) + hub tabs ----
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

// ---- Banner: the ONLY banner in the app is on Home (bg-wide.jpg). ----
function setBanner(name) {
  const banner = $("heroBanner");
  if (!banner) return;
  banner.classList.toggle("hidden", name !== "home");
}

function showTab(name) {
  if (name === "owner" && !isOwner()) name = "account"; // non-owners fall through to the Account tab
  if (name === "progdetail") {
    // Programme detail replaces the Programmes tab; the menu still highlights Programmes.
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

// ---- Delete confirmation (notes + programmes): trash opens an inline
// "Delete / Keep" box instead of deleting straight away. ----
let pendingDelete = null; // { kind: "notes"|"programmes", id } or null

function refreshAll() {
  const progs = getAll("programmes");
  $("statProgrammes").textContent = progs.length;
  $("statNotes").textContent = getAll("notes").length;
  $("emptyHome").classList.toggle("hidden", progs.length > 0);
  $("homeContent").classList.toggle("hidden", progs.length === 0);
  refreshHome();
  refreshProgrammes();
  refreshNotes();
  refreshHomework();
  refreshCalendar();
  refreshGoals();
  refreshResources();
  refreshReport();
  refreshTimerPanel();
  refreshMotivation();
  refreshOwnerPanel();
  refreshProfile();
  refreshTopAccount();
  refreshAllPageAttachments();
  refreshSubjectSuggestions();
  // Keep the programme detail page fresh when it is the active tab.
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
  // Due next (up to 6, soonest first)
  const due = [...open].sort((a, b) => (a.due || "9999").localeCompare(b.due || "9999")).slice(0, 6);
  const progs = progMap();
  $("dueList").innerHTML = due.length
    ? due.map((h) => hwItem(h, progs)).join("")
    : `<p><span class="pill green">Nothing open. All homework is done — well done.</span></p>`;
  // Your programmes (up to 6 cards)
  const progs6 = getAll("programmes").slice(0, 6);
  $("homeProgGrid").innerHTML = progs6.length ? progs6.map(progCard).join("") : "";
  // Recent notes (up to 4)
  const recent = [...getAll("notes")].sort((a, b) => (b.updatedAt || b.created || "").localeCompare(a.updatedAt || a.created || "")).slice(0, 4);
  $("recentNotes").innerHTML = recent.length ? recent.map((n) => noteCard(n, true)).join("") : "<p class='muted'>No notes yet.</p>";
}

// ---- Motivation sentence (owner writes, everyone votes) ----
function getMotivation() { return store.read("studynest:motivation", { text: "", likes: [], dislikes: [] }); }
function saveMotivation(m) { store.write("studynest:motivation", m); }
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
    $("likeBtn").classList.toggle("voted", m.likes.includes(currentUser.email));
    $("dislikeBtn").classList.toggle("voted", m.dislikes.includes(currentUser.email));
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
  const i = m[kind].indexOf(currentUser.email);
  if (i >= 0) m[kind].splice(i, 1); // tap again to remove your vote
  else {
    m[kind].push(currentUser.email);
    const j = m[other].indexOf(currentUser.email);
    if (j >= 0) m[other].splice(j, 1); // switch to the other vote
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
  if (m.text !== text) saveMotivation({ text, likes: [], dislikes: [] }); // counts reset when the sentence changes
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
      <div class="prog-foot"><span>${s.notes} notes · ${s.hw} homework · ${s.atts} attachments</span><span>${s.pct}% done</span></div>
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

// Programme detail (replaces the Programmes tab when a card is opened).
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
        <div class="prog-foot"><span>${s.notes} notes · ${s.hw} homework · ${s.atts} attachments</span><span>${s.pct}% done</span></div>
        <div class="progress"><i style="width:${s.pct}%"></i></div>
        <p style="margin-top:16px"><button class="btn primary" data-edit-prog="${p.id}" type="button">Edit</button> <button class="btn ghost" data-del-prog="${p.id}" type="button">Delete programme</button></p>
        ${pendingDeleteProg ? `<div class="remove-confirm delete-confirm"><p><strong>Delete this programme?</strong> Its subjects will be deleted, but its notes and homework will be kept as general items.</p><p><button class="btn primary" data-confirm-del-prog="${p.id}" type="button">Yes, delete programme</button> <button class="btn ghost" data-cancel-del type="button">Keep it</button></p></div>` : ""}
      </div>
    </div>
    <div class="card attach-card">
      <h2>Programme attachments</h2>
      <div id="progDetailAttachList">${attachListHTML(p.attachments, "programmes", p.id) || "<p class='muted'>Nothing attached yet.</p>"}</div>
      <div class="attach-actions">
        <label class="btn outline-pill attach-file-btn">📎 Attach picture, PDF, video or file<input type="file" id="progDetailAttachFile" multiple hidden></label>
        <button class="btn attach-link-btn" id="progDetailAttachAddLinkBtn" type="button">🔗 Add a link</button>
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
  // Detail-page attachment pickers (saved straight onto the programme).
  const fileEl = $("progDetailAttachFile");
  if (fileEl) fileEl.onchange = async (e) => {
    const progs2 = getAll("programmes");
    const pp = progs2.find((x) => x.id === currentDetailProgId);
    if (!pp) return;
    for (const f of [...e.target.files]) {
      const res = await fileToAttachment(f);
      if (res.error) { alert(res.error); continue; }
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
    if (!url) { alert("Please paste a valid link, starting with http:// or https://"); return; }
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
    <span><button type="button" class="pin-btn${n.pinned ? " pinned" : ""}" data-pin-note="${n.id}" aria-label="Pin note">${n.pinned ? "📌" : "📍"}</button> <button type="button" data-edit-note="${n.id}">Edit</button> <button type="button" data-del-note="${n.id}" aria-label="Delete note">🗑️</button></span></div>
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
  // Programme filter options (only programmes that have notes, plus All).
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
  if (h.due === tomorrow.toISOString().slice(0, 10)) return `<span class="pill amber">Due tomorrow</span>`;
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
    ${h.file ? `<p>📎 <a href="${h.file.dataUrl}" download="${esc(h.file.name)}">${esc(h.file.name)}</a> <small>(${(h.file.size / 1024).toFixed(0)} KB)</small></p>` : ""}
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
let selectedCalDate = todayStr(); // date clicked on the grid (YYYY-MM-DD)

// Special dates that fall on a given day in the displayed month.
// Yearly dates (e.g. birthdays) match every year on the same month and day.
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
  // 42 cells: out-of-month days from the previous/next month, faded.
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
    specials.slice(0, Math.max(0, 2 - chips.length)).forEach((s) => chips.push(`<span class="cal-chip special">${s.type === "Birthday" ? "🎂" : "📌"} ${esc(s.title)}</span>`));
    const extra = (items.length + specials.length) - chips.length;
    cells += `<div class="cal-day ${date === today ? "today" : ""} ${date === selectedCalDate ? "selected" : ""} ${outMonth ? "out-month" : ""}" data-cal-date="${date}"><span class="cal-num">${num}</span>${chips.join("")}${extra > 0 ? `<span class="cal-more">+${extra} more</span>` : ""}</div>`;
  }
  $("calGrid").innerHTML = cells;
  refreshDateList();
  // "Due today" / "Due {date}" — the selected day's rows.
  const progs = progMap();
  const sel = selectedCalDate || today;
  $("calDueTitle").textContent = sel === today ? "Due today" : "Due " + fmtDateLong(sel);
  const dueSel = [...getAll("homework")].filter((h) => h.due === sel).sort((a, b) => (a.status === "done" ? 1 : 0) - (b.status === "done" ? 1 : 0));
  $("calDueList").innerHTML = dueSel.length ? dueSel.map((h) => hwItem(h, progs)).join("") : "<p class='muted'>Nothing due on this day.</p>";
  // Due this week (today + next 6 days)
  const weekEnd = new Date(); weekEnd.setDate(weekEnd.getDate() + 6);
  const weekEndStr = weekEnd.toISOString().slice(0, 10);
  const dueWeek = [...getAll("homework")]
    .filter((h) => h.status !== "done" && h.due && h.due >= today && h.due <= weekEndStr)
    .sort((a, b) => a.due.localeCompare(b.due));
  $("dueWeekList").innerHTML = dueWeek.length ? dueWeek.map((h) => hwItem(h, progs)).join("") : "<p class='muted'>Nothing due this week.</p>";
}
$("calPrev").onclick = () => { calMonth--; if (calMonth < 0) { calMonth = 11; calYear--; } refreshCalendar(); };
$("calNext").onclick = () => { calMonth++; if (calMonth > 11) { calMonth = 0; calYear++; } refreshCalendar(); };
$("calToday").onclick = () => { const n = new Date(); calYear = n.getFullYear(); calMonth = n.getMonth(); selectedCalDate = todayStr(); refreshCalendar(); };

// Click a day to select it — fills the date in the "Add a special date" form.
$("calGrid").onclick = (e) => {
  const cell = e.target.closest(".cal-day[data-cal-date]");
  if (!cell) return;
  selectedCalDate = cell.dataset.calDate;
  $("dateDate").value = selectedCalDate;
  refreshCalendar();
};

// "Your special dates" list, sorted by month and day.
function refreshDateList() {
  const dates = [...getAll("dates")].sort((a, b) => (a.date.slice(5) + a.date.slice(0, 4)).localeCompare(b.date.slice(5) + b.date.slice(0, 4)));
  $("dateList").innerHTML = dates.length ? dates.map((s) => {
    const [, m, d] = s.date.split("-");
    const shown = s.yearly
      ? `${parseInt(d, 10)} ${new Date(2000, parseInt(m, 10) - 1, 1).toLocaleDateString("en-GB", { month: "long" })} · every year`
      : fmtDateLong(s.date);
    return `<div class="item" style="${colourStyle(s.colour)}; ${colourTint(s.colour)}"><div class="row"><strong>${s.type === "Birthday" ? "🎂" : "📌"} ${esc(s.title)}</strong>
    <span><button type="button" data-edit-date="${s.id}">Edit</button> <button type="button" data-del-date="${s.id}">Delete</button></span></div>
    <small>${colourDot(s.colour)}${shown} · ${esc(s.type)}${s.note ? ` · ${esc(s.note)}` : ""}</small>${colourChip(s.colour)}${attachListHTML(s.attachments, "dates", s.id)}</div>`;
  }).join("") : "<p class='muted'>No special dates yet — click a day on the calendar and save your first one.</p>";
}

// "Repeat every year" is ON by default for birthdays, OFF otherwise.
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
    const icon = r.link ? "🔗" : "📁";
    return `<div class="item" style="${colourStyle(r.colour)}; ${colourTint(r.colour)}"><div class="hw-main">
      <span class="feature-icon" style="flex:0 0 36px">${icon}</span>
      <div style="flex:1"><div class="row"><strong>${esc(r.title)}</strong>
      <span><button type="button" data-edit-res="${r.id}">Edit</button> <button type="button" data-del-res="${r.id}">Delete</button></span></div>
      <small>${colourDot(r.colour)}${esc(progNameOf(r.progId))}${r.subject ? " · " + esc(r.subject) : ""}</small>
      ${r.note ? `<p>${esc(r.note)}</p>` : ""}
      ${r.link ? `<p>🔗 <a href="${esc(r.link)}" target="_blank" rel="noopener">${esc(r.link)}</a></p>` : ""}
      ${r.file ? `<p>📎 <a href="${r.file.dataUrl}" download="${esc(r.file.name)}">${esc(r.file.name)}</a> <small>(${(r.file.size / 1024).toFixed(0)} KB)</small></p>` : ""}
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
  const saved = currentUser ? store.read(key("timersettings"), null) : null;
  return {
    study: clampStudyMin(saved?.study, TIMER_DEFAULTS.study),
    break: clampBreakMin(saved?.break, TIMER_DEFAULTS.break),
  };
}
function saveTimerMinutes(study, brk) {
  if (!currentUser) return;
  store.write(key("timersettings"), { study: clampStudyMin(study, TIMER_DEFAULTS.study), break: clampBreakMin(brk, TIMER_DEFAULTS.break) });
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
function studyLog() { return store.read(key("studylog"), {}); }
function saveStudyLog(log) { store.write(key("studylog"), log); }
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
    total += log[d.toISOString().slice(0, 10)] || 0;
  }
  return total;
}
// Finished study sessions, saved per account (newest first, latest 30 kept).
function timerSessions() { return store.read(key("timersessions"), []); }
function saveTimerSessions(list) { store.write(key("timersessions"), list); }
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
    ? list.map((s) => `<div class="item"><div class="row"><strong>${s.minutes} min · ${(s.mode || s.kind) === "study" ? "Study" : "Break"}</strong><span>${esc(s.date)} <button type="button" data-del-session="${s.id}" aria-label="Delete session">🗑️</button></span></div></div>`).join("")
    : "<p class='muted'>No finished sessions yet — finish a study round or add minutes by hand.</p>";
}
function refreshTimerWeekChart() {
  const el = $("timerWeekChart");
  if (!el) return;
  const log = studyLog();
  const days = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(); d.setDate(d.getDate() - i);
    const ds = d.toISOString().slice(0, 10);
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
  // "Finish & save" shows in study mode only, once something has elapsed.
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
    beep(); // short beep when the timer finishes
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
  // Light refresh while typing: presets, switch labels, intro and the
  // display — but not the inputs themselves, so typing is never disturbed.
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

// Studied without the timer? Add the minutes by hand (1–720).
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
  const day = (x.getDay() + 6) % 7; // Monday = 0
  x.setDate(x.getDate() - day);
  return x;
}
function refreshReport() {
  const today = new Date();
  const mon = mondayOfWeek(today);
  const sun = new Date(mon); sun.setDate(sun.getDate() + 6);
  const monStr = mon.toISOString().slice(0, 10);
  const sunStr = sun.toISOString().slice(0, 10);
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
    const ds = d.toISOString().slice(0, 10);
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
  refreshOwnerList();
}
$("editProfileBtn").onclick = () => {
  profileEditing = true;
  refreshProfile();
  $("profName").focus();
};
$("profileCancelBtn").onclick = () => { profileEditing = false; refreshProfile(); };
$("profileForm").onsubmit = (e) => {
  e.preventDefault();
  const users = getUsers();
  const user = users[currentUser.email];
  if (!user) return;
  user.name = $("profName").value.trim() || user.name;
  user.profile = {
    ...(user.profile || {}),
    country: $("profCountry").value.trim(),
    city: $("profCity").value.trim(),
    level: $("profLevel").value,
    school: $("profSchool").value.trim(),
    subjects: $("profSubjects").value.trim(),
    bio: $("profBio").value.trim(),
  };
  saveUsers(users);
  currentUser = user;
  store.write("studynest:session", user);
  profileEditing = false;
  $("greeting").textContent = "Hello, " + firstName();
  refreshProfile();
  refreshSubjectSuggestions();
};

// Profile picture: shrink big pictures automatically (max 512 px), save with the account.
$("photoInput").onchange = (e) => {
  const file = e.target.files[0];
  if (!file) return;
  if (!file.type.startsWith("image/")) { alert("Please choose a picture file."); return; }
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
      const users = getUsers();
      const user = users[currentUser.email];
      if (!user) return;
      user.profile = { ...(user.profile || {}), photo: dataUrl };
      saveUsers(users);
      currentUser = user;
      store.write("studynest:session", user);
      refreshProfile();
    };
    img.src = reader.result;
  };
  reader.readAsDataURL(file);
  e.target.value = "";
};
$("removePhotoBtn").onclick = () => {
  const users = getUsers();
  const user = users[currentUser.email];
  if (!user || !user.profile?.photo) return;
  delete user.profile.photo;
  saveUsers(users);
  currentUser = user;
  store.write("studynest:session", user);
  refreshProfile();
};

// CV summary: copy it for the CV.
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

// Owner view: every registered learner's saved profile.
function refreshOwnerList() {
  $("ownerSection").classList.toggle("hidden", !isOwner());
  if (!isOwner()) return;
  const users = Object.values(getUsers());
  $("ownerList").innerHTML = users.length ? users.map((u) => {
    const p = u.profile || {};
    const from = [p.city, p.country].filter(Boolean).join(", ");
    return `<div class="item"><div class="profile-head">
      <div class="avatar">${avatarHTML(u)}</div>
      <div><strong>${esc(u.name)}</strong>${isOwnerUser(u.email) ? ` <span class="pill green">Owner</span>` : ""}<br><small>${esc(u.email)}</small></div>
    </div>
    ${from ? `<p>From ${esc(from)}</p>` : ""}
    ${[p.level, p.school].filter(Boolean).join(" — ") ? `<p>${esc([p.level, p.school].filter(Boolean).join(" — "))}</p>` : ""}
    ${p.subjects ? `<p>Studying ${esc(p.subjects)}</p>` : ""}
    ${p.bio ? `<p>${esc(p.bio)}</p>` : ""}
    ${!u.profile ? `<p class="muted">No profile details saved yet.</p>` : ""}</div>`;
  }).join("") : "<p class='muted'>No learners registered yet.</p>";
}

// ---- Owner panel (menu item + tab, owner only) ----
let pendingRemoveEmail = null; // learner whose inline removal confirmation is open
function refreshOwnerPanel() {
  $("ownerMenuItem").classList.toggle("hidden", !isOwner());
  if (!isOwner()) return;
  const users = Object.values(getUsers());
  let totalProgs = 0, totalNotes = 0, totalHw = 0;
  users.forEach((u) => {
    const c = userDataCounts(u.email);
    totalProgs += c.programmes; totalNotes += c.notes; totalHw += c.homework;
  });
  $("ownTotalLearners").textContent = users.length;
  $("ownTotalProgrammes").textContent = totalProgs;
  $("ownTotalNotes").textContent = totalNotes;
  $("ownTotalHomework").textContent = totalHw;
  // Motivational sentence (same shared sentence as the Home page).
  const m = getMotivation();
  $("ownerMotivationInput").value = m.text || "";
  $("ownerMotivationRemove").classList.toggle("hidden", !m.text);
  $("ownerMotivationNow").textContent = m.text
    ? `Showing now: "${m.text}" — ${m.likes.length} likes, ${m.dislikes.length} dislikes.`
    : "No motivational sentence yet.";
  $("ownerLearnerCount").textContent = users.length + (users.length === 1 ? " learner" : " learners");
  // Every learner, in registration order.
  $("ownerPanelList").innerHTML = users.length ? users.map((u) => {
    const p = u.profile || {};
    const c = userDataCounts(u.email);
    const from = [p.city, p.country].filter(Boolean).join(", ");
    const joined = u.created ? fmtDateLong(u.created.slice(0, 10)) : "—";
    const isSelf = u.email === currentUser.email;
    const hasProfileDetails = from || p.level || p.school || p.subjects || p.bio;
    const removeBox = pendingRemoveEmail === u.email
      ? `<div class="remove-confirm"><p><strong>Remove ${esc(u.name)}'s account?</strong> Their programmes, notes and homework will be deleted too. This cannot be undone.</p><p><button class="btn primary" data-confirm-remove="${esc(u.email)}" type="button">Yes, remove ${esc(u.name)}</button> <button class="btn ghost" data-cancel-remove type="button">Keep account</button></p></div>`
      : `<p><button class="btn ghost" data-remove-learner="${esc(u.email)}" type="button">Remove learner</button></p>`;
    return `<div class="item"><div class="profile-head">
      <div class="avatar">${avatarHTML(u)}</div>
      <div><strong>${esc(u.name)}</strong>${isSelf ? ` <span class="pill green">Owner</span>` : ""}<br><small>${esc(u.email)}</small></div>
    </div>
    ${from ? `<p>From ${esc(from)}</p>` : ""}
    ${p.level ? `<p>${esc(p.level)}</p>` : ""}
    ${p.school ? `<p>${esc(p.school)}</p>` : ""}
    ${p.subjects ? `<p>Studying ${esc(p.subjects)}</p>` : ""}
    ${p.bio ? `<p>${esc(p.bio)}</p>` : ""}
    ${!hasProfileDetails ? `<p class="muted">No profile details saved yet.</p>` : ""}
    <p class="muted">Joined ${esc(joined)} · ${c.programmes} programme(s) · ${c.notes} note(s) · ${c.homework} homework · ${c.homeworkDone} done</p>
    ${isSelf ? "" : removeBox}</div>`;
  }).join("") : "<p class='muted'>No learners registered yet.</p>";
}

// Motivational sentence controls inside the Owner panel (same sentence as Home).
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
    ? `<p>📎 <a href="${h.file.dataUrl}" download="${esc(h.file.name)}">${esc(h.file.name)}</a> <small>(${(h.file.size / 1024).toFixed(0)} KB)</small> <button type="button" class="btn ghost" data-remove-hwfile="${h.id}">Remove</button></p>` : "";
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
    ? `<p>📎 <a href="${r.file.dataUrl}" download="${esc(r.file.name)}">${esc(r.file.name)}</a> <small>(${(r.file.size / 1024).toFixed(0)} KB)</small> <button type="button" class="btn ghost" data-remove-resfile="${r.id}">Remove</button></p>` : "";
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
    if (!task && fileData) task = fileData.name; // blank name uses the file name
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
        if (fileData) h.file = fileData; // no new file chosen = keep the old one
        h.attachments = [...(h.attachments || []), ...pendingAttach.hw];
        saveItemWithAttachments("homework", hw, h);
      }
      setEditing(null);
    } else {
      if (!task) { alert("Please write the task, or attach a file."); return; }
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
    if (file.size > ATTACH_MAX) { alert("That file is too big to save in the browser (over 10 MB). Please use a smaller file, or add its link instead."); return; }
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
        if (fileData) r.file = fileData; // no new file chosen = keep the old one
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
    if (file.size > ATTACH_MAX) { alert("That file is too big to save in the browser (over 10 MB). Please use a smaller file, or add its link instead."); return; }
    const reader = new FileReader();
    reader.onload = () => addRes({ name: file.name, size: file.size, dataUrl: reader.result });
    reader.readAsDataURL(file);
  } else addRes(null);
};

// ---- Global action buttons (one delegation for every data-* button) ----
document.addEventListener("click", (e) => {
  const t = e.target.closest("button"); if (!t) return;
  // Pick a colour in a form (a swatch tap). The ring moves to the chosen swatch.
  if (t.dataset.colourPick !== undefined) {
    const [key, hex] = t.dataset.colourPick.split("|");
    pendingColour[key] = hex || "";
    renderColourPickers();
    return;
  }
  // Open a programme's detail page.
  if (t.dataset.openProg) return renderProgDetail(t.dataset.openProg);
  // Open an item in its sheet form for editing.
  if (t.dataset.editProg) return editProg(t.dataset.editProg);
  if (t.dataset.editNote) return editNote(t.dataset.editNote);
  if (t.dataset.editHw) return editHw(t.dataset.editHw);
  if (t.dataset.editGoal) return editGoal(t.dataset.editGoal);
  if (t.dataset.editRes) return editRes(t.dataset.editRes);
  if (t.dataset.editDate) return editDate(t.dataset.editDate);
  // Delete with confirmation (notes + programmes).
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
    // Notes and homework stay, as general items; subjects go with the programme.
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
  // Delete one attachment only — the item itself stays.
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
  // Remove an attachment chosen in a form but not saved yet.
  if (t.dataset.delPending) {
    const [key, attId] = t.dataset.delPending.split("|");
    pendingAttach[key] = (pendingAttach[key] || []).filter((a) => a.id !== attId);
    renderAttachPreview(key);
    return;
  }
  // View / hide a PDF inside the page.
  if (t.dataset.pdfToggle) {
    const view = document.querySelector(`[data-pdf-view="${t.dataset.pdfToggle}"]`);
    if (view) {
      const hidden = view.classList.toggle("hidden");
      t.textContent = hidden ? "View PDF" : "Hide PDF";
    }
    return;
  }
  // Remove a subject chip on the programme detail page.
  if (t.dataset.delSubject) {
    const progs = getAll("programmes");
    const p = progs.find((x) => x.id === currentDetailProgId);
    if (p) { p.subjects = (p.subjects || []).filter((s2) => s2 !== t.dataset.delSubject); saveAll("programmes", progs); renderProgDetail(currentDetailProgId); refreshAll(); }
    return;
  }
  // Remove the saved homework/resource file while editing (the item stays).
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
  // Delete one finished timer session.
  if (t.dataset.delSession) {
    saveTimerSessions(timerSessions().filter((s) => s.id !== t.dataset.delSession));
    refreshTimerPanel();
    return;
  }
  if (t.dataset.removeLearner) {
    // Owner panel only: open the inline removal confirmation for this learner (never the owner themself).
    const email = t.dataset.removeLearner;
    if (email === currentUser.email) return;
    pendingRemoveEmail = email;
    refreshOwnerPanel();
    return;
  }
  if (t.dataset.confirmRemove) {
    // Owner panel only: delete the learner and all of their data.
    const email = t.dataset.confirmRemove;
    const users = getUsers();
    const target = users[email];
    if (!target || email === currentUser.email) return;
    delete users[email];
    saveUsers(users);
    ["programmes", "notes", "homework", "goals", "resources", "dates", "studylog", "timersessions", "timersettings", "pageattachments", "theme", "learner-hub-theme-mode"].forEach((kind) =>
      localStorage.removeItem(`studynest:${email}:${kind}`));
    const m = getMotivation(); // also remove their motivation votes
    m.likes = m.likes.filter((e2) => e2 !== email);
    m.dislikes = m.dislikes.filter((e2) => e2 !== email);
    saveMotivation(m);
    pendingRemoveEmail = null;
    refreshMotivation();
    refreshOwnerPanel();
    refreshOwnerList();
    return;
  }
  if (t.dataset.cancelRemove !== undefined) {
    pendingRemoveEmail = null;
    refreshOwnerPanel();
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

function showApp() {
  $("authScreen").classList.add("hidden");
  $("appScreen").classList.remove("hidden");
  $("menuBtn").classList.remove("hidden");
  $("accountBtn").classList.remove("hidden");
  $("greeting").textContent = "Hello, " + firstName();
  migrateUserData();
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
}
if (currentUser) showApp(); else showAuth();
