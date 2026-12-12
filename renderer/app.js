"use strict";
/* Volksgeist Lab renderer. Works in Electron (window.api) and in a plain browser (fallbacks). */
const UX = 110, UY = 130;
const $ = s => document.querySelector(s);
const API = window.api || null;
const KINDS = ["origin", "idea", "spirit", "value", "faction"];
// Let optional pieces be passed as null/false without turning into the text "null".
for (const proto of [Element.prototype, DocumentFragment.prototype]) for (const m of ["append", "replaceChildren", "prepend"]) {
  const orig = proto[m]; proto[m] = function (...kids) { return orig.apply(this, kids.filter(k => k != null && k !== false)); };
}

/* ---------------- state ---------------- */
let P = blankProject();
const UI = {nav: {kind: "map"}, view: "sheet", sel: new Set(), mode: "select", tab: "details", filePath: null, dirty: false, linkSel: null, linkFrom: null, cams: {}, collapsed: {}, vgSel: null, vgOrigin: null, rtab: "outline"};
const listOf = kind => P[KIND_INFO[kind].list];
const findItem = (kind, uid) => listOf(kind)?.find(o => o.uid === uid);
const itemById = (kind, id) => listOf(kind)?.find(o => o.id === id);
const isMapKind = k => k === "map" || k === "vgmap";
function cur() { return isMapKind(UI.nav.kind) ? null : findItem(UI.nav.kind, UI.nav.uid); }
function curC() { const c = cur(); return c && (UI.nav.kind === "origin" || UI.nav.kind === "idea") ? c : null; }
const FL = () => curC()?.focuses || [];
const byUid = uid => FL().find(f => f.uid === uid);
const byId = id => FL().find(f => f.id === id);
const nm = o => o ? (o.name || o.id) : "?";

/* ---------------- history ---------------- */
const H = {past: [], future: [], last: null};
const snapshot = () => JSON.stringify(P);
function resetHistory() { H.past = []; H.future = []; H.last = snapshot(); }
function commit() {
  const s = snapshot(); if (s === H.last) return;
  H.past.push(H.last); if (H.past.length > 200) H.past.shift(); H.future = []; H.last = s; setDirty(true); autosave();
}
function undo() { if (!H.past.length) return; H.future.push(H.last); H.last = H.past.pop(); P = JSON.parse(H.last); afterRestore(); }
function redo() { if (!H.future.length) return; H.past.push(H.last); H.last = H.future.pop(); P = JSON.parse(H.last); afterRestore(); }
function afterRestore() { if (!isMapKind(UI.nav.kind) && !cur()) UI.nav = {kind: "map"}; for (const u of [...UI.sel]) if (!byUid(u)) UI.sel.delete(u); UI.linkSel = null; setDirty(true); renderAll(); }
function setDirty(v) {
  UI.dirty = v;
  const n = UI.filePath ? UI.filePath.split(/[\\/]/).pop() : (P.name || "Untitled");
  $("#docname").textContent = n + (v ? " •" : ""); document.title = "Volksgeist Lab – " + n; API?.setDirty?.(v);
}
let autoT = 0;
function autosave() { clearTimeout(autoT); autoT = setTimeout(() => { try { localStorage.setItem("vgl_autosave", JSON.stringify({path: UI.filePath, project: P})); } catch {} }, 800); }

/* ---------------- toast & modal ---------------- */
let toastT = 0;
function toast(msg, ms = 2600) { const t = $("#toast"); t.textContent = msg; t.classList.add("show"); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove("show"), ms); }
function modal(content, onClose) {
  const m = $("#modal"); $("#modalbody").replaceChildren(content); m.hidden = false;
  const close = () => { m.hidden = true; document.removeEventListener("keydown", esc, true); onClose?.(); };
  const esc = e => { if (e.key === "Escape") { e.stopPropagation(); close(); } };
  document.addEventListener("keydown", esc, true); m.onclick = e => { if (e.target === m) close(); };
  return close;
}
function confirmBox(title, text, ok = "OK") {
  return new Promise(res => { let r = false; const close = modal(el("div", {}, el("h3", {text: title}), el("p", {text}), el("div", {class: "acts"},
    el("button", {text: "Cancel", onclick: () => close()}), el("button", {class: "primary", text: ok, onclick: () => { r = true; close(); }}))), () => res(r)); });
}

/* ---------------- references & renaming ---------------- */
const REF_PARAM = {value: "value", spirit: "spirit", idea: "idea", origin: "origin", faction: "faction"};
function walkFields(fn) {
  const doField = f => { const w = list => { for (const b of list || []) { fn(b); for (const k in b.s || {}) w(b.s[k]); } }; w(f?.blocks); };
  for (const s of P.spirits) doField(s.modifiers);
  for (const c of [...P.origins, ...P.ideas]) for (const f of c.focuses) for (const k of ["visible", "available", "bypass", "reward"]) doField(f[k]);
  for (const i of P.ideas) { for (const x of i.prereqs) doField(x.cond); for (const k of ["movement", "integrated", "fanatical"]) doField(i.states[k].effects); for (const e of i.endings) { doField(e.cond); doField(e.effects); } }
}
function renameRef(kind, from, to) {
  const swap = a => a.map(x => x === from ? to : x);
  if (kind === "value") { for (const v of P.values) v.clashes = swap(v.clashes); for (const s of P.spirits) { s.valuesAdd = swap(s.valuesAdd); s.valuesRemove = swap(s.valuesRemove); } for (const o of P.origins) o.values = swap(o.values); for (const i of P.ideas) { i.valuesAdd = swap(i.valuesAdd); i.valuesRemove = swap(i.valuesRemove); i.clashes = swap(i.clashes); } }
  if (kind === "spirit") { for (const s of P.spirits) s.excludes = swap(s.excludes); for (const o of P.origins) o.foundingSpirits = swap(o.foundingSpirits); }
  if (kind === "faction") { for (const o of P.origins) if (o.faction === from) o.faction = to; for (const i of P.ideas) i.exclusiveTo = swap(i.exclusiveTo); }
  if (kind === "idea") for (const i of P.ideas) for (const r of i.requires) if (r.idea === from) r.idea = to;
  if (kind === "origin") for (const n of P.notes) if (n.origin === from) n.origin = to;
  walkFields(b => { const c = CAT_BY_ID[b.t]; if (!c) return; for (const pr of c.params) if (pr.type === kind && b.p[pr.k] === from) b.p[pr.k] = to; });
}
function usage(kind, id) {
  let n = 0; const has = a => a.includes(id) && n++;
  if (kind === "value") { P.values.forEach(v => has(v.clashes)); P.spirits.forEach(s => { has(s.valuesAdd); has(s.valuesRemove); }); P.origins.forEach(o => has(o.values)); P.ideas.forEach(i => { has(i.valuesAdd); has(i.valuesRemove); has(i.clashes); }); }
  if (kind === "spirit") { P.spirits.forEach(s => has(s.excludes)); P.origins.forEach(o => has(o.foundingSpirits)); }
  if (kind === "faction") { P.origins.forEach(o => o.faction === id && n++); P.ideas.forEach(i => has(i.exclusiveTo)); }
  if (kind === "idea") P.ideas.forEach(i => i.requires.forEach(r => r.idea === id && n++));
  walkFields(b => { const c = CAT_BY_ID[b.t]; if (c) for (const pr of c.params) if (pr.type === kind && b.p[pr.k] === id) n++; });
  return n;
}
function optsFor(type) {
  if (type in REF_PARAM) return listOf(type).map(o => [o.id, o.name]);
  if (type === "focus") return FL().map(f => [f.id, f.name]);
  if (type === "branch") return (UI.nav.kind === "idea" ? cur()?.branches || [] : []).map(b => [b.id, b.name]);
  if (type === "slot") { const i = UI.nav.kind === "idea" ? cur() : null; return [...(i?.slots || []).map(s => [s.key, s.kind]), ["anyone", "any empire"]]; }
  return [];
}

/* ---------------- navigation ---------------- */
function go(kind, uid, view) {
  if (kind !== UI.nav.kind || uid !== UI.nav.uid) { UI.sel.clear(); UI.linkSel = null; UI.linkFrom = null; }
  UI.nav = isMapKind(kind) ? {kind} : {kind, uid};
  UI.view = view || (kind === "origin" || kind === "idea" ? (UI.view === "tree" ? "tree" : "sheet") : "sheet");
  renderAll();
  if (UI.view === "tree") requestAnimationFrame(() => { if (!UI.cams[uid]) fit(); else applyView(); });
}
function renderNav() {
  const q = $("#navsearch").value.trim().toLowerCase();
  const probs = new Set(lastProbs.filter(p => p.lvl === "error").map(p => p.at?.uid));
  const groups = [];
  groups.push(el("button", {class: "mapbtn" + (UI.nav.kind === "map" ? " on" : ""), onclick: () => go("map")}, "🗺  Idea map"));
  groups.push(el("button", {class: "mapbtn" + (UI.nav.kind === "vgmap" ? " on" : ""), onclick: () => go("vgmap"), title: "The game's Volksgeist canvas: place each Idea's cluster"}, "◈  Volksgeist map"));
  for (const kind of KINDS) {
    const info = KIND_INFO[kind];
    const items = listOf(kind).filter(o => !q || (o.name + " " + o.id + " " + (o.desc || "")).toLowerCase().includes(q));
    const g = el("div", {class: "grp"});
    g.append(el("div", {class: "gh"}, el("span", {text: `${info.plural} (${listOf(kind).length})`}),
      el("button", {title: `New ${info.label}`, "aria-label": `New ${info.label}`, onclick: () => addItem(kind)}, "+")));
    for (const o of items) {
      const icon = o.icon && P.icons.find(i => i.id === o.icon);
      const lead = kind === "value" ? el("span", {class: "dot", style: `background:${o.color}`}) : icon ? el("img", {src: icon.data, alt: ""}) : el("span", {class: "ph"});
      const sub = kind === "idea" ? (o.radical ? "radical" : "") : kind === "origin" ? (o.kind === "core" ? "core" : "") : "";
      g.append(el("div", {class: "it" + (UI.nav.uid === o.uid ? " sel" : "") + (probs.has(o.uid) ? " bad" : ""), title: o.id, onclick: () => go(kind, o.uid)}, lead, el("span", {text: o.name || o.id}), sub ? el("small", {text: sub}) : null));
    }
    groups.push(g);
  }
  $("#nav").replaceChildren(...groups);
}
$("#navsearch").addEventListener("input", renderNav);
function uniqueItemId(kind, base) { let id = base, n = 2; while (itemById(kind, id)) id = `${base}_${n++}`; return id; }
function addItem(kind) {
  const ctor = {origin: newOrigin, idea: newIdea, spirit: newSpirit, value: newValue, faction: newFaction}[kind];
  const base = kind === "value" ? "NewValue" : KIND_INFO[kind].prefix + "new";
  const o = ctor(uniqueItemId(kind, base));
  if (kind === "value") o.name = o.id;
  listOf(kind).push(o); commit(); go(kind, o.uid, "sheet");
  setTimeout(() => { const i = $("#sheet [data-k=name]"); i?.focus(); i?.select(); }, 0);
}
async function deleteItem(kind, o) {
  const u = usage(kind, o.id);
  if (!(await confirmBox(`Delete ${KIND_INFO[kind].label} "${nm(o)}"?`, u ? `It's referenced ${u} time${u > 1 ? "s" : ""} elsewhere; those references will show as problems.` : "Nothing else refers to it.", "Delete"))) return;
  const L = listOf(kind); L.splice(L.indexOf(o), 1); commit(); go("map");
}
function duplicateItem(kind, o) {
  const c = JSON.parse(JSON.stringify(o)); c.uid = nuid(); c.id = uniqueItemId(kind, o.id + "_copy"); c.name = nm(o) + " (copy)";
  for (const f of c.focuses || []) f.uid = nuid();
  listOf(kind).push(c); commit(); go(kind, c.uid, "sheet");
}

