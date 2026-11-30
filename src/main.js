import { createClient } from "@supabase/supabase-js";
import { norm, CITIES, COUNTRY_ES } from "./geo.js";

const STATUSES = [
  { id: "idea", label: "Idea", c: "--s-idea" },
  { id: "contactar", label: "Mandar mensaje", c: "--s-contact" },
  { id: "cotizado", label: "Cotizado", c: "--s-quote" },
  { id: "agendado", label: "Agendado", c: "--s-booked" },
  { id: "espera", label: "En espera", c: "--s-wait" },
  { id: "hecho", label: "Hecho", c: "--s-done" },
];
const S = Object.fromEntries(STATUSES.map((s) => [s.id, s]));
const BUCKET = "tattoo-photos";
const $ = (id) => document.getElementById(id);

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY || import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const sb = url && key ? createClient(url, key) : null;

let user = null, tattoos = [], goals = [], filter = "todos", q = "", editing = null, confirmDel = false;
let detailId = null, armedPhoto = null, uploading = 0, world = null, showPlan = false;

// ---------- helpers ----------
function el(tag, attrs = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") n.className = v;
    else if (k === "text") n.textContent = v;
    else if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
    else n.setAttribute(k, v);
  }
  kids.forEach((k) => k && n.append(k));
  return n;
}
function igLink(v) {
  if (!v) return null;
  v = v.trim();
  let handle = v.replace(/^@/, "");
  const m = v.match(/instagram\.com\/([A-Za-z0-9._]+)/i);
  if (m) handle = m[1];
  if (!/^[A-Za-z0-9._]+$/.test(handle)) return null;
  return { href: "https://www.instagram.com/" + handle + "/", text: "@" + handle };
}
const safeUrl = (v) => (v && /^https:\/\//i.test(v.trim()) ? v.trim() : null);
function fmtDate(d) {
  if (!d) return "";
  const t = new Date(d + "T12:00:00");
  return isNaN(t) ? d : t.toLocaleDateString("es-MX", { day: "numeric", month: "short", year: "numeric" });
}
function fmtBudget(t) {
  if (t.budget == null || t.budget === "") return "";
  const n = Number(t.budget);
  if (!isFinite(n)) return "";
  const cur = t.currency || "MXN";
  try {
    const s = new Intl.NumberFormat("es-MX", { style: "currency", currency: cur, maximumFractionDigits: 0 }).format(n);
    return s.includes(cur) ? s : s + " " + cur;
  }
  catch { return n + " " + cur; }
}
const whenText = (t) => (t.date ? fmtDate(t.date) : t.when_text || "");
const photoSrc = (p) => (p && p.url && /^https:\/\//.test(p.url) ? p.url : "");
const fact = (label, value) => el("div", { class: "fact" }, el("small", { text: label }), el("span", { class: value ? "" : "tbd", text: value || "Por definir" }));
function pillFor(t) {
  const s = S[t.status] || S.idea;
  const p = el("span", { class: "pill", text: s.label });
  p.style.setProperty("--c", `var(${s.c})`);
  return p;
}
function showErr(id, msg) { const e = $(id); if (e) { e.hidden = false; e.textContent = msg; } }

// ---------- data ----------
async function loadAll() {
  const [t, g] = await Promise.all([
    sb.from("tattoos").select("*").order("created_at"),
    sb.from("goals").select("*").order("created_at"),
  ]);
  if (t.error) { $("empty").hidden = false; $("empty").textContent = "No se pudieron cargar los tatuajes."; return; }
  tattoos = t.data || [];
  goals = g.data || [];
  render();
}
async function updateTattoo(id, patch) {
  const { error } = await sb.from("tattoos").update({ ...patch, updated_at: new Date().toISOString() }).eq("id", id);
  if (error) throw error;
  await loadAll();
}

// ---------- render ----------
function renderStats() {
  const done = tattoos.filter((t) => t.status === "hecho").length;
  const countries = new Set(tattoos.map((t) => (t.country || "").trim().toLowerCase()).filter(Boolean));
  $("stTotal").textContent = tattoos.length;
  $("stDone").textContent = done;
  $("stPending").textContent = tattoos.length - done;
  $("stPlaces").textContent = countries.size;
}
function renderFilters() {
  const f = $("filters");
  const keepFocus = document.activeElement && document.activeElement.id === "search";
  f.replaceChildren();
  const mk = (id, label, count, c) => {
    const b = el("button", { class: "chip", type: "button", "aria-pressed": String(filter === id), onclick: () => { filter = id; render(); } });
    if (c) { const d = el("span", { class: "dot" }); d.style.setProperty("--c", `var(${c})`); b.append(d); }
    b.append(label, el("i", { text: String(count) }));
    return b;
  };
  f.append(mk("todos", "Todos", tattoos.length));
  STATUSES.forEach((s) => {
    const n = tattoos.filter((t) => t.status === s.id).length;
    if (n || filter === s.id) f.append(mk(s.id, s.label, n, s.c));
  });
  const search = el("input", { class: "search", id: "search", type: "search", placeholder: "Buscar tatuador, país, idea…", "aria-label": "Buscar" });
  search.value = q;
  search.addEventListener("input", (e) => { q = e.target.value; renderGrid(); });
  f.append(search);
  if (keepFocus) search.focus();
}
function card(t) {
  const photos = t.photos || [];
  const hit = el("button", { class: "card-hit", type: "button", "aria-label": "Ver detalle de " + (t.artist || "tatuaje"), onclick: () => openDetail(t.id) });
  if (photos.length) {
    const cv = el("div", { class: "cover" }, el("img", { src: photoSrc(photos[0]), alt: "", loading: "lazy" }));
    if (photos.length > 1) cv.append(el("span", { class: "count", text: photos.length + " fotos" }));
    hit.append(cv);
  }
  const title = el("div", {}, el("h3", { text: t.artist || "Sin nombre" }));
  const ig = igLink(t.instagram);
  if (ig) title.append(el("span", { class: "ig", text: ig.text }));
  const body = el("div", { class: "card-body" }, el("div", { class: "card-top" }, title, pillFor(t)));
  if (t.idea) body.append(el("div", { class: "idea", text: t.idea }));
  body.append(el("div", { class: "facts" }, fact("País", t.country), fact("Presupuesto", fmtBudget(t)), fact("Cuándo", whenText(t))));
  hit.append(body);
  const sel = el("select", { "aria-label": "Cambiar estado de " + (t.artist || "tatuaje") });
  STATUSES.forEach((x) => { const o = el("option", { value: x.id, text: x.label }); if (x.id === t.status) o.selected = true; sel.append(o); });
  sel.addEventListener("change", () => updateTattoo(t.id, { status: sel.value }).catch(() => { sel.value = t.status; }));
  const foot = el("div", { class: "card-foot" }, sel, el("button", { class: "btn ghost sm", type: "button", text: "Ver detalle", onclick: () => openDetail(t.id) }));
  return el("article", { class: "card" }, hit, foot);
}
function renderGrid() {
  const needle = q.trim().toLowerCase();
  const order = Object.fromEntries(STATUSES.map((s, i) => [s.id, i]));
  const list = tattoos
    .filter((t) => (filter === "todos" || t.status === filter) &&
      (!needle || [t.artist, t.country, t.city, t.part, t.idea, t.instagram, t.notes, t.when_text].join(" ").toLowerCase().includes(needle)))
    .sort((a, b) => (a.status === "hecho") - (b.status === "hecho") || (order[a.status] ?? 0) - (order[b.status] ?? 0) || (a.artist || "").localeCompare(b.artist || ""));
  $("grid").replaceChildren(...list.map(card));
  const e = $("empty");
  if (!tattoos.length) { e.hidden = false; e.textContent = "Aún no hay tatuajes. Usa “+ Agregar tatuaje” para el primero."; }
  else if (!list.length) { e.hidden = false; e.textContent = "Nada coincide con ese filtro."; }
  else e.hidden = true;
}
function renderGoals() {
  const ul = $("goals");
  ul.replaceChildren();
  [...goals].sort((a, b) => a.done - b.done || (a.created_at || "").localeCompare(b.created_at || "")).forEach((g) => {
    const id = "g-" + g.id;
    const cb = el("input", { type: "checkbox", id });
    cb.checked = !!g.done;
    cb.addEventListener("change", async () => {
      const { error } = await sb.from("goals").update({ done: cb.checked }).eq("id", g.id);
      if (error) cb.checked = !cb.checked; else loadAll();
    });
    const li = el("li", { class: "goal" + (g.done ? " done" : "") }, cb, el("label", { for: id, text: g.text }));
    li.append(el("button", { class: "icon", type: "button", "aria-label": "Borrar meta: " + g.text, text: "×", onclick: async () => { await sb.from("goals").delete().eq("id", g.id); loadAll(); } }));
    ul.append(li);
  });
  $("goalsEmpty").hidden = goals.length > 0;
}

// ---------- detail ----------
function openDetail(id) { detailId = id; armedPhoto = null; renderDetail(); if (!$("det").open) $("det").showModal(); }
$("det").addEventListener("close", () => { detailId = null; });
function renderDetail() {
  if (!detailId) return;
  const t = tattoos.find((x) => x.id === detailId);
  if (!t) { if ($("det").open) $("det").close(); return; }
  const head = el("div", {}, el("h3", { id: "detTitle", text: t.artist || "Sin nombre" }));
  const ig = igLink(t.instagram);
  if (ig) head.append(el("a", { class: "ig", href: ig.href, target: "_blank", rel: "noopener", text: ig.text + " ↗" }));
  const top = el("div", { class: "det-head" }, head, el("div", { class: "actions" }, pillFor(t), el("button", { class: "icon", type: "button", "aria-label": "Cerrar", text: "✕", onclick: () => $("det").close() })));
  const kids = [top];
  kids.push(t.idea ? el("p", { class: "det-idea", text: t.idea }) : el("p", { class: "note", text: "Sin idea escrita todavía." }));
  kids.push(el("div", { class: "det-facts" }, fact("País", t.country), fact("Ciudad", t.city), fact("Parte", t.part), fact("Presupuesto", fmtBudget(t)), fact("Cuándo", t.when_text), fact("Cita", fmtDate(t.date))));
  if (t.notes) kids.push(el("p", { class: "det-notes", text: t.notes }));
  const ref = safeUrl(t.ref);
  if (ref) kids.push(el("a", { class: "ig", href: ref, target: "_blank", rel: "noopener", text: "Ver referencias ↗" }));
  const grid = el("div", { class: "photos" });
  (t.photos || []).forEach((p) => {
    const src = photoSrc(p);
    const ph = el("div", { class: "ph" }, el("button", { class: "thumb", type: "button", "aria-label": "Ver foto en grande", onclick: () => { $("lbImg").src = src; $("lb").showModal(); } }, el("img", { src, alt: "Foto de referencia", loading: "lazy" })));
    const armed = armedPhoto === p.path;
    ph.append(el("button", { class: "icon" + (armed ? " armed" : ""), type: "button", "aria-label": "Borrar foto", text: armed ? "¿Borrar?" : "✕", onclick: () => removePhoto(t, p) }));
    grid.append(ph);
  });
  const inp = el("input", { type: "file", accept: "image/*", multiple: "", id: "photoInput", "aria-label": "Subir fotos de la idea" });
  inp.addEventListener("change", () => { uploadPhotos(t.id, [...inp.files]); inp.value = ""; });
  grid.append(el("label", { class: "upload" }, inp, el("span", { text: uploading ? "Subiendo " + uploading + "…" : "+ Subir fotos" })));
  kids.push(el("div", { class: "field" }, el("h2", { text: "Fotos de la idea" }), grid));
  kids.push(el("p", { class: "note", id: "detErr", hidden: "" }));
  kids.push(el("div", { class: "actions" }, el("button", { class: "btn", type: "button", text: "Editar", onclick: () => { $("det").close(); openDlg(t); } })));
  $("detBody").replaceChildren(...kids);
}
async function shrink(file) {
  try {
    if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size < 900000) return file;
    const bmp = await createImageBitmap(file);
    const k = Math.min(1, 1800 / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
    const blob = await new Promise((r) => c.toBlob(r, "image/jpeg", 0.85));
    return blob && blob.size < file.size ? blob : file;
  } catch { return file; }
}
async function uploadPhotos(id, files) {
  if (!files.length) return;
  uploading += files.length; renderDetail();
  const added = []; let failed = 0;
  for (const f of files) {
    try {
      const blob = await shrink(f);
      const ext = blob.type === "image/jpeg" ? "jpg" : (f.name.split(".").pop() || "img").toLowerCase().replace(/[^a-z0-9]/g, "");
      const path = `${user.id}/${id}/${crypto.randomUUID()}.${ext}`;
      const { error } = await sb.storage.from(BUCKET).upload(path, blob, { contentType: blob.type || f.type });
      if (error) throw error;
      added.push({ path, url: sb.storage.from(BUCKET).getPublicUrl(path).data.publicUrl });
    } catch { failed++; }
    finally { uploading--; renderDetail(); }
  }
  if (added.length) {
    const t = tattoos.find((x) => x.id === id);
    try { await updateTattoo(id, { photos: [...((t && t.photos) || []), ...added] }); } catch { failed += added.length; }
  }
  if (failed) showErr("detErr", failed + " foto(s) no se pudieron subir. Prueba con una imagen más ligera.");
}
async function removePhoto(t, p) {
  if (armedPhoto !== p.path) { armedPhoto = p.path; renderDetail(); return; }
  armedPhoto = null;
  try {
    await updateTattoo(t.id, { photos: (t.photos || []).filter((x) => x.path !== p.path) });
    sb.storage.from(BUCKET).remove([p.path]);
  } catch { showErr("detErr", "No se pudo borrar la foto."); }
}
$("lb").addEventListener("click", () => $("lb").close());

// ---------- map ----------
const proj = (lat, lng) => [((lng + 180) / 360) * 1000, ((84 - lat) / 360) * 1000];
function countryEn(c) {
  const k = norm(c);
  if (!k) return null;
  if (COUNTRY_ES[k]) return COUNTRY_ES[k];
  if (world) { const hit = Object.keys(world.cent).find((n) => norm(n) === k); if (hit) return hit; }
  return null;
}
function locate(t) {
  const city = CITIES[norm(t.city)];
  const en = countryEn(t.country);
  if (city) return { key: "c:" + city.name, label: city.name, lat: city.lat, lng: city.lng, en };
  if (en && world && world.cent[en]) { const [lng, lat] = world.cent[en]; return { key: "p:" + en, label: t.country.trim(), lat, lng, en }; }
  return null;
}
const SVGNS = "http://www.w3.org/2000/svg";
function sv(tag, attrs = {}, text) {
  const n = document.createElementNS(SVGNS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  if (text != null) n.textContent = text;
  return n;
}
function renderMap() {
  const done = tattoos.filter((t) => t.status === "hecho");
  const plan = showPlan ? tattoos.filter((t) => t.status !== "hecho") : [];
  const groups = new Map(), lost = [], hitC = new Set(), planC = new Set();
  for (const [t, kind] of [...done.map((t) => [t, "done"]), ...plan.map((t) => [t, "plan"])]) {
    const loc = locate(t);
    if (kind === "done" && loc && loc.en) hitC.add(loc.en);
    else if (loc && loc.en) planC.add(loc.en);
    if (!loc) { if (kind === "done") lost.push(t.artist || "Sin nombre"); continue; }
    const key = kind + loc.key;
    if (!groups.has(key)) groups.set(key, { ...loc, kind, items: [] });
    groups.get(key).items.push(t);
  }
  const countries = new Set(done.map((t) => countryEn(t.country) || norm(t.country)).filter(Boolean));
  $("mapSum").textContent = `${done.length} ${done.length === 1 ? "tatuaje" : "tatuajes"} en ${countries.size} ${countries.size === 1 ? "país" : "países"}`;
  $("planToggle").setAttribute("aria-pressed", String(showPlan));
  if (world) $("mapLand").querySelectorAll("path").forEach((p) => {
    const n = p.dataset.n;
    p.classList.toggle("hit", hitC.has(n));
    p.classList.toggle("plan", !hitC.has(n) && planC.has(n));
  });
  const pins = $("mapPins");
  pins.replaceChildren();
  const list = [...groups.values()].sort((a, b) => (a.kind === "done") - (b.kind === "done"));
  for (const g of list) {
    const [x, y] = proj(g.lat, g.lng);
    const n = g.items.length, r = n > 1 ? 10 : 7;
    const names = g.items.map((t) => t.artist).join(", ");
    const node = sv("g", { class: "pin" + (g.kind === "plan" ? " plan" : ""), tabindex: "0", role: "button", "aria-label": `${g.label}: ${n} ${g.kind === "plan" ? "planeado(s)" : "hecho(s)"} — ${names}` });
    node.append(sv("title", {}, `${g.label} · ${names}`), sv("circle", { class: "halo", cx: x, cy: y, r: r + 8 }), sv("circle", { class: "core", cx: x, cy: y, r }));
    if (n > 1) node.append(sv("text", { class: "n", x, y }, String(n)));
    const right = x < 880;
    node.append(sv("text", { class: "lbl", x: right ? x + r + 6 : x - r - 6, y: y + 4, "text-anchor": right ? "start" : "end" }, g.label));
    const go = () => pinClick(g);
    node.addEventListener("click", go);
    node.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go(); } });
    pins.append(node);
  }
  const pl = $("places");
  pl.replaceChildren();
  list.filter((g) => g.kind === "done").sort((a, b) => b.items.length - a.items.length).forEach((g) => {
    const b = el("button", { class: "chip", type: "button", onclick: () => pinClick(g) });
    const d = el("span", { class: "dot" });
    d.style.setProperty("--c", "var(--accent)");
    b.append(d, el("b", { text: g.label }), el("i", { text: String(g.items.length) }));
    pl.append(b);
  });
  if (!done.length) pl.append(el("p", { class: "note", text: "Cuando marques un tatuaje como Hecho aparecerá aquí." }));
  const note = $("mapNote");
  note.hidden = !lost.length;
  if (lost.length) note.textContent = `Sin ubicación en el mapa: ${lost.join(", ")}. Agrégales país o ciudad.`;
}
function pinClick(g) {
  if (g.items.length === 1) { openDetail(g.items[0].id); return; }
  filter = g.kind === "done" ? "hecho" : "todos";
  q = g.label;
  render();
  $("grid").scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
}
$("planToggle").onclick = () => { showPlan = !showPlan; renderMap(); };
fetch(import.meta.env.BASE_URL + "world.json").then((r) => r.json()).then((w) => {
  world = w;
  const g = $("mapLand");
  w.paths.forEach(([n, d]) => { const p = sv("path", { d, class: "land" }); p.dataset.n = n; p.append(sv("title", {}, n)); g.append(p); });
  renderMap();
}).catch(() => showErr("mapNote", "No se pudo cargar el mapa."));