/* ---------------- crumb ---------------- */
function renderCrumb() {
  const c = $("#crumb");
  if (UI.nav.kind === "vgmap") return vgCrumb(c);
  if (UI.nav.kind === "map") { c.replaceChildren(el("span", {class: "kind", text: "Overview"}), el("h1", {text: "Idea map"}), el("span", {class: "hint", text: "How Origins, Ideas and Spirits lead to each other. Click any box to open it."})); return; }
  const o = cur(), kind = UI.nav.kind;
  const views = (kind === "origin" || kind === "idea") ? el("div", {class: "views"},
    el("button", {class: UI.view === "sheet" ? "on" : "", onclick: () => go(kind, o.uid, "sheet")}, "Design sheet"),
    el("button", {class: UI.view === "tree" ? "on" : "", onclick: () => go(kind, o.uid, "tree")}, kind === "origin" ? `Opening tree (${o.focuses.length})` : `Focus tree (${o.focuses.length})`)) : null;
  c.replaceChildren(el("span", {class: "kind", text: KIND_INFO[kind].label}), el("h1", {text: nm(o)}),
    kind === "idea" && o.radical ? el("span", {class: "pill rad", text: "Radical"}) : null,
    kind === "origin" ? el("span", {class: "pill", text: o.kind === "core" ? "Core Faction" : "Shared"}) : null, views);
}

/* ---------------- sheet helpers ---------------- */
function fld(label, input, help) { return el("div", {class: "fld"}, el("label", {}, label), input, help ? el("div", {class: "help", text: help}) : null); }
function bind(input, obj, key, opts = {}) {
  input.value = obj[key] ?? "";
  const conv = v => opts.num ? (v === "" ? "" : parseFloat(v)) : v;
  input.addEventListener("input", () => { obj[key] = conv(input.value); soft(); });
  input.addEventListener("change", () => { obj[key] = conv(input.value); commit(); if (opts.rerender) renderAll(); else soft(); });
  return input;
}
function textIn(obj, key, attrs = {}, opts) { return bind(el("input", {spellcheck: "true", ...attrs}), obj, key, opts); }
function textArea(obj, key, rows = 3, attrs = {}) { return bind(el("textarea", {rows, ...attrs}), obj, key); }
function idInput(kind, o) {
  const i = el("input", {spellcheck: "false", "data-k": "id"}); i.value = o.id;
  i.addEventListener("change", () => {
    const v = i.value.trim();
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(v)) { toast("IDs can only use letters, numbers and underscores, and can't start with a number."); i.value = o.id; return; }
    if (v !== o.id && itemById(kind, v)) { toast(`Another ${KIND_INFO[kind].label} already uses that ID.`); i.value = o.id; return; }
    const old = o.id; o.id = v; renameRef(kind, old, v); commit(); renderAll(); toast("ID changed; references updated.");
  });
  return i;
}
function refChips(arr, kind, onChange, opts = {}) {
  const row = el("div", {class: "chiprow"});
  for (const id of arr) {
    const t = itemById(kind, id);
    row.append(el("span", {class: "chip" + (t ? "" : " missing"), title: t ? id : `${id} doesn't exist`},
      kind === "value" && t ? el("span", {class: "dot", style: `background:${t.color}`}) : null,
      t ? el("button", {class: "ghost", style: "padding:0;color:inherit", onclick: () => go(kind, t.uid)}, nm(t)) : id,
      el("button", {title: "Remove", "aria-label": `Remove ${id}`, onclick: () => { arr.splice(arr.indexOf(id), 1); onChange(); }}, "✕")));
  }
  const avail = listOf(kind).filter(o => !arr.includes(o.id) && !(opts.exclude || []).includes(o.id));
  const s = el("select", {"aria-label": `Add ${KIND_INFO[kind].label}`}, el("option", {value: "", text: `+ ${KIND_INFO[kind].label}…`}), avail.map(o => el("option", {value: o.id, text: nm(o)})));
  s.addEventListener("change", () => { if (s.value) { arr.push(s.value); onChange(); } });
  if (!opts.max || arr.length < opts.max) row.append(s);
  return row;
}
const ch = () => { commit(); renderAll(); };
function blocksBox(fieldObj, kind) {
  const box = el("div");
  const ctx = {kind, opts: optsFor, focusIds: () => FL().map(f => f.id),
    change: (structural, commitOnly) => { if (structural) { commit(); if (!commitOnly) renderField(box, fieldObj, ctx); soft(); } else soft(); }};
  renderField(box, fieldObj, ctx); return box;
}
function iconPicker(o) {
  const icon = o.icon && P.icons.find(i => i.id === o.icon);
  const s = el("select", {"aria-label": "Icon"}, el("option", {value: "", text: "(no icon)"}), P.icons.map(i => el("option", {value: i.id, text: i.sprite})));
  s.value = icon ? icon.id : "";
  s.addEventListener("change", () => { o.icon = s.value; ch(); });
  return el("div", {class: "iconbox"}, el("div", {class: "cur"}, icon ? el("img", {src: icon.data, alt: ""}) : "none"), el("div", {style: "flex:1"}, s, el("div", {class: "help", text: P.icons.length ? "Upload more in the Icons panel." : "Upload images in the Icons panel first."})));
}
function card(title, ...kids) { return el("div", {class: "card"}, el("h2", {}, ...(Array.isArray(title) ? title : [title])), ...kids); }
function headCard(kind, o, extra = []) {
  return card([el("span", {text: "Basics"}), el("span", {class: "sp"}), el("button", {class: "ghost", onclick: () => duplicateItem(kind, o)}, "Duplicate"), el("button", {class: "ghost", onclick: () => deleteItem(kind, o)}, "Delete")],
    el("div", {class: "two"}, fld("Name", textIn(o, "name", {"data-k": "name"}, {rerender: false})), fld("ID", idInput(kind, o), "Used in exported data. Renaming updates every reference.")), ...extra);
}

/* ---------------- sheets ---------------- */
function renderSheet() {
  const sh = $("#sheet"), keep = sh.scrollTop, o = cur(), kind = UI.nav.kind;
  const w = el("div", {class: "wrap"});
  if (kind === "value") {
    const col = el("input", {type: "color"}); col.value = o.color; col.addEventListener("input", () => { o.color = col.value; soft(); }); col.addEventListener("change", ch);
    w.append(headCard(kind, o, [el("div", {class: "two"}, fld("Colour", col), el("div")), fld("Description", textArea(o, "desc", 3))]),
      card("Clashes with", el("p", {class: "hint", text: "Values that pull against this one. Used for colony Alignment clash checks."}), refChips(o.clashes, "value", ch, {exclude: [o.id]})),
      card("Used by", usedByList("value", o.id)));
  } else if (kind === "faction") {
    w.append(headCard(kind, o, [fld("Description", textArea(o, "desc", 4))]), card("Exclusive content", usedByList("faction", o.id)));
  } else if (kind === "spirit") {
    w.append(headCard(kind, o, [fld("Icon", iconPicker(o)), fld("Description", textArea(o, "desc", 3)), fld("Effect (summary)", textArea(o, "effect", 2), "The short line shown in the Spirit table.")]),
      card("Exclusions", el("p", {class: "hint", text: "Spirits that can't be held at the same time."}), refChips(o.excludes, "spirit", ch, {exclude: [o.id]})),
      card("Values", el("div", {class: "fld"}, el("div", {class: "lab", text: "Adds"}), refChips(o.valuesAdd, "value", ch)), el("div", {class: "fld"}, el("div", {class: "lab", text: "Removes"}), refChips(o.valuesRemove, "value", ch))),
      card("Development", el("div", {class: "two"}, fld("Drift (sustained conditions that grant it)", textArea(o, "drift", 2)), fld("How long it takes", textIn(o, "develops", {placeholder: "e.g. Decades"})))),
      card("Modifiers", el("p", {class: "hint", text: "Structured effects for the engine."}), blocksBox(o.modifiers, "effect")),
      card("Used by", usedByList("spirit", o.id)));
  } else if (kind === "origin") {
    const kindSel = el("select", {}, el("option", {value: "shared", text: "Shared (Custom Polities pick it)"}), el("option", {value: "core", text: "Core Faction (exclusive)"})); kindSel.value = o.kind;
    kindSel.addEventListener("change", () => { o.kind = kindSel.value; ch(); });
    const facSel = el("select", {}, el("option", {value: "", text: "(pick a faction)"}), P.factions.map(f => el("option", {value: f.id, text: nm(f)}))); facSel.value = o.faction;
    facSel.addEventListener("change", () => { o.faction = facSel.value; ch(); });
    w.append(headCard(kind, o, [el("div", {class: "two"}, fld("Kind", kindSel), o.kind === "core" ? fld("Core Faction", facSel, P.factions.length ? "" : "Add factions under Core Factions.") : el("div")), fld("Icon", iconPicker(o))]),
      card("Identity", fld("Summary", textArea(o, "summary", 3)), el("div", {class: "two"}, fld("Bonuses", textArea(o, "bonuses", 3)), fld("Drawbacks", textArea(o, "drawbacks", 3))), fld("Unique mechanics", textArea(o, "mechanics", 3))),
      card("Values", el("p", {class: "hint", text: "2–3 Values set directly by the Origin. The player never picks them."}), refChips(o.values, "value", ch)),
      card("Founding Spirits", el("p", {class: "hint", text: "The 2 starting National Spirits."}), refChips(o.foundingSpirits, "spirit", ch, {max: 2})),
      card("Opening tree", el("p", {class: "hint", text: "The Origin's own focus tree. It should lead into the first National Ideas (use \"Offer a National Idea\" in focus effects)."}),
        el("button", {class: "bigbtn primary", onclick: () => go(kind, o.uid, "tree")}, `Open the opening tree (${o.focuses.length} focuses)`)));
  } else if (kind === "idea") renderIdeaSheet(w, o);
  sh.replaceChildren(w); sh.scrollTop = keep;
}
function usedByList(kind, id) {
  const rows = [];
  const add = (k, o, how) => rows.push(el("li", {}, el("button", {class: "ghost", style: "padding:0 2px;color:var(--accent2)", onclick: () => go(k, o.uid)}, nm(o)), el("span", {class: "hint", text: "  " + how})));
  if (kind === "value") { P.values.forEach(v => v.clashes.includes(id) && add("value", v, "clashes with it")); P.spirits.forEach(s => (s.valuesAdd.includes(id) || s.valuesRemove.includes(id)) && add("spirit", s, s.valuesAdd.includes(id) ? "adds it" : "removes it")); P.origins.forEach(o => o.values.includes(id) && add("origin", o, "starts with it")); P.ideas.forEach(i => { if (i.valuesAdd.includes(id)) add("idea", i, "adds it"); if (i.valuesRemove.includes(id)) add("idea", i, "removes it"); if (i.clashes.includes(id)) add("idea", i, "clashes with it"); }); }
  if (kind === "spirit") { P.spirits.forEach(s => s.excludes.includes(id) && add("spirit", s, "excludes it")); P.origins.forEach(o => o.foundingSpirits.includes(id) && add("origin", o, "Founding Spirit")); }
  if (kind === "faction") { P.origins.forEach(o => o.faction === id && add("origin", o, "its Origin")); P.ideas.forEach(i => i.exclusiveTo.includes(id) && add("idea", i, "exclusive Idea")); }
  const eff = [];
  for (const [k, c] of containers(P)) for (const f of c.focuses) for (const fk of ["visible", "available", "bypass", "reward"]) if (fieldMentions(f[fk], kind, id)) eff.push([k, c, `focus "${f.name}"`]);
  for (const i of P.ideas) { if (i.prereqs.some(x => fieldMentions(x.cond, kind, id))) eff.push(["idea", i, "prerequisite"]); for (const s of ["movement", "integrated", "fanatical"]) if (fieldMentions(i.states[s].effects, kind, id)) eff.push(["idea", i, `${STATE_LABEL[s]} effects`]); for (const e of i.endings) if (fieldMentions(e.cond, kind, id) || fieldMentions(e.effects, kind, id)) eff.push(["idea", i, `ending "${e.name}"`]); }
  for (const s of P.spirits) if (fieldMentions(s.modifiers, kind, id)) eff.push(["spirit", s, "modifiers"]);
  for (const [k, o, how] of eff) add(k, o, how);
  return rows.length ? el("ul", {style: "margin:0;padding-left:18px"}, rows) : el("p", {class: "hint", text: "Nothing refers to it yet."});
}
function fieldMentions(f, kind, id) { let hit = false; const w = list => { for (const b of list || []) { const c = CAT_BY_ID[b.t]; if (c) for (const pr of c.params) if (pr.type === kind && b.p[pr.k] === id) hit = true; for (const k in b.s || {}) w(b.s[k]); } }; w(f?.blocks); return hit; }

function renderIdeaSheet(w, o) {
  const rad = el("input", {type: "checkbox"}); rad.checked = o.radical; rad.addEventListener("change", () => { o.radical = rad.checked; ch(); });
  w.append(headCard("idea", o, [fld("Icon", iconPicker(o)), fld("Description", textArea(o, "desc", 3)),
    el("label", {class: "chk"}, rad, "Radical: a gateway to more extreme Ideas (unlocks Ideas that require it, −Alignment in clashing colonies, more likely to turn Fanatical)"),
    el("div", {class: "fld"}, el("div", {class: "lab", text: "Exclusive to Core Factions (leave empty for a shared Idea)"}), refChips(o.exclusiveTo, "faction", ch))]));
  // prerequisites
  const pc = card([el("span", {text: `Prerequisites (${o.prereqs.length})`}), el("span", {class: "sp"}), el("button", {onclick: () => { o.prereqs.push(newPrereq()); ch(); }}, "+ Prerequisite")],
    el("p", {class: "hint", text: "Each met prerequisite adds its weight to the yearly Emergence chance. Partly met: may emerge as a Movement. Fully met: offered at once. A Defining Trigger offers the Idea immediately, as Normal, with a much higher chance of turning Fanatical."}));
  o.prereqs.forEach((x, n) => {
    const wt = el("input", {type: "number", step: "any", style: "width:80px"}); bind(wt, x, "weight", {num: true});
    const def = el("input", {type: "checkbox"}); def.checked = x.defining; def.addEventListener("change", () => { x.defining = def.checked; ch(); });
    pc.append(el("div", {class: "sub2"}, el("div", {class: "hd"}, el("b", {text: `Prerequisite ${n + 1}`}), el("label", {class: "chk"}, "Weight ", wt), el("label", {class: "chk"}, def, "Defining Trigger"),
      el("button", {class: "ghost", title: "Remove", onclick: () => { o.prereqs.splice(n, 1); ch(); }}, "✕")),
      blocksBox(x.cond, "trigger"), fld("Note", textIn(x, "note", {placeholder: "e.g. X lost wars is TBD"}))));
  });
  pc.append(el("div", {class: "two", style: "margin-top:6px"}, fld("Partial threshold (weight needed for a Movement)", textIn(o, "partialThreshold", {placeholder: "TBD"})), el("div")));
  w.append(pc);
  // requires
  const rq = card([el("span", {text: "Requires other Ideas"}), el("span", {class: "sp"}), el("button", {onclick: () => { o.requires.push({idea: "", state: "integrated"}); ch(); }}, "+ Requirement")],
    el("p", {class: "hint", text: "Hard requirements, e.g. a Radical gateway Idea, or an escalation such as The Great Trial needing Revanchist to be Fanatical."}));
  o.requires.forEach((r, n) => {
    const is = el("select", {}, el("option", {value: "", text: "(pick an Idea)"}), P.ideas.filter(i => i.uid !== o.uid).map(i => el("option", {value: i.id, text: nm(i)}))); is.value = r.idea; is.addEventListener("change", () => { r.idea = is.value; ch(); });
    const ss = el("select", {}, IDEA_STATES.filter(s => s !== "latent").map(s => el("option", {value: s, text: "is " + STATE_LABEL[s]}))); ss.value = r.state; ss.addEventListener("change", () => { r.state = ss.value; ch(); });
    rq.append(el("div", {class: "rowed", style: "grid-template-columns:1fr 1fr auto"}, is, ss, el("button", {class: "ghost", onclick: () => { o.requires.splice(n, 1); ch(); }}, "✕")));
  });
  if (!o.requires.length) rq.append(el("p", {class: "hint", text: "None."}));
  w.append(rq);
  // slots
  const sc = card([el("span", {text: "Slots"}), el("span", {class: "sp"}), el("button", {onclick: () => { o.slots.push({uid: nuid(), key: o.slots.some(s => s.key === "Target") ? "Theme" : "Target", kind: o.slots.some(s => s.key === "Target") ? "theme" : "target", desc: ""}); ch(); }}, "+ Slot")],
    el("p", {class: "hint", text: "Filled from the game state when the Idea emerges (an empire, species, faction, resource, region or technology). Conditions and effects can refer to a slot by its key."}));
  o.slots.forEach((s, n) => {
    const kind = el("select", {}, ["target", "theme", "custom"].map(k => el("option", {value: k, text: k}))); kind.value = s.kind; kind.addEventListener("change", () => { s.kind = kind.value; ch(); });
    const key = el("input", {spellcheck: "false"}); key.value = s.key;
    key.addEventListener("change", () => { const old = s.key, v = key.value.trim(); if (!/^\w+$/.test(v)) { toast("Slot keys can only use letters, numbers and underscores."); key.value = old; return; } s.key = v; renameSlot(o, old, v); ch(); });
    sc.append(el("div", {class: "rowed", style: "grid-template-columns:140px 110px 1fr auto"}, el("label", {}, "Key", key), el("label", {}, "Kind", kind), el("label", {}, "What fills it", textIn(s, "desc")), el("button", {class: "ghost", onclick: () => { o.slots.splice(n, 1); ch(); }}, "✕")));
  });
  w.append(sc);
  // values
  w.append(card("Values", el("div", {class: "fld"}, el("div", {class: "lab", text: "Adds Values"}), refChips(o.valuesAdd, "value", ch)), el("div", {class: "fld"}, el("div", {class: "lab", text: "Removes Values"}), refChips(o.valuesRemove, "value", ch)),
    el("div", {class: "fld"}, el("div", {class: "lab", text: "Clashes with Values (colonies holding these lose Alignment)"}), refChips(o.clashes, "value", ch))));
  // states
  const stc = card("States", el("p", {class: "hint", text: "What the Idea does in each state. Latent ideas have no effects; Fulfilled and Abandoned are reached through endings."}));
  for (const s of ["movement", "integrated", "fanatical"]) {
    stc.append(el("div", {class: "sub2 state-" + s}, el("div", {class: "hd"}, el("b", {text: STATE_LABEL[s]})), fld("Description", textArea(o.states[s], "text", 2)), el("div", {class: "lab", text: "Effects while in this state"}), blocksBox(o.states[s].effects, "effect")));
  }
  stc.append(fld("When does it turn Fanatical?", textArea(o, "fanaticalNote", 2)));
  w.append(stc);
  // branches
  const bc = card([el("span", {text: "Branch pool"}), el("span", {class: "sp"}), el("button", {onclick: () => { o.branches.push({uid: nuid(), id: uniqueBranch(o, "branch"), name: "New branch", desc: "", core: false, weights: ""}); ch(); }}, "+ Branch")],
    el("p", {class: "hint", text: "Sub-trees in the focus tree. Core branches are always included; the rest are picked (2–3) weighted by the society's Values and Spirits. Assign focuses to a branch in the focus tree."}));
  o.branches.forEach((b, n) => {
    const core = el("input", {type: "checkbox"}); core.checked = b.core; core.addEventListener("change", () => { b.core = core.checked; ch(); });
    const bid = el("input", {spellcheck: "false"}); bid.value = b.id;
    bid.addEventListener("change", () => { const v = bid.value.trim(), old = b.id; if (!/^\w+$/.test(v) || o.branches.some(x => x !== b && x.id === v)) { toast("Branch IDs must be unique and use letters, numbers and underscores."); bid.value = old; return; } b.id = v; for (const f of o.focuses) if (f.branch === old) f.branch = v; walkFields(bl => { if (bl.t === "unlock_branch" && bl.p.branch === old) bl.p.branch = v; }); ch(); });
    const count = o.focuses.filter(f => f.branch === b.id).length;
    bc.append(el("div", {class: "rowed", style: "grid-template-columns:120px 1fr 1fr auto auto"}, el("label", {}, "ID", bid), el("label", {}, "Name", textIn(b, "name")), el("label", {}, "Weights", textIn(b, "weights", {placeholder: "e.g. Militarist ×2"})),
      el("label", {class: "chk", title: `${count} focuses`}, core, "Core"), el("button", {class: "ghost", onclick: () => { o.branches.splice(n, 1); ch(); }}, "✕")));
  });
  w.append(bc);
  // endings
  const ec = card([el("span", {text: `Endings (${o.endings.length})`}), el("span", {class: "sp"}), el("button", {onclick: () => { o.endings.push(newEnding()); ch(); }}, "+ Ending")],
    el("p", {class: "hint", text: "How the Idea's arc can resolve: fulfilled by victory, abandoned, entrenched as Fanatical, or breaking into Revolution."}));
  o.endings.forEach((e, n) => {
    const res = el("select", {}, Object.entries(ENDING_RESULTS).map(([k, v]) => el("option", {value: k, text: v}))); res.value = e.result; res.addEventListener("change", () => { e.result = res.value; ch(); });
    ec.append(el("div", {class: "sub2"}, el("div", {class: "hd"}, el("b", {}, textIn(e, "name", {style: "width:100%;font-weight:600"})), el("label", {class: "chk"}, "Result ", res), el("button", {class: "ghost", onclick: () => { o.endings.splice(n, 1); ch(); }}, "✕")),
      fld("Description", textArea(e, "text", 2)), el("div", {class: "two"}, el("div", {}, el("div", {class: "lab", text: "When"}), blocksBox(e.cond, "trigger")), el("div", {}, el("div", {class: "lab", text: "Effects"}), blocksBox(e.effects, "effect")))));
  });
  w.append(ec);
  w.append(card("Focus tree", el("button", {class: "bigbtn primary", onclick: () => go("idea", o.uid, "tree")}, `Open the focus tree (${o.focuses.length} focuses)`)), card("Required by", requiredBy(o)));
}
function requiredBy(o) {
  const rows = P.ideas.filter(i => i.requires.some(r => r.idea === o.id)).map(i => el("li", {}, el("button", {class: "ghost", style: "padding:0 2px;color:var(--accent2)", onclick: () => go("idea", i.uid)}, nm(i)),
    el("span", {class: "hint", text: "  needs it " + STATE_LABEL[i.requires.find(r => r.idea === o.id).state]})));
  const offered = [];
  for (const [k, c] of containers(P)) { const where = []; for (const f of c.focuses) if (fieldMentions(f.reward, "idea", o.id)) where.push(f.name); if (where.length && c.uid !== o.uid) offered.push(el("li", {}, el("button", {class: "ghost", style: "padding:0 2px;color:var(--accent2)", onclick: () => go(k, c.uid)}, nm(c)), el("span", {class: "hint", text: "  via " + where.join(", ")}))); }
  return rows.length || offered.length ? el("ul", {style: "margin:0;padding-left:18px"}, rows, offered) : el("p", {class: "hint", text: "No other Idea requires it, and no focus offers it yet."});
}
function uniqueBranch(o, base) { let id = base, n = 2; while (o.branches.some(b => b.id === id)) id = base + "_" + n++; return id; }
function renameSlot(idea, from, to) {
  const w = list => { for (const b of list || []) { const c = CAT_BY_ID[b.t]; if (c) for (const pr of c.params) if (pr.type === "slot" && b.p[pr.k] === from) b.p[pr.k] = to; for (const k in b.s || {}) w(b.s[k]); } };
  for (const x of idea.prereqs) w(x.cond.blocks); for (const s of ["movement", "integrated", "fanatical"]) w(idea.states[s].effects.blocks); for (const e of idea.endings) { w(e.cond.blocks); w(e.effects.blocks); }
  for (const f of idea.focuses) for (const k of ["visible", "available", "bypass", "reward"]) w(f[k].blocks);
}