function render() { renderStats(); renderFilters(); renderGrid(); renderGoals(); renderDetail(); renderMap(); }

// ---------- form ----------
STATUSES.forEach((s) => $("f-status").append(el("option", { value: s.id, text: s.label })));
function openDlg(t) {
  editing = t || null; confirmDel = false;
  $("delBtn").textContent = "Borrar"; $("formErr").hidden = true;
  $("dlgTitle").textContent = t ? "Editar tatuaje" : "Nuevo tatuaje";
  $("delBtn").hidden = !t;
  const v = t || { status: "idea", currency: "MXN" };
  $("f-artist").value = v.artist || ""; $("f-ig").value = v.instagram || "";
  $("f-country").value = v.country || ""; $("f-city").value = v.city || "";
  $("f-part").value = v.part || ""; $("f-idea").value = v.idea || "";
  $("f-budget").value = v.budget ?? ""; $("f-currency").value = v.currency || "MXN";
  $("f-when").value = v.when_text || ""; $("f-date").value = v.date || "";
  $("f-status").value = v.status || "idea"; $("f-ref").value = v.ref || ""; $("f-notes").value = v.notes || "";
  $("dlg").showModal(); $("f-artist").focus();
}
$("addBtn").onclick = () => openDlg(null);
$("cancelBtn").onclick = () => $("dlg").close();
$("form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const bv = $("f-budget").value;
  const data = {
    artist: $("f-artist").value.trim(), instagram: $("f-ig").value.trim(), country: $("f-country").value.trim(), city: $("f-city").value.trim(),
    part: $("f-part").value.trim(), idea: $("f-idea").value.trim(), budget: bv === "" ? null : Number(bv), currency: $("f-currency").value,
    when_text: $("f-when").value.trim(), date: $("f-date").value || null, status: $("f-status").value, ref: $("f-ref").value.trim(), notes: $("f-notes").value.trim(),
  };
  if (!data.artist) return;
  $("saveBtn").disabled = true;
  try {
    if (editing) { const id = editing.id; await updateTattoo(id, data); $("dlg").close(); openDetail(id); }
    else { const { error } = await sb.from("tattoos").insert(data); if (error) throw error; $("dlg").close(); await loadAll(); }
  } catch { showErr("formErr", "No se pudo guardar. Revisa tu conexión e inténtalo otra vez."); }
  finally { $("saveBtn").disabled = false; }
});
$("delBtn").onclick = async () => {
  if (!confirmDel) { confirmDel = true; $("delBtn").textContent = "¿Seguro? Toca otra vez"; return; }
  const t = editing;
  const { error } = await sb.from("tattoos").delete().eq("id", t.id);
  if (error) { showErr("formErr", "No se pudo borrar."); return; }
  $("dlg").close();
  const paths = (t.photos || []).map((p) => p.path).filter(Boolean);
  if (paths.length) sb.storage.from(BUCKET).remove(paths);
  loadAll();
};
$("goalForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const text = $("goalInput").value.trim();
  if (!text) return;
  $("goalInput").value = "";
  const { error } = await sb.from("goals").insert({ text });
  if (error) $("goalInput").value = text; else loadAll();
});

// ---------- auth ----------
function showView(v) { ["authView", "setupView", "appView"].forEach((id) => { $(id).hidden = id !== v; }); }
$("authForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  $("authBtn").disabled = true;
  const { error } = await sb.auth.signInWithOtp({ email: $("authEmail").value.trim(), options: { emailRedirectTo: location.origin + location.pathname } });
  $("authBtn").disabled = false;
  showErr("authMsg", error ? "No se pudo enviar el link: " + error.message : "Listo. Revisa tu correo y abre el link para entrar.");
});
$("logoutBtn").onclick = () => sb.auth.signOut();

if (!sb) showView("setupView");
else {
  sb.auth.onAuthStateChange((_ev, session) => {
    const next = session ? session.user : null;
    if (next && (!user || user.id !== next.id)) { user = next; showView("appView"); loadAll(); }
    else if (!next) { user = null; tattoos = []; goals = []; showView("authView"); }
  });
}