/* ---------------- right panel ---------------- */
const insp = $("#insp");
function renderRight() {
  if (UI.nav.kind === "map") {
    insp.replaceChildren(el("h3", {text: P.name || "Project"}), el("div", {class: "fld", style: "margin-top:8px"}, el("label", {}, "Project name"), textIn(P, "name")),
      el("p", {class: "hint", text: `${P.origins.length} Origins · ${P.ideas.length} National Ideas · ${P.spirits.length} Spirits · ${P.values.length} Values · ${P.factions.length} Core Factions · ${containers(P).reduce((a, [, c]) => a + c.focuses.length, 0)} focuses`}),
      el("h2", {style: "margin-top:14px", text: "Getting around"}),
      el("p", {class: "hint", text: "Pick anything on the left to open its design sheet. Origins and National Ideas also have a focus tree. Export JSON writes everything as one data file for your game engine."}));
    return;
  }
  if (UI.nav.kind === "vgmap") return vgInspector();
  if (UI.view === "tree") return renderFocusInspector();
  const o = cur(), kind = UI.nav.kind, hasLayout = kind === "idea" || kind === "origin";
  const rtab = (k, label) => el("button", {class: UI.rtab === k ? "on" : "", onclick: () => { UI.rtab = k; renderRight(); }}, label);
  const tabs = hasLayout ? el("div", {class: "tabs", style: "margin-top:0"}, rtab("outline", "Outline"), rtab("layout", "Layout")) : null;
  if (hasLayout && UI.rtab === "layout") {
    insp.replaceChildren(tabs, ...(kind === "idea" ? layoutFields(o) : originLayoutFields(o)),
      el("div", {class: "addrow", style: "margin-top:10px"}, el("button", {text: "Show on the Volksgeist map", onclick: () => { if (kind === "origin") { UI.vgOrigin = o.uid; UI.vgSel = "origin"; } else UI.vgSel = o.uid; go("vgmap"); }})));
    return;
  }
  const pre = el("pre", {class: "outline", "data-outline": "1"}); pre.textContent = outline(P, kind, o);
  const probs = lastProbs.filter(p => p.at?.uid === o.uid);
  insp.replaceChildren(tabs, el("h2", {text: "Readable outline"}), pre,
    el("div", {class: "addrow", style: "margin-top:8px"}, el("button", {text: "Copy outline", onclick: () => copyText(pre.textContent)}), el("button", {text: "Show JSON", onclick: () => showItemJSON(kind, o)})),
    el("h2", {style: "margin-top:14px", text: `Problems (${probs.length})`}),
    probs.length ? el("div", {}, probs.map(p => el("div", {class: p.lvl === "error" ? "e" : "w", style: `font-size:12.5px;margin-bottom:4px;color:${p.lvl === "error" ? "#ff8a80" : "#f0cf7f"}`}, (p.lvl === "error" ? "✖ " : "▲ ") + p.msg))) : el("p", {class: "hint", text: "None."}));
}
function showItemJSON(kind, o) {
  const j = exportJSON(P)[KIND_INFO[kind].list].find(x => x.id === o.id);
  const pre = el("pre", {class: "code", style: "max-height:65vh"}); pre.textContent = JSON.stringify(j, null, 2);
  const close = modal(el("div", {style: "min-width:560px"}, el("h3", {text: `${nm(o)} as exported`}), pre, el("div", {class: "acts"}, el("button", {text: "Copy", onclick: () => copyText(pre.textContent)}), el("button", {class: "primary", text: "Close", onclick: () => close()}))));
}
let softT = 0;
function soft() {
  setDirty(true); clearTimeout(softT);
  softT = setTimeout(() => {
    const pre = insp.querySelector("pre[data-outline]"); if (pre && cur()) pre.textContent = outline(P, UI.nav.kind, cur());
    if (UI.view === "tree") { renderCanvas(); updateFocusPreview(); }
    if (UI.nav.kind === "vgmap") renderVgMap();
    runValidation(); renderNav(); renderCrumb();
  }, 150);
}
function copyText(s) { (navigator.clipboard?.writeText(s) || Promise.reject()).then(() => toast("Copied"), () => { API?.copy?.(s); toast("Copied"); }); }

/* ---------------- focus tree canvas ---------------- */
const view = $("#view"), stage = $("#stage"), nodesEl = $("#nodes"), svg = $("#links");
function cam() { const k = UI.nav.uid; return UI.cams[k] ||= {zoom: 1, x: 80, y: 40}; }
function applyView() {
  const c = cam();
  stage.style.transform = `translate(${c.x}px,${c.y}px) scale(${c.zoom})`;
  view.style.backgroundSize = `${UX * c.zoom}px ${UY * c.zoom}px`; view.style.backgroundPosition = `${c.x - UX * c.zoom / 2}px ${c.y}px`;
  $("#zoomlbl").textContent = Math.round(c.zoom * 100) + "%";
}
function toWorld(cx, cy) { const r = view.getBoundingClientRect(), c = cam(); return [(cx - r.left - c.x) / c.zoom, (cy - r.top - c.y) / c.zoom]; }
function zoomAt(z, cx, cy) {
  const c = cam(); z = Math.min(2.5, Math.max(0.15, z)); const r = view.getBoundingClientRect(); cx ??= r.left + r.width / 2; cy ??= r.top + r.height / 2;
  const [wx, wy] = toWorld(cx, cy); c.zoom = z; c.x = cx - r.left - wx * z; c.y = cy - r.top - wy * z; applyView();
}
function fit() {
  if (UI.view !== "tree") return;
  const r = view.getBoundingClientRect(), c = cam(), F = FL();
  if (!F.length) { c.zoom = 1; c.x = r.width / 2; c.y = 60; applyView(); return; }
  const xs = F.map(f => f.x * UX), ys = F.map(f => f.y * UY);
  const minX = Math.min(...xs) - 90, maxX = Math.max(...xs) + 90, minY = Math.min(...ys) - 30, maxY = Math.max(...ys) + 120;
  c.zoom = Math.min(1.2, Math.max(0.15, Math.min(r.width / (maxX - minX), r.height / (maxY - minY))));
  c.x = (r.width - (maxX - minX) * c.zoom) / 2 - minX * c.zoom; c.y = (r.height - (maxY - minY) * c.zoom) / 2 - minY * c.zoom; applyView();
}
function centerOn(f) { const r = view.getBoundingClientRect(), c = cam(); c.x = r.width / 2 - f.x * UX * c.zoom; c.y = r.height / 2 - (f.y * UY + 45) * c.zoom; applyView(); }
const iconSrc = f => { const ic = f.icon && P.icons.find(i => i.id === f.icon); return ic ? ic.data : null; };
let problemFocus = new Set();
function branchColor(id) { if (!id) return null; let h = 0; for (const ch2 of id) h = (h * 31 + ch2.charCodeAt(0)) % 360; return `hsl(${h} 55% 62%)`; }
function renderNodes() {
  const frag = document.createDocumentFragment(), c = curC();
  for (const f of FL()) {
    const src = iconSrc(f), bc = branchColor(f.branch), b = c?.branches?.find(x => x.id === f.branch);
    frag.append(el("div", {class: "fnode" + (UI.sel.has(f.uid) ? " sel" : "") + (problemFocus.has(f.uid) ? " bad" : "") + (UI.linkFrom === f.uid ? " linksrc" : ""), "data-uid": f.uid, style: `left:${f.x * UX}px;top:${f.y * UY}px`},
      el("div", {class: "ic"}, src ? el("img", {src, alt: ""}) : el("div", {class: "ph", text: "no icon"}),
        el("span", {class: "cost", title: "Duration", text: `${f.days ?? 0}d`}),
        f.branch ? el("span", {class: "br", style: `color:${bc};border-color:${bc}`, title: "Branch: " + (b ? b.name : f.branch), text: b ? b.name : f.branch}) : null),
      el("div", {class: "lbl", text: f.name || f.id, style: bc ? `border-color:${bc}` : null}),
      el("div", {class: "handle", title: "Drag onto another focus to make this its prerequisite"})));
  }
  nodesEl.replaceChildren(frag); $("#empty").hidden = FL().length > 0;
}
function linkPath(a, b) {
  const x1 = a.x * UX, y1 = a.y * UY + 96, x2 = b.x * UX, y2 = b.y * UY + 4, my = y1 + Math.max(14, (y2 - y1) / 2 - 10);
  return y2 <= y1 ? `M${x1},${y1} C${x1},${y1 + 60} ${x2},${y2 - 60} ${x2},${y2}` : `M${x1},${y1} V${my} H${x2} V${y2}`;
}
function renderLinks(ghost) {
  const parts = [];
  for (const f of FL()) {
    f.prereq.forEach((g, gi) => { for (const pid of g) { const p = byId(pid); if (!p) continue; const key = `p|${f.uid}|${gi}|${pid}`, d = linkPath(p, f);
      parts.push(`<path class="hit" data-link="${key}" d="${d}"/><path class="${g.length > 1 ? "or" : ""}${UI.linkSel === key ? " sel" : ""}" d="${d}"/>`); } });
    for (const mid of f.mutex) { const m = byId(mid); if (!m || (f.uid > m.uid && m.mutex.includes(f.id))) continue; const key = `m|${f.uid}|${mid}`;
      const x1 = f.x * UX, x2 = m.x * UX, y1 = f.y * UY + 40, y2 = m.y * UY + 40, dx = Math.sign(x2 - x1) * 46, d = `M${x1 + dx},${y1} L${x2 - dx},${y2}`;
      parts.push(`<path class="hit" data-link="${key}" d="${d}"/><path class="mx${UI.linkSel === key ? " sel" : ""}" d="${d}"/><text x="${(x1 + x2) / 2 - 5}" y="${(y1 + y2) / 2 + 6}">✕</text>`); }
  }
  if (ghost) parts.push(`<path class="ghost" d="M${ghost[0]},${ghost[1]} L${ghost[2]},${ghost[3]}"/>`);
  svg.innerHTML = parts.join("");
}
function renderCanvas() { if (UI.view !== "tree") return; renderNodes(); renderLinks(); }

let drag = null, spaceDown = false;
view.addEventListener("pointerdown", e => {
  if (e.target.closest?.("button, input, select, textarea, #empty")) return;
  if (e.button === 2) return;
  const c = cam();
  if (e.button === 1 || (e.button === 0 && (spaceDown || e.altKey) && !e.target.closest(".fnode"))) { drag = {type: "pan", x: e.clientX, y: e.clientY, px: c.x, py: c.y}; view.classList.add("panning"); view.setPointerCapture(e.pointerId); e.preventDefault(); return; }
  if (e.button !== 0) return;
  view.focus({preventScroll: true});
  const hit = e.target.closest?.("[data-link]"), node = e.target.closest?.(".fnode");
  if (hit && !node) { UI.linkSel = hit.dataset.link; renderLinks(); return; }
  if (node) {
    const f = byUid(node.dataset.uid);
    if (UI.mode !== "select") { linkClick(f); return; }
    if (e.target.classList.contains("handle")) { drag = {type: "link", from: f}; view.setPointerCapture(e.pointerId); return; }
    if (e.shiftKey || e.ctrlKey) { UI.sel.has(f.uid) ? UI.sel.delete(f.uid) : UI.sel.add(f.uid); } else if (!UI.sel.has(f.uid)) { UI.sel.clear(); UI.sel.add(f.uid); }
    UI.linkSel = null;
    const [wx, wy] = toWorld(e.clientX, e.clientY);
    drag = {type: "move", wx, wy, moved: false, start: [...UI.sel].map(u => { const g = byUid(u); return [g, g.x, g.y]; })};
    view.setPointerCapture(e.pointerId); renderCanvas(); renderRight(); return;
  }
  if (UI.mode !== "select") { UI.linkFrom = null; setMode(UI.mode); renderNodes(); return; }
  if (!e.shiftKey) UI.sel.clear(); UI.linkSel = null;
  drag = {type: "band", x: e.clientX, y: e.clientY, base: new Set(UI.sel)}; view.setPointerCapture(e.pointerId); renderCanvas(); renderRight();
});
view.addEventListener("pointermove", e => {
  if (!drag) return; const c = cam();
  if (drag.type === "pan") { c.x = drag.px + e.clientX - drag.x; c.y = drag.py + e.clientY - drag.y; applyView(); return; }
  if (drag.type === "move") {
    const [wx, wy] = toWorld(e.clientX, e.clientY), dx = Math.round((wx - drag.wx) / UX), dy = Math.round((wy - drag.wy) / UY); let changed = false;
    for (const [g, x0, y0] of drag.start) if (g.x !== x0 + dx || g.y !== y0 + dy) { g.x = x0 + dx; g.y = Math.max(0, y0 + dy); changed = true; }
    if (changed) { drag.moved = true; renderCanvas(); } return;
  }
  if (drag.type === "link") {
    const [wx, wy] = toWorld(e.clientX, e.clientY); renderLinks([drag.from.x * UX, drag.from.y * UY + 96, wx, wy]);
    document.querySelectorAll(".fnode.droptarget").forEach(n => n.classList.remove("droptarget"));
    const t = document.elementFromPoint(e.clientX, e.clientY)?.closest(".fnode"); if (t && t.dataset.uid !== drag.from.uid) t.classList.add("droptarget"); return;
  }
  if (drag.type === "band") {
    const b = $("#band"), r = view.getBoundingClientRect(), x = Math.min(drag.x, e.clientX), y = Math.min(drag.y, e.clientY), w = Math.abs(e.clientX - drag.x), h = Math.abs(e.clientY - drag.y);
    if (w + h < 6) return; Object.assign(b.style, {left: x - r.left + "px", top: y - r.top + "px", width: w + "px", height: h + "px"}); b.hidden = false;
    const [ax, ay] = toWorld(x, y), [bx, by] = toWorld(x + w, y + h); UI.sel = new Set(drag.base);
    for (const f of FL()) { const fx = f.x * UX, fy = f.y * UY + 45; if (fx >= ax && fx <= bx && fy >= ay && fy <= by) UI.sel.add(f.uid); } renderNodes();
  }
});
view.addEventListener("pointerup", e => {
  if (!drag) return; const d = drag; drag = null; view.classList.remove("panning"); $("#band").hidden = true;
  if (d.type === "move" && d.moved) { commit(); renderRight(); runValidation(); }
  else if (d.type === "link") { document.querySelectorAll(".fnode.droptarget").forEach(n => n.classList.remove("droptarget")); const t = document.elementFromPoint(e.clientX, e.clientY)?.closest(".fnode"); if (t && t.dataset.uid !== d.from.uid) addPrereq(d.from, byUid(t.dataset.uid)); else renderLinks(); }
  else if (d.type === "band") renderRight();
});
view.addEventListener("dblclick", e => { if (e.target.closest(".fnode")) return; const [wx, wy] = toWorld(e.clientX, e.clientY); addFocusAt(Math.round(wx / UX), Math.max(0, Math.round((wy - 40) / UY))); });
view.addEventListener("wheel", e => { e.preventDefault(); if (!e.shiftKey) zoomAt(cam().zoom * Math.pow(1.0015, -e.deltaY), e.clientX, e.clientY); else { cam().x -= e.deltaX || e.deltaY; applyView(); } }, {passive: false});
view.addEventListener("contextmenu", e => { const hit = e.target.closest?.("[data-link]"); if (hit) { e.preventDefault(); UI.linkSel = hit.dataset.link; deleteLink(); } });
view.addEventListener("dragover", e => { if (e.dataTransfer.types.includes("text/vgl-icon")) { e.preventDefault(); const t = e.target.closest?.(".fnode"); document.querySelectorAll(".fnode.droptarget").forEach(n => n !== t && n.classList.remove("droptarget")); t?.classList.add("droptarget"); } });
view.addEventListener("drop", e => { const id = e.dataTransfer.getData("text/vgl-icon"), t = e.target.closest?.(".fnode"); document.querySelectorAll(".fnode.droptarget").forEach(n => n.classList.remove("droptarget")); if (id && t) { e.preventDefault(); const f = byUid(t.dataset.uid); f.icon = id; commit(); renderCanvas(); renderRight(); toast(`Icon set on "${f.name}"`); } });

function addPrereq(parent, child) {
  if (parent.uid === child.uid) return;
  if (child.prereq.some(g => g.includes(parent.id))) { toast("That link already exists."); renderLinks(); return; }
  child.prereq.push([parent.id]); commit(); renderCanvas(); renderRight(); runValidation(); toast(`"${child.name}" now needs "${parent.name}"`);
}
function addMutex(a, b) {
  if (a.uid === b.uid) return; if (!a.mutex.includes(b.id)) a.mutex.push(b.id); if (!b.mutex.includes(a.id)) b.mutex.push(a.id);
  commit(); renderCanvas(); renderRight(); runValidation(); toast(`"${a.name}" and "${b.name}" now exclude each other`);
}
function linkClick(f) { if (!UI.linkFrom) { UI.linkFrom = f.uid; setMode(UI.mode); renderNodes(); return; } const a = byUid(UI.linkFrom); UI.linkFrom = null; if (UI.mode === "prereq") addPrereq(a, f); else addMutex(a, f); setMode(UI.mode); }
function deleteLink() {
  if (!UI.linkSel) return false;
  const [t, uid, a, b] = UI.linkSel.split("|"), f = byUid(uid);
  if (t === "p" && f) { const g = f.prereq[+a]; if (g) { g.splice(g.indexOf(b), 1); if (!g.length) f.prereq.splice(+a, 1); } }
  if (t === "m" && f) { f.mutex = f.mutex.filter(x => x !== a); const o = byId(a); if (o) o.mutex = o.mutex.filter(x => x !== f.id); }
  UI.linkSel = null; commit(); renderCanvas(); renderRight(); runValidation(); toast("Link removed"); return true;
}
function setMode(m) {
  if (m !== UI.mode) UI.linkFrom = null; UI.mode = m;
  document.querySelectorAll("[data-mode]").forEach(b => b.classList.toggle("on", b.dataset.mode === m));
  const h = $("#modehint"); if (m === "select") { h.hidden = true; return; } h.hidden = false;
  h.textContent = m === "prereq" ? (UI.linkFrom ? "Now click the focus that needs it. Esc to cancel." : "Click the focus that comes first.") : (UI.linkFrom ? "Now click the focus it excludes. Esc to cancel." : "Click the first of two focuses that exclude each other.");
}
function focusPrefix() { const c = curC(); if (!c) return "f_"; const base = c.id.replace(/^(idea|origin)_/, ""); return base.split("_").map(w => w[0]).join("").slice(0, 4).toLowerCase() + "_"; }
function uniqueFocusId(base) { let id = base, n = 2; while (byId(id)) id = `${base}_${n++}`; return id; }
function addFocusAt(x, y, parent) {
  const c = curC(); if (!c) return;
  const f = newFocus(uniqueFocusId(focusPrefix() + "focus_" + (c.focuses.length + 1)), x, y);
  f.name = `New Focus ${c.focuses.length + 1}`;
  if (parent) { f.prereq.push([parent.id]); f.branch = parent.branch; }
  c.focuses.push(f); UI.sel = new Set([f.uid]); UI.tab = "details"; commit(); renderAll();
  setTimeout(() => { const i = insp.querySelector("[data-k=fname]"); i?.focus(); i?.select(); }, 0);
}
function addFocus() {
  if (UI.view !== "tree") return;
  const s = [...UI.sel].map(byUid).filter(Boolean);
  if (s.length === 1) { const p = s[0]; let x = p.x, y = p.y + 1; while (FL().some(f => f.x === x && f.y === y)) x++; return addFocusAt(x, y, p); }
  if (!FL().length) return addFocusAt(0, 0);
  const r = view.getBoundingClientRect(), [wx, wy] = toWorld(r.left + r.width / 2, r.top + r.height / 2); let x = Math.round(wx / UX), y = Math.max(0, Math.round(wy / UY));
  while (FL().some(f => f.x === x && f.y === y)) x++; addFocusAt(x, y);
}
function deleteSelected() {
  if (UI.view !== "tree") return;
  if (deleteLink()) return;
  const c = curC(), del = [...UI.sel].map(byUid).filter(Boolean); if (!del.length) return;
  const ids = new Set(del.map(f => f.id));
  c.focuses = c.focuses.filter(f => !UI.sel.has(f.uid));
  for (const f of c.focuses) { f.prereq = f.prereq.map(g => g.filter(i => !ids.has(i))).filter(g => g.length); f.mutex = f.mutex.filter(i => !ids.has(i)); }
  UI.sel.clear(); commit(); renderAll(); toast(del.length === 1 ? `Deleted "${del[0].name}"` : `Deleted ${del.length} focuses`);
}
function duplicateSelected() {
  if (UI.view !== "tree") return;
  const c = curC(), src = [...UI.sel].map(byUid).filter(Boolean); if (!src.length) return;
  const map = new Map(), copies = src.map(f => { const k = JSON.parse(JSON.stringify(f)); k.uid = nuid(); k.id = uniqueFocusId(f.id + "_copy"); map.set(f.id, k.id); k.x += 1; return k; });
  for (const k of copies) { k.prereq = k.prereq.map(g => g.map(i => map.get(i) || i)); k.mutex = k.mutex.map(i => map.get(i) || i); }
  for (const k of copies) while (c.focuses.some(f => f.x === k.x && f.y === k.y) || copies.some(o => o !== k && copies.indexOf(o) < copies.indexOf(k) && o.x === k.x && o.y === k.y)) k.x++;
  c.focuses.push(...copies); UI.sel = new Set(copies.map(k => k.uid)); commit(); renderAll();
}
function renameFocus(f, v) {
  const old = f.id; f.id = v;
  for (const g of FL()) { g.prereq = g.prereq.map(gr => gr.map(i => i === old ? v : i)); g.mutex = g.mutex.map(i => i === old ? v : i); }
  walkFields(b => { const c = CAT_BY_ID[b.t]; if (c) for (const pr of c.params) if (pr.type === "focus" && b.p[pr.k] === old) b.p[pr.k] = v; });
}

/* ---------------- focus inspector ---------------- */
function renderFocusInspector() {
  const sel = [...UI.sel].map(byUid).filter(Boolean), c = curC();
  if (!sel.length) {
    insp.replaceChildren(el("h3", {text: nm(c)}), el("p", {class: "hint", text: `${c.focuses.length} focuses. Select a focus to edit it, or press N to add one.`}),
      UI.nav.kind === "idea" && c.branches.length ? el("div", {}, el("h2", {style: "margin-top:12px", text: "Branches"}), el("div", {}, c.branches.map(b => el("div", {class: "chk"}, el("span", {class: "dot", style: `display:inline-block;width:10px;height:10px;border-radius:50%;background:${branchColor(b.id)}`}), `${b.name}${b.core ? " (core)" : ""} · ${c.focuses.filter(f => f.branch === b.id).length} focuses`)))) : null,
      el("h2", {style: "margin-top:12px", text: "Tips"}), el("p", {class: "hint", text: "Drag focuses to move them. Drag from the blue handle onto another focus to link them. Press M and click two focuses to make them exclusive. Right-click a line to remove it."}));
    return;
  }
  if (sel.length > 1) {
    const bs = branchSelect(sel[0].branch, v => { for (const f of sel) f.branch = v; ch(); });
    insp.replaceChildren(el("h3", {text: `${sel.length} focuses selected`}), el("p", {class: "hint", text: "Drag any of them to move them all."}), UI.nav.kind === "idea" ? fld("Branch for all", bs) : null,
      el("div", {class: "addrow"}, el("button", {text: "Align in a row", onclick: () => { const y = Math.min(...sel.map(f => f.y)); for (const f of sel) f.y = y; ch(); }}), el("button", {text: "Make exclusive", onclick: () => { for (const a of sel) for (const b of sel) if (a !== b && !a.mutex.includes(b.id)) a.mutex.push(b.id); ch(); }}),
        el("button", {text: "Delete", onclick: deleteSelected})));
    return;
  }
  const f = sel[0];
  const counts = {cond: ["visible", "available", "bypass"].reduce((a, k) => a + f[k].blocks.length, 0), links: f.prereq.length + f.mutex.length, eff: f.reward.blocks.length};
  const tab = (k, label, n) => el("button", {class: UI.tab === k ? "on" : "", onclick: () => { UI.tab = k; renderRight(); }}, label, n ? el("span", {class: "n", text: n}) : null);
  const body = el("div");
  insp.replaceChildren(el("h3", {text: f.name || f.id}), el("div", {class: "sub", text: f.id}),
    el("div", {class: "tabs"}, tab("details", "Details"), tab("links", "Links", counts.links), tab("cond", "Conditions", counts.cond), tab("effects", "Effects", counts.eff), tab("preview", "Preview")), body);
  if (UI.tab === "details") {
    const idI = el("input", {spellcheck: "false"}); idI.value = f.id;
    idI.addEventListener("change", () => { const v = idI.value.trim(); if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(v) || (v !== f.id && byId(v))) { toast("Focus IDs must be unique and use letters, numbers and underscores."); idI.value = f.id; return; } renameFocus(f, v); ch(); });
    const nameI = textIn(f, "name", {"data-k": "fname"}); nameI.addEventListener("change", () => { const h = insp.querySelector("h3"); if (h) h.textContent = f.name; });
    const iconS = el("select", {}, el("option", {value: "", text: "(no icon)"}), P.icons.map(i => el("option", {value: i.id, text: i.sprite}))); iconS.value = f.icon; iconS.addEventListener("change", () => { f.icon = iconS.value; ch(); });
    body.append(fld("Name", nameI), fld("Description", textArea(f, "desc", 4)), fld("ID", idI),
      el("div", {class: "three"}, fld("Duration (days)", bind(el("input", {type: "number", min: 0}), f, "days", {num: true})), fld("X", bind(el("input", {type: "number", step: 1}), f, "x", {num: true, rerender: true})), fld("Y", bind(el("input", {type: "number", step: 1, min: 0}), f, "y", {num: true, rerender: true}))),
      UI.nav.kind === "idea" ? fld("Branch", branchSelect(f.branch, v => { f.branch = v; ch(); }), "Which sub-tree of the Idea's branch pool this focus belongs to.") : null,
      fld("Icon", iconS), fld("Design notes", textArea(f, "notes", 3)));
  } else if (UI.tab === "links") linksTab(body, f);
  else if (UI.tab === "cond") {
    const sec = (key, title, help) => body.append(el("h2", {style: "margin-top:10px", text: title}), el("p", {class: "hint", text: help}), blocksBox(f[key], "trigger"));
    sec("visible", "Visible when", "Hides this focus (and what hangs from it) unless these are true.");
    sec("available", "Available when", "The focus can only be started while these are true.");
    sec("bypass", "Bypassed when", "If these are true, the focus is skipped for free.");
  } else if (UI.tab === "effects") body.append(el("h2", {style: "margin-top:4px", text: "On completion"}), blocksBox(f.reward, "effect"));
  else { const pre = el("pre", {class: "outline", "data-fpreview": f.uid}); pre.textContent = focusOutline(f); body.append(pre); }
}
function focusOutline(f) {
  const L = [`${f.name}  [${f.id}]`, `${f.days} days${f.branch ? ` · branch ${f.branch}` : ""}`]; if (f.desc) L.push(f.desc);
  if (f.prereq.length) L.push("Requires: " + f.prereq.map(g => g.map(i => byId(i)?.name || i).join(" or ")).join(" AND "));
  if (f.mutex.length) L.push("Excludes: " + f.mutex.map(i => byId(i)?.name || i).join(", "));
  for (const [k, t] of [["visible", "Visible when"], ["available", "Available when"], ["bypass", "Bypassed when"], ["reward", "Effects"]]) { const g = genBlocks(f[k].blocks, 1); if (g.length) L.push(t + ":", ...g); }
  if (f.notes) L.push("Notes: " + f.notes);
  return L.join("\n");
}
function updateFocusPreview() { const pre = insp.querySelector("pre[data-fpreview]"); if (pre) { const f = byUid(pre.dataset.fpreview); if (f) pre.textContent = focusOutline(f); } }
function branchSelect(v, on) {
  const c = curC(); const s = el("select", {}, el("option", {value: "", text: "(no branch)"}), (c.branches || []).map(b => el("option", {value: b.id, text: b.name + (b.core ? " (core)" : "")})));
  s.value = v || ""; s.addEventListener("change", () => on(s.value)); return s;
}
function focusOptions(exclude) { return [...FL()].filter(g => !exclude.includes(g.id)).sort((a, b) => a.y - b.y || a.x - b.x).map(g => el("option", {value: g.id, text: `${g.name}  (${g.id})`})); }
function linksTab(body, f) {
  const chip = (id, onx) => el("span", {class: "chip", title: id}, (byId(id)?.name || id) + (byId(id) ? "" : " (missing)"), el("button", {title: "Remove", onclick: onx}, "✕"));
  body.append(el("p", {class: "hint", text: "Every group must be met. Within a group, any one focus is enough (dashed line)."}));
  f.prereq.forEach((g, gi) => {
    if (gi) body.append(el("div", {class: "andsep", text: "AND"}));
    const add = el("select", {}, el("option", {value: "", text: "+ or…"}), focusOptions([f.id, ...g])); add.addEventListener("change", () => { if (add.value) { g.push(add.value); ch(); } });
    body.append(el("div", {class: "pgroup"}, el("div", {class: "hd"}, el("span", {text: g.length > 1 ? "Any one of" : "Requires"}), el("button", {class: "ghost", onclick: () => { f.prereq.splice(gi, 1); ch(); }}, "✕")),
      el("div", {class: "chips"}, g.map((id, k) => chip(id, () => { g.splice(k, 1); if (!g.length) f.prereq.splice(gi, 1); ch(); }))), el("div", {class: "addrow"}, add)));
  });
  const addG = el("select", {}, el("option", {value: "", text: "+ Add a required focus…"}), focusOptions([f.id])); addG.addEventListener("change", () => { if (addG.value) { f.prereq.push([addG.value]); ch(); } });
  body.append(el("div", {class: "addrow"}, addG), el("h2", {style: "margin-top:16px", text: "Mutually exclusive with"}),
    el("div", {class: "chips"}, f.mutex.length ? f.mutex.map(id => chip(id, () => { f.mutex = f.mutex.filter(x => x !== id); const o = byId(id); if (o) o.mutex = o.mutex.filter(x => x !== f.id); ch(); })) : el("span", {class: "hint", text: "None."})));
  const addM = el("select", {}, el("option", {value: "", text: "+ Add a focus it excludes…"}), focusOptions([f.id, ...f.mutex])); addM.addEventListener("change", () => { if (addM.value) addMutex(f, byId(addM.value)); });
  body.append(el("div", {class: "addrow"}, addM));
}

/* ---------------- idea map ---------------- */
function renderMap() {
  const W = 200, Hh = 50, GX = 70, GY = 26;
  const ideaIds = new Map(P.ideas.map(i => [i.id, i]));
  const offers = []; // [fromKind, fromObj, ideaId, how]
  const grantS = [];
  for (const [k, c] of containers(P)) {
    const fields = c.focuses.flatMap(f => [f.reward]);
    if (k === "idea") fields.push(...["movement", "integrated", "fanatical"].map(s => c.states[s].effects), ...c.endings.map(e => e.effects));
    for (const fl of fields) { const w = list => { for (const b of list || []) { if ((b.t === "offer_idea" || b.t === "integrate_idea") && ideaIds.has(b.p.idea) && b.p.idea !== c.id) offers.push([k, c, b.p.idea]); if (b.t === "add_spirit" && b.p.spirit) grantS.push([k, c, b.p.spirit]); for (const s in b.s || {}) w(b.s[s]); } }; w(fl.blocks); }
  }
  // layers: origins column 0, ideas by depth
  const depth = new Map();
  const d = (i, seen = new Set()) => { if (depth.has(i.id)) return depth.get(i.id); if (seen.has(i.id)) return 1; seen.add(i.id); let v = 1; for (const r of i.requires) { const t = ideaIds.get(r.idea); if (t) v = Math.max(v, d(t, seen) + 1); } depth.set(i.id, v); return v; };
  P.ideas.forEach(i => d(i));
  const maxD = Math.max(1, ...depth.values());
  const cols = Array.from({length: maxD + 2}, () => []);
  P.origins.forEach(o => cols[0].push(["origin", o]));
  P.ideas.forEach(i => cols[depth.get(i.id)].push(["idea", i]));
  const usedSpirits = new Set([...grantS.map(g => g[2]), ...P.origins.flatMap(o => o.foundingSpirits)]);
  P.spirits.filter(s => usedSpirits.has(s.id)).forEach(s => cols[maxD + 1].push(["spirit", s]));
  const pos = new Map(); let maxH = 0;
  cols.forEach((col, ci) => col.forEach(([k, o], ri) => { const x = 20 + ci * (W + GX), y = 50 + ri * (Hh + GY); pos.set(k + ":" + o.id, [x, y]); maxH = Math.max(maxH, y + Hh); }));
  const width = 20 + cols.length * (W + GX), height = maxH + 30;
  const edge = (a, b, cls) => { const p = pos.get(a), q = pos.get(b); if (!p || !q) return ""; const x1 = p[0] + W, y1 = p[1] + Hh / 2, x2 = q[0], y2 = q[1] + Hh / 2;
    return x2 > x1 ? `<path class="${cls}" d="M${x1},${y1} C${x1 + 40},${y1} ${x2 - 40},${y2} ${x2},${y2}" marker-end="url(#arr)"/>` : `<path class="${cls}" d="M${p[0] + W / 2},${p[1] + Hh} C${p[0] + W / 2},${p[1] + Hh + 40} ${q[0] + W / 2},${q[1] - 40} ${q[0] + W / 2},${q[1]}" marker-end="url(#arr)"/>`; };
  let edges = "";
  for (const i of P.ideas) for (const r of i.requires) edges += edge("idea:" + r.idea, "idea:" + i.id, "req" + (r.state === "fanatical" ? " fan" : ""));
  for (const [k, c, id] of offers) edges += edge(k + ":" + c.id, "idea:" + id, "offer");
  for (const [k, c, id] of grantS) edges += edge(k + ":" + c.id, "spirit:" + id, "spirit");
  for (const o of P.origins) for (const s of o.foundingSpirits) edges += edge("origin:" + o.id, "spirit:" + s, "spirit");
  const esc2 = s => String(s).replace(/[&<>"]/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;"}[c]));
  let nodes = "";
  for (const [key, [x, y]] of pos) {
    const [k, id] = [key.slice(0, key.indexOf(":")), key.slice(key.indexOf(":") + 1)], o = itemById(k, id);
    const sub = k === "origin" ? (o.kind === "core" ? "CORE ORIGIN" : "ORIGIN") : k === "spirit" ? "SPIRIT" : (o.radical ? "RADICAL IDEA" : "IDEA") + (o.focuses.length ? ` · ${o.focuses.length} focuses` : "");
    nodes += `<g class="mn ${k}${k === "idea" && o.radical ? " rad" : ""}" data-k="${k}" data-uid="${o.uid}" tabindex="0"><rect x="${x}" y="${y}" width="${W}" height="${Hh}" rx="6"/><text class="k" x="${x + 10}" y="${y + 17}">${sub}</text><text x="${x + 10}" y="${y + 36}">${esc2((o.name || o.id).slice(0, 26))}</text></g>`;
  }
  const heads = ["ORIGINS", ...Array.from({length: maxD}, (_, i) => i === 0 ? "NATIONAL IDEAS" : `ESCALATION ${i}`), "SPIRITS"].map((t, ci) => `<text x="${20 + ci * (W + GX)}" y="34" style="fill:#8e98a6;font:600 11px 'Segoe UI';letter-spacing:.08em">${t}</text>`).join("");
  $("#map").innerHTML = `<div class="legend"><span><i style="border-color:#d9a640"></i>requires (Integrated)</span><span><i style="border-color:#e2574c"></i>requires Fanatical</span><span><i style="border-color:#6d7686;border-top-style:dashed"></i>offers / integrates</span><span><i style="border-color:#7d6aa6;border-top-style:dotted"></i>grants Spirit</span></div>
    <svg width="${width}" height="${height}"><defs><marker id="arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L10,5 L0,10 z" style="fill:#8e98a6;stroke:none"/></marker></defs>${heads}${edges}${nodes}</svg>`;
  $("#map").querySelectorAll(".mn").forEach(g => { g.addEventListener("click", () => go(g.dataset.k, g.dataset.uid)); g.addEventListener("keydown", e => { if (e.key === "Enter") go(g.dataset.k, g.dataset.uid); }); });
}

/* ---------------- icons ---------------- */
function renderIcons() {
  $("#icount").textContent = P.icons.length ? `(${P.icons.length})` : "";
  $("#ilist").replaceChildren(...P.icons.map(ic => el("div", {class: "icon", draggable: "true", title: `${ic.sprite}\nDrag onto a focus, or click to assign it to the selected focuses.`,
    ondragstart: e => { e.dataTransfer.setData("text/vgl-icon", ic.id); e.dataTransfer.effectAllowed = "copy"; },
    onclick: () => { const s = [...UI.sel].map(byUid).filter(Boolean); if (UI.view === "tree" && s.length) { for (const f of s) f.icon = ic.id; ch(); } else iconDialog(ic); }},
    el("img", {src: ic.data, alt: ""}), el("span", {text: ic.sprite}), el("button", {class: "ghost x", title: "Edit or remove", onclick: e => { e.stopPropagation(); iconDialog(ic); }}, "⋯"))));
}
$("#iconup").addEventListener("click", () => $("#iconfile").click());
$("#iconfile").addEventListener("change", async e => { await addIconFiles([...e.target.files]); e.target.value = ""; });
async function addIconFiles(files) {
  let n = 0;
  for (const file of files) {
    const data = await toPng(file); if (!data) { toast(`Couldn't read ${file.name}`); continue; }
    const base = file.name.replace(/\.[^.]+$/, "").replace(/[^\w]+/g, "_"); let sprite = base, k = 2; while (P.icons.some(i => i.sprite === sprite)) sprite = `${base}_${k++}`;
    P.icons.push({id: "i" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), sprite, file: sprite + ".png", data}); n++;
  }
  if (n) { ch(); toast(`Added ${n} icon${n > 1 ? "s" : ""}`); }
}
function toPng(file) {
  return new Promise(res => { const fr = new FileReader(); fr.onload = () => { if (file.type === "image/png") return res(fr.result); const img = new Image(); img.onload = () => { const c = document.createElement("canvas"); c.width = img.naturalWidth; c.height = img.naturalHeight; c.getContext("2d").drawImage(img, 0, 0); res(c.toDataURL("image/png")); }; img.onerror = () => res(null); img.src = fr.result; }; fr.onerror = () => res(null); fr.readAsDataURL(file); });
}
function iconDialog(ic) {
  const nameI = el("input", {value: ic.sprite, spellcheck: "false"});
  const users = []; for (const [, c] of containers(P)) for (const f of c.focuses) if (f.icon === ic.id) users.push(f.name); for (const o of [...P.origins, ...P.ideas, ...P.spirits]) if (o.icon === ic.id) users.push(nm(o));
  const close = modal(el("div", {style: "min-width:360px"}, el("h3", {text: "Icon"}), el("div", {style: "text-align:center;margin-bottom:10px"}, el("img", {src: ic.data, alt: "", style: "max-width:120px;max-height:110px"})),
    el("div", {class: "fld"}, el("label", {text: "Name (exported as icons/<name>.png)"}), nameI), el("p", {class: "hint", text: users.length ? `Used by: ${users.slice(0, 8).join(", ")}${users.length > 8 ? "…" : ""}` : "Not used yet."}),
    el("div", {class: "acts"}, el("button", {text: "Remove icon", onclick: () => { P.icons = P.icons.filter(i => i !== ic); for (const [, c] of containers(P)) for (const f of c.focuses) if (f.icon === ic.id) f.icon = ""; for (const o of [...P.origins, ...P.ideas, ...P.spirits]) if (o.icon === ic.id) o.icon = ""; ch(); close(); }}),
      el("button", {text: "Cancel", onclick: () => close()}), el("button", {class: "primary", text: "Save", onclick: () => { const s = nameI.value.trim(); if (!/^\w+$/.test(s)) { toast("Use letters, numbers and underscores."); return; } if (P.icons.some(i => i !== ic && i.sprite === s)) { toast("Another icon has that name."); return; } ic.sprite = s; ic.file = s + ".png"; ch(); close(); }}))));
}

/* ---------------- validation ---------------- */
let lastProbs = [];
function runValidation() {
  lastProbs = validate(P);
  problemFocus = new Set(lastProbs.filter(p => p.lvl === "error" && p.at?.focus).map(p => p.at.focus));
  const e = lastProbs.filter(p => p.lvl === "error").length, w = lastProbs.length - e, s = $("#probsum"), open = !$("#problist").hidden;
  s.className = e ? "err" : w ? "warn" : "ok";
  s.textContent = e || w ? `${e ? `${e} error${e > 1 ? "s" : ""}` : ""}${e && w ? ", " : ""}${w ? `${w} warning${w > 1 ? "s" : ""}` : ""} — click to ${open ? "hide" : "show"}` : "No problems found";
  if (open) $("#problist").replaceChildren(...lastProbs.map(p => el("div", {class: p.lvl === "error" ? "e" : "w", onclick: () => jumpTo(p.at)}, (p.lvl === "error" ? "✖ " : "▲ ") + p.msg)));
}
function jumpTo(at) {
  if (!at) return;
  if (at.map) { UI.vgSel = at.uid; go("vgmap"); return; }
  if (at.focus) { go(at.kind, at.uid, "tree"); UI.sel = new Set([at.focus]); const f = byUid(at.focus); renderAll(); if (f) requestAnimationFrame(() => centerOn(f)); }
  else go(at.kind, at.uid, "sheet");
}
$("#probtoggle").addEventListener("click", () => { const l = $("#problist"); l.hidden = !l.hidden; $("#probtoggle").setAttribute("aria-expanded", String(!l.hidden)); runValidation(); });

/* ---------------- render all ---------------- */
function renderAll() {
  const k = UI.nav.kind, isTree = UI.view === "tree" && !!curC();
  if (!isTree && UI.view === "tree") UI.view = "sheet";
  document.body.classList.toggle("tree", isTree);
  $("#sheet").hidden = isMapKind(k) || isTree; $("#view").hidden = !isTree; $("#map").hidden = k !== "map"; $("#vgmap").hidden = k !== "vgmap";
  runValidation(); renderNav(); renderCrumb(); renderIcons();
  if (k === "map") renderMap(); else if (k === "vgmap") renderVgMap(); else if (isTree) { renderCanvas(); applyView(); } else renderSheet();
  renderRight();
}

/* ---------------- files ---------------- */
const serialize = () => JSON.stringify(P, null, 1);
async function guardUnsaved() { return !UI.dirty || confirmBox("Discard unsaved changes?", "This project has changes that haven't been saved.", "Discard"); }
async function doNew() {
  if (!(await guardUnsaved())) return;
  const pick = await new Promise(res => { let v = null; const close = modal(el("div", {style: "max-width:460px"}, el("h3", {text: "New project"}),
    el("p", {text: "Start from the Volksgeist v2 starter (Values, Spirits, the example Ideas and an example Origin), or from an empty library."}),
    el("div", {class: "acts"}, el("button", {text: "Cancel", onclick: () => close()}), el("button", {text: "Empty library", onclick: () => { v = "empty"; close(); }}), el("button", {class: "primary", text: "Volksgeist v2 starter", onclick: () => { v = "starter"; close(); }}))), () => res(v)); });
  if (!pick) return;
  P = normalize(pick === "starter" ? starterProject() : blankProject()); UI.filePath = null; UI.cams = {}; UI.nav = {kind: "map"}; UI.view = "sheet"; resetHistory(); setDirty(false); renderAll();
}
async function doOpen() {
  if (!(await guardUnsaved())) return;
  const r = API ? await API.openProject() : await browserOpen(); if (!r) return;
  try { loadProject(JSON.parse(r.text), r.path); toast("Opened " + (r.path || "").split(/[\\/]/).pop()); } catch { toast("That file isn't a Volksgeist Lab project."); }
}
function loadProject(p, path) { if (p.format !== "volksgeist-lab") throw new Error("format"); P = normalize(p); UI.filePath = path || null; UI.cams = {}; UI.nav = {kind: "map"}; UI.view = "sheet"; resetHistory(); setDirty(false); renderAll(); }
async function doSave(as) {
  if (API) { const path = await API.saveProject(as ? null : UI.filePath, serialize(), (P.name || "volksgeist").replace(/[^\w\- ]+/g, "") + ".vglab"); if (!path) return false; UI.filePath = path; setDirty(false); toast("Saved"); return true; }
  browserDownload((P.name || "volksgeist") + ".vglab", serialize()); setDirty(false); return true;
}
async function doExport() {
  runValidation(); const errs = lastProbs.filter(p => p.lvl === "error");
  if (errs.length && !(await confirmBox("Export with errors?", `There ${errs.length === 1 ? "is 1 error" : `are ${errs.length} errors`}. The first: ${errs[0].msg}`, "Export anyway"))) return;
  const files = exportFiles(P);
  if (API) {
    const r = await API.exportMod(files, P.exportDir || ""); if (!r) return; if (r.error) { toast("Export failed: " + r.error, 5000); return; }
    if (P.exportDir !== r.folder) { P.exportDir = r.folder; commit(); }
    const close = modal(el("div", {}, el("h3", {text: "Exported"}), el("p", {text: `Wrote ${files.length} file${files.length > 1 ? "s" : ""} into ${r.folder}:`}), el("ul", {}, files.slice(0, 12).map(f => el("li", {}, el("code", {text: f.path}))), files.length > 12 ? el("li", {text: `…and ${files.length - 12} more icons`}) : null),
      el("p", {class: "hint", text: "volksgeist.json holds every Value, Spirit, Faction, Origin and National Idea with their focus trees. Icons are referenced as icons/<name>.png."}),
      el("div", {class: "acts"}, el("button", {text: "Open folder", onclick: () => API.openFolder(r.folder)}), el("button", {class: "primary", text: "Done", onclick: () => close()}))));
  } else { browserDownload("volksgeist.json", files[0].text); toast("Downloaded volksgeist.json (icons are only written by the desktop app)."); }
}
// Export to Game: the same files, written straight into the game's Volksgeist folder
// (Content/assets/data/volksgeist, found next to the Lab or picked once), replacing volksgeist.json.
const GAME_DIR_KEY = "vgl_gamedir";
async function gameDir(pick) {
  let dir = pick ? "" : (localStorage.getItem(GAME_DIR_KEY) || "");
  if (dir && !(await API.dirExists(dir))) dir = "";
  if (!dir && !pick) dir = (await API.findGameDir(UI.filePath)) || "";
  if (!dir) dir = (await API.pickGameDir(localStorage.getItem(GAME_DIR_KEY) || "")) || "";
  if (dir) localStorage.setItem(GAME_DIR_KEY, dir);
  return dir;
}
async function doExportGame() {
  if (!API) { toast("Export to Game needs the desktop app. Use Export JSON instead.", 4000); return; }
  runValidation(); const errs = lastProbs.filter(p => p.lvl === "error");
  if (errs.length && !(await confirmBox("Export to the game with errors?", `There ${errs.length === 1 ? "is 1 error" : `are ${errs.length} errors`}. The first: ${errs[0].msg}`, "Export anyway"))) return;
  const dir = await gameDir(false); if (!dir) return;
  const files = exportFiles(P), r = await API.exportGame(files, dir);
  if (r?.error) { toast("Export to Game failed: " + r.error, 6000); return; }
  const notes = P.notes.filter(n => n.exported && n.text.trim()).length;
  toast(`Exported to the game: ${files.length} file${files.length > 1 ? "s" : ""}${notes ? `, ${notes} note${notes > 1 ? "s" : ""}` : ""} → ${dir}. In a running game: de_volksgeist_reload`, 6000);
}
async function setGameDir() {
  if (!API) return;
  const dir = await gameDir(true); if (dir) toast("Export to Game writes into " + dir, 4000);
}
function browserDownload(name, text) { const a = el("a", {href: URL.createObjectURL(new Blob([text], {type: "application/json"})), download: name}); document.body.append(a); a.click(); a.remove(); }
function browserOpen() { return new Promise(res => { const i = el("input", {type: "file", accept: ".vglab,.json"}); i.onchange = () => { const f = i.files[0]; if (!f) return res(null); f.text().then(text => res({text, path: f.name})); }; i.click(); }); }

function showHelp() {
  const rows = [["Left panel", "Your library: Origins, National Ideas, Spirits, Values and Core Factions. + adds one."], ["Idea map", "How everything leads to each other; click a box to open it"],
    ["Design sheet / Focus tree", "Origins and Ideas have both; switch at the top"], ["N or double-click", "Add a focus (in a focus tree)"], ["Drag the blue handle", "Make one focus a prerequisite of another"],
    ["P / M", "Link prerequisite / mutually exclusive by clicking two focuses"], ["Right-click a line", "Remove a link"], ["Del, Ctrl+D", "Delete / duplicate selected focuses"], ["Arrow keys", "Move selected focuses"],
    ["Ctrl+Z / Ctrl+Y", "Undo / redo"], ["Wheel, Alt-drag", "Zoom, pan"], ["F", "Fit the tree"], ["Ctrl+S / O / E", "Save / open / export JSON"], ["Ctrl+Shift+E", "Export to Game (straight into Content/assets/data/volksgeist)"],
    ["Double-click the Volksgeist map", "Add a note; toggle \"In game\" on it to export it and draw it on the game's canvas"]];
  const close = modal(el("div", {}, el("h3", {text: "Volksgeist Lab"}), el("table", {class: "keys"}, rows.map(([k, v]) => el("tr", {}, el("td", {}, el("kbd", {text: k})), el("td", {text: v})))),
    el("p", {class: "hint", style: "max-width:600px", text: "Renaming any ID updates every reference to it. Conditions and effects are built from a Volksgeist catalog; anything it doesn't cover can go in a Custom entry or a design note. Export writes volksgeist.json (schema " + SCHEMA + ") plus an icons folder."}),
    el("div", {class: "acts"}, el("button", {class: "primary", text: "Close", onclick: () => close()}))));
}

/* ---------------- toolbar & keys ---------------- */
const ACT = {new: doNew, open: doOpen, save: () => doSave(false), saveas: () => doSave(true), export: doExport, exportgame: doExportGame, gamedir: setGameDir, add: addFocus, dup: duplicateSelected, del: deleteSelected, undo, redo,
  zoomin: () => UI.view === "tree" && zoomAt(cam().zoom * 1.2), zoomout: () => UI.view === "tree" && zoomAt(cam().zoom / 1.2), fit, help: showHelp, map: () => go("map")};
document.addEventListener("click", e => { const b = e.target.closest("[data-act]"); if (b) ACT[b.dataset.act]?.(); const m = e.target.closest("[data-mode]"); if (m) setMode(m.dataset.mode); });
document.addEventListener("keydown", e => {
  const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName) && !document.activeElement.matches("input[type=checkbox]");
  const k = e.key.toLowerCase(), mod = e.ctrlKey || e.metaKey;
  if (mod && k === "s") { e.preventDefault(); doSave(e.shiftKey); return; }
  if (mod && k === "o") { e.preventDefault(); doOpen(); return; }
  if (mod && k === "e") { e.preventDefault(); e.shiftKey ? doExportGame() : doExport(); return; }
  if (mod && k === "n") { e.preventDefault(); doNew(); return; }
  if (k === "f1") { e.preventDefault(); showHelp(); return; }
  if (typing || !$("#modal").hidden) return;
  if (mod && k === "z") { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
  if (mod && k === "y") { e.preventDefault(); redo(); return; }
  if (UI.nav.kind === "vgmap" && UI.vgSel?.startsWith("note:") && (k === "delete" || k === "backspace")) {
    const n = P.notes.find(x => "note:" + x.uid === UI.vgSel); if (n) { e.preventDefault(); vgDeleteNote(n); } return;
  }
  if (UI.view !== "tree") return;
  if (mod && k === "d") { e.preventDefault(); duplicateSelected(); return; }
  if (mod && k === "a") { e.preventDefault(); UI.sel = new Set(FL().map(f => f.uid)); renderCanvas(); renderRight(); return; }
  if (k === "delete" || k === "backspace") { e.preventDefault(); deleteSelected(); return; }
  if (k === "escape") { UI.linkFrom = null; UI.linkSel = null; if (UI.mode !== "select") setMode("select"); else UI.sel.clear(); renderCanvas(); renderRight(); return; }
  if (k === "n") { e.preventDefault(); addFocus(); return; }
  if (k === "f") { fit(); return; }
  if (k === "v") { setMode("select"); return; } if (k === "p") { setMode("prereq"); return; } if (k === "m") { setMode("mutex"); return; }
  if (k === "+" || k === "=") { zoomAt(cam().zoom * 1.2); return; } if (k === "-") { zoomAt(cam().zoom / 1.2); return; }
  if (k === " ") { spaceDown = true; return; }
  const ar = {arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1]}[k];
  if (ar && UI.sel.size) { e.preventDefault(); for (const u of UI.sel) { const f = byUid(u); f.x += ar[0]; f.y = Math.max(0, f.y + ar[1]); } commit(); renderCanvas(); renderRight(); runValidation(); }
});
document.addEventListener("keyup", e => { if (e.key === " ") spaceDown = false; });
window.addEventListener("resize", () => { if (UI.view === "tree") applyView(); });
if (API) {
  API.onMenu(a => ACT[a]?.());
  API.onCloseRequest(async () => { if (await guardUnsaved()) API.confirmClose(); });
  API.onOpenPath?.(async r => { if (await guardUnsaved()) { try { loadProject(JSON.parse(r.text), r.path); } catch { toast("That file isn't a Volksgeist Lab project."); } } });
}

/* ---------------- start ---------------- */
(function start() {
  let restored = false;
  try { const a = JSON.parse(localStorage.getItem("vgl_autosave") || "null"); if (a?.project?.format === "volksgeist-lab") { P = normalize(a.project); UI.filePath = a.path || null; restored = true; } } catch {}
  if (!restored) P = normalize(starterProject());
  resetHistory(); setDirty(false); renderAll();
  toast(restored ? "Restored your last session" : "Loaded the Volksgeist v2 starter library", 3500);
})();
