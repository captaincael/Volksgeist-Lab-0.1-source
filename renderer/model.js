"use strict";
/* Volksgeist Lab data model: constructors, normalisation, JSON export and design checks. Pure functions. */
const VG = (typeof window === "undefined" && typeof require !== "undefined") ? require("./catalog.js") : {CAT_BY_ID, blocksJSON, genBlocks, IDEA_STATES, STATE_LABEL, modTypeOf, RESOURCES};

const SCHEMA = "volksgeist-lab/2";
let _seq = 1;
const nuid = () => "u" + (_seq++).toString(36) + Math.random().toString(36).slice(2, 7);
const field = () => ({blocks: [], raw: ""});
const KIND_INFO = {
  origin: {list: "origins", label: "Origin", plural: "Origins", prefix: "origin_"},
  idea: {list: "ideas", label: "National Idea", plural: "National Ideas", prefix: "idea_"},
  spirit: {list: "spirits", label: "National Spirit", plural: "National Spirits", prefix: "spirit_"},
  value: {list: "values", label: "Value", plural: "Values", prefix: ""},
  faction: {list: "factions", label: "Core Faction", plural: "Core Factions", prefix: "faction_"},
};

function blankProject() {
  return {format: "volksgeist-lab", version: 1, name: "Volksgeist", values: [], spirits: [], factions: [], origins: [], ideas: [], icons: [], notes: [], exportDir: ""};
}
function newValue(id = "NewValue") { return {uid: nuid(), id, name: id, desc: "", color: "#8a93a6", clashes: []}; }
function newSpirit(id = "spirit_new") {
  return {uid: nuid(), id, name: "New Spirit", desc: "", effect: "", excludes: [], valuesAdd: [], valuesRemove: [], drift: "", develops: "", modifiers: field(), icon: ""};
}
function newFaction(id = "faction_new") { return {uid: nuid(), id, name: "New Faction", desc: ""}; }
function newOrigin(id = "origin_new") {
  return {uid: nuid(), id, name: "New Origin", kind: "shared", faction: "", summary: "", bonuses: "", drawbacks: "", mechanics: "", values: [], foundingSpirits: [], icon: "", splash: "", focuses: []};
}
function newIdea(id = "idea_new") {
  return {uid: nuid(), id, name: "New National Idea", desc: "", radical: false, exclusiveTo: [], icon: "",
    prereqs: [], partialThreshold: "", requires: [], slots: [], valuesAdd: [], valuesRemove: [], clashes: [],
    states: {movement: {text: "", effects: field()}, integrated: {text: "", effects: field()}, fanatical: {text: "", effects: field()}},
    fanaticalNote: "", branches: [], endings: [], focuses: [], layout: newLayout()};
}
/* Where an Idea's cluster sits on the game's Volksgeist canvas (grid cells of 150 x 130 from the Origin's centre). */
function newLayout() { return {placed: false, x: 0, y: 0, anchor: "", width: 0, splash: "", theme: "standard", fold: true}; }
/* A note on the Volksgeist map. x / y: its top-left in canvas dp from the Origin's centre. Exported (and drawn in the
   game) only when `exported` is on. origin: "" shows it on every Origin's canvas, else only on that Origin's. */
function newNote(x = 0, y = 0) { return {uid: nuid(), text: "", x, y, w: 260, color: "#E0A43A", exported: false, origin: ""}; }
function newPrereq() { return {uid: nuid(), weight: 1, defining: false, note: "", cond: field()}; }
function newEnding() { return {uid: nuid(), name: "New ending", text: "", result: "none", cond: field(), effects: field()}; }
function newFocus(id, x, y) {
  return {uid: nuid(), id, name: "New Focus", desc: "", icon: "", x, y, days: 70, branch: "", prereq: [], mutex: [],
    available: field(), bypass: field(), visible: field(), reward: field(), notes: ""};
}
const ENDING_RESULTS = {none: "No change", fulfil: "Fulfil the Idea (arc complete)", abandon: "Abandon the Idea", fanatical: "Turn Fanatical", offer: "Offer follow-up Ideas", revolution: "Revolution"};

function normalize(p) {
  const b = blankProject();
  for (const k of Object.keys(b)) if (p[k] === undefined) p[k] = b[k];
  const fill = (o, base) => { for (const [k, v] of Object.entries(base)) if (o[k] === undefined) o[k] = JSON.parse(JSON.stringify(v)); o.uid ||= nuid(); return o; };
  p.values = p.values.map(v => fill(v, newValue(v.id)));
  p.spirits = p.spirits.map(s => fill(s, newSpirit(s.id)));
  p.factions = p.factions.map(f => fill(f, newFaction(f.id)));
  p.origins = p.origins.map(o => fill(o, newOrigin(o.id)));
  p.ideas = p.ideas.map(i => {
    fill(i, newIdea(i.id));
    for (const k of ["movement", "integrated", "fanatical"]) { i.states[k] ||= {text: "", effects: field()}; i.states[k].effects ||= field(); }
    i.prereqs = i.prereqs.map(x => fill(x, newPrereq()));
    i.endings = i.endings.map(x => fill(x, newEnding()));
    i.branches = i.branches.map(x => ({uid: x.uid || nuid(), id: x.id, name: x.name || x.id, desc: x.desc || "", core: !!x.core, weights: x.weights || ""}));
    i.slots = i.slots.map(x => ({uid: x.uid || nuid(), key: x.key, kind: x.kind || "target", desc: x.desc || ""}));
    i.layout = {...newLayout(), ...(i.layout || {})};
    return i;
  });
  p.notes = (p.notes || []).map(n => fill(n, newNote()));
  for (const c of [...p.origins, ...p.ideas]) c.focuses = (c.focuses || []).map(f => fill(f, newFocus(f.id, f.x || 0, f.y || 0)));
  return p;
}

/* Containers that own a focus tree. */
const containers = p => [...p.origins.map(o => ["origin", o]), ...p.ideas.map(i => ["idea", i])];

/* ---------------- JSON export ---------------- */
function iconRef(p, icon) {
  if (!icon) return null;
  const ic = p.icons.find(i => i.id === icon);
  return ic ? `icons/${ic.file}` : icon;
}
const fieldJSON = f => { const a = VG.blocksJSON(f?.blocks || []); if (f?.raw && f.raw.trim()) a.push({type: "custom", text: f.raw}); return a; };
const nz = o => Object.fromEntries(Object.entries(o).filter(([, v]) => !(v === "" || v === null || v === undefined || (Array.isArray(v) && !v.length) || (typeof v === "object" && !Array.isArray(v) && v && !Object.keys(v).length))));
function focusJSON(p, f) {
  return nz({id: f.id, name: f.name, description: f.desc, icon: iconRef(p, f.icon), x: f.x, y: f.y, durationDays: f.days, branch: f.branch,
    prerequisites: f.prereq.filter(g => g.length), mutuallyExclusive: f.mutex, visible: fieldJSON(f.visible), available: fieldJSON(f.available),
    bypass: fieldJSON(f.bypass), effects: fieldJSON(f.reward), notes: f.notes});
}
function exportJSON(p) {
  return {
    schema: SCHEMA, name: p.name, exported: new Date().toISOString(),
    values: p.values.map(v => nz({id: v.id, name: v.name, description: v.desc, color: v.color, clashesWith: v.clashes})),
    spirits: p.spirits.map(s => nz({id: s.id, name: s.name, description: s.desc, effect: s.effect, icon: iconRef(p, s.icon), excludes: s.excludes,
      values: nz({add: s.valuesAdd, remove: s.valuesRemove}), drift: s.drift, develops: s.develops, modifiers: fieldJSON(s.modifiers)})),
    factions: p.factions.map(f => nz({id: f.id, name: f.name, description: f.desc})),
    origins: p.origins.map(o => nz({id: o.id, name: o.name, kind: o.kind, faction: o.kind === "core" ? o.faction : "", icon: iconRef(p, o.icon),
      identity: nz({summary: o.summary, bonuses: o.bonuses, drawbacks: o.drawbacks, mechanics: o.mechanics}),
      values: o.values, foundingSpirits: o.foundingSpirits, splash: o.splash, openingTree: {focuses: o.focuses.map(f => focusJSON(p, f))}})),
    ideas: p.ideas.map(i => nz({id: i.id, name: i.name, description: i.desc, icon: iconRef(p, i.icon), radical: i.radical || undefined, exclusiveTo: i.exclusiveTo,
      prerequisites: i.prereqs.map(x => nz({weight: x.weight, defining: x.defining || undefined, condition: fieldJSON(x.cond), note: x.note})),
      emergence: nz({partialThreshold: i.partialThreshold}), requires: i.requires.filter(r => r.idea),
      slots: i.slots.map(s => nz({key: s.key, kind: s.kind, description: s.desc})),
      values: nz({add: i.valuesAdd, remove: i.valuesRemove}), clashesWith: i.clashes,
      states: Object.fromEntries(["movement", "integrated", "fanatical"].map(k => [k, nz({description: i.states[k].text, effects: fieldJSON(i.states[k].effects)})])),
      fanaticalNote: i.fanaticalNote,
      branches: i.branches.map(b => nz({id: b.id, name: b.name, description: b.desc, core: b.core || undefined, weights: b.weights})),
      endings: i.endings.map(e => nz({name: e.name, description: e.text, result: e.result, condition: fieldJSON(e.cond), effects: fieldJSON(e.effects)})),
      focusTree: {focuses: i.focuses.map(f => focusJSON(p, f))}, layout: layoutJSON(p, i)})),
    notes: p.notes.filter(n => n.exported && n.text.trim()).map(n => nz({text: n.text.trim(), x: Math.round(n.x), y: Math.round(n.y), width: Math.round(n.w),
      color: n.color, origin: n.origin})),
  };
}
function layoutJSON(p, i) {
  const l = i.layout, anchor = l.anchor || derivedAnchor(p, i.id);
  return nz({anchor: anchor ? "focus:" + anchor : "", x: l.placed ? l.x : undefined, y: l.placed ? l.y : undefined, width: l.width > 0 ? l.width : undefined,
    splash: l.splash, theme: l.theme && l.theme !== "standard" ? l.theme : undefined, fold: l.fold === false ? false : undefined});
}

/* ---------------- the game's Volksgeist canvas ---------------- */
// Mirrors UI/VolksgeistScreen (VgCanvas): the Origin 600 x 600 centred on (0, 0), Ideas as clusters in 150 x 130 cells.
const VGC = {cellW: 150, cellH: 130, origin: 600, originArt: 200, art: 120, minW: 300, node: 64};
// The first focus whose effects offer the Idea (what the game anchors it to when the layout names none).
function derivedAnchor(p, ideaId) {
  const offers = list => (list || []).some(b => (b.t === "offer_idea" && b.p?.idea === ideaId) || Object.values(b.s || {}).some(offers));
  for (const [, c] of containers(p)) for (const f of c.focuses) if (offers(f.reward?.blocks)) return f.id;
  return "";
}
function treeBounds(focuses) {
  if (!focuses.length) return {minX: 0, minY: 0, cols: 0, rows: 0};
  const xs = focuses.map(f => +f.x || 0), ys = focuses.map(f => +f.y || 0), minX = Math.min(...xs), minY = Math.min(...ys);
  return {minX, minY, cols: Math.floor(Math.max(...xs) - minX) + 1, rows: Math.floor(Math.max(...ys) - minY) + 1};
}
// Every box on the canvas: {kind: "origin"|"idea", obj, x, y, w, h, placed}. Unplaced Ideas take the game's default ring.
function canvasItems(p, origin) {
  const out = [];
  if (origin) out.push({kind: "origin", obj: origin, x: -VGC.origin / 2, y: -VGC.origin / 2, w: VGC.origin, h: VGC.origin, placed: true});
  const n = Math.max(1, p.ideas.length);
  p.ideas.forEach((i, k) => {
    const b = treeBounds(i.focuses), l = i.layout || newLayout();
    const w = Math.max(VGC.minW, Math.max(+l.width || 0, b.cols) * VGC.cellW), h = VGC.art + 16 + b.rows * VGC.cellH + 8;
    let x, y;
    if (l.placed) { x = l.x * VGC.cellW; y = l.y * VGC.cellH; }
    else {
      // The game's default ring, pushed out so the box clears the Origin by at least 60 px.
      const a = -Math.PI / 2 + (k + 0.5) * 2 * Math.PI / n, ca = Math.cos(a), sa = Math.sin(a);
      const r = Math.max(1, VGC.origin / 2 + 60 + Math.abs(ca) * w / 2 + Math.abs(sa) * h / 2);
      x = ca * Math.max(800, r) - w / 2; y = sa * Math.max(640, r) - h / 2;
    }
    out.push({kind: "idea", obj: i, x, y, w, h, placed: !!l.placed});
  });
  return out;
}
// A focus's top-left inside its box: the tree centred across the box, rows from under the art.
function nodePositions(focuses, width, top) {
  const b = treeBounds(focuses), off = (width - b.cols * VGC.cellW) / 2;
  return focuses.map(f => ({f, x: off + ((+f.x || 0) - b.minX) * VGC.cellW + (VGC.cellW - VGC.node) / 2, y: top + ((+f.y || 0) - b.minY) * VGC.cellH}));
}

function exportFiles(p) {
  const files = [{path: "volksgeist.json", text: JSON.stringify(exportJSON(p), null, 2) + "\n"}];
  for (const ic of p.icons) files.push({path: `icons/${ic.file}`, dataURL: ic.data});
  return files;
}

/* ---------------- readable outline (for the preview panel) ---------------- */
function outline(p, kind, o) {
  const L = [], lst = (label, a) => { if (a && a.length) L.push(`${label}: ${a.join(", ")}`); };
  const blk = (label, f) => { const g = VG.genBlocks(f?.blocks || [], 1); if (f?.raw?.trim()) g.push("  • " + f.raw.trim()); if (g.length) { L.push(label + ":"); L.push(...g); } };
  L.push(`${o.name}  [${o.id}]`);
  if (kind === "value") { if (o.desc) L.push(o.desc); lst("Clashes with", o.clashes); }
  if (kind === "faction") { if (o.desc) L.push(o.desc); }
  if (kind === "spirit") { if (o.desc) L.push(o.desc); if (o.effect) L.push("Effect: " + o.effect); lst("Excludes", o.excludes); lst("Adds Values", o.valuesAdd); lst("Removes Values", o.valuesRemove); if (o.drift) L.push("Drift: " + o.drift); blk("Modifiers", o.modifiers); }
  if (kind === "origin") {
    L.push(o.kind === "core" ? `Core Faction Origin (${o.faction || "no faction"}), exclusive` : "Shared Origin (Custom Polities)");
    if (o.summary) L.push(o.summary); if (o.bonuses) L.push("Bonuses: " + o.bonuses); if (o.drawbacks) L.push("Drawbacks: " + o.drawbacks); if (o.mechanics) L.push("Mechanics: " + o.mechanics);
    lst("Values", o.values); lst("Founding Spirits", o.foundingSpirits); L.push(`Opening tree: ${o.focuses.length} focuses`);
  }
  if (kind === "idea") {
    if (o.radical) L.push("Radical"); lst("Exclusive to", o.exclusiveTo); if (o.desc) L.push(o.desc);
    if (o.prereqs.length) { L.push("Prerequisites:"); for (const x of o.prereqs) { const g = VG.genBlocks(x.cond.blocks, 0).join("; ") || x.note || "(empty)"; L.push(`  • [w${x.weight}${x.defining ? ", Defining Trigger" : ""}] ${g}`); } }
    if (o.requires.length) lst("Requires", o.requires.map(r => `${r.idea} (${VG.STATE_LABEL[r.state] || r.state})`));
    lst("Slots", o.slots.map(s => `${s.key} (${s.kind})`)); lst("Adds Values", o.valuesAdd); lst("Removes Values", o.valuesRemove); lst("Clashes with", o.clashes);
    for (const k of ["movement", "integrated", "fanatical"]) { if (o.states[k].text) L.push(`${VG.STATE_LABEL[k]}: ${o.states[k].text}`); blk(`${VG.STATE_LABEL[k]} effects`, o.states[k].effects); }
    lst("Branches", o.branches.map(b => b.name + (b.core ? " (core)" : "")));
    for (const e of o.endings) { L.push(`Ending "${e.name}" → ${ENDING_RESULTS[e.result] || e.result}`); blk("  when", e.cond); blk("  effects", e.effects); }
    L.push(`Focus tree: ${o.focuses.length} focuses`);
  }
  return L.join("\n");
}

/* ---------------- design checks ---------------- */
function validate(p) {
  const out = [];
  const idOk = s => /^[A-Za-z_][A-Za-z0-9_]*$/.test(s || "");
  const sets = {};
  for (const [kind, info] of Object.entries(KIND_INFO)) {
    const seen = new Map(); sets[kind] = seen;
    for (const o of p[info.list]) {
      const at = {kind, uid: o.uid};
      if (!idOk(o.id)) out.push({lvl: "error", at, msg: `${info.label} "${o.name || o.id}": ID "${o.id}" can only use letters, numbers and underscores.`});
      if (seen.has(o.id)) out.push({lvl: "error", at, msg: `Two ${info.plural} use the ID "${o.id}".`});
      seen.set(o.id, o);
    }
  }
  const has = (kind, id) => sets[kind].has(id);
  const nm = o => o.name || o.id;
  const refs = (at, label, kind, ids) => { for (const id of ids || []) if (id && !has(kind, id)) out.push({lvl: "error", at, msg: `${label} lists ${KIND_INFO[kind].label} "${id}", which doesn't exist.`}); };
  for (const v of p.values) {
    const at = {kind: "value", uid: v.uid};
    refs(at, `Value ${nm(v)}`, "value", v.clashes);
    for (const c of v.clashes) if (has("value", c) && !sets.value.get(c).clashes.includes(v.id)) out.push({lvl: "warn", at, msg: `Value ${nm(v)} clashes with ${c}, but not the other way round.`});
  }
  for (const s of p.spirits) {
    const at = {kind: "spirit", uid: s.uid};
    refs(at, `Spirit ${nm(s)}`, "spirit", s.excludes); refs(at, `Spirit ${nm(s)}`, "value", [...s.valuesAdd, ...s.valuesRemove]);
    for (const x of s.excludes) if (has("spirit", x) && !sets.spirit.get(x).excludes.includes(s.id)) out.push({lvl: "warn", at, msg: `Spirit ${nm(s)} excludes ${x}, but ${x} doesn't exclude it back.`});
    walkRefs(s.modifiers, at, `Spirit ${nm(s)}`, null);
  }
  for (const o of p.origins) {
    const at = {kind: "origin", uid: o.uid};
    refs(at, `Origin ${nm(o)}`, "value", o.values); refs(at, `Origin ${nm(o)}`, "spirit", o.foundingSpirits);
    if (o.kind === "core") { if (!o.faction) out.push({lvl: "warn", at, msg: `Origin ${nm(o)} is a Core Faction Origin but has no faction set.`}); else refs(at, `Origin ${nm(o)}`, "faction", [o.faction]); }
    if (o.values.length < 2 || o.values.length > 3) out.push({lvl: "warn", at, msg: `Origin ${nm(o)} has ${o.values.length} Values; the spec calls for 2–3.`});
    if (o.foundingSpirits.length !== 2) out.push({lvl: "warn", at, msg: `Origin ${nm(o)} has ${o.foundingSpirits.length} Founding Spirits; the spec calls for 2.`});
    const [a, b] = o.foundingSpirits.map(id => sets.spirit.get(id));
    if (a && b && (a.excludes.includes(b.id) || b.excludes.includes(a.id))) out.push({lvl: "error", at, msg: `Origin ${nm(o)}'s Founding Spirits ${a.id} and ${b.id} exclude each other.`});
  }
  for (const i of p.ideas) {
    const at = {kind: "idea", uid: i.uid};
    refs(at, `Idea ${nm(i)}`, "faction", i.exclusiveTo); refs(at, `Idea ${nm(i)}`, "value", [...i.valuesAdd, ...i.valuesRemove, ...i.clashes]);
    for (const r of i.requires) { if (!r.idea) continue; if (!has("idea", r.idea)) out.push({lvl: "error", at, msg: `Idea ${nm(i)} requires Idea "${r.idea}", which doesn't exist.`}); if (r.idea === i.id) out.push({lvl: "error", at, msg: `Idea ${nm(i)} requires itself.`}); }
    if (!i.prereqs.length && !i.requires.length) out.push({lvl: "warn", at, msg: `Idea ${nm(i)} has no prerequisites, so nothing will ever offer it.`});
    const keys = new Set(i.slots.map(s => s.key));
    for (const s of i.slots) if (!/^\w+$/.test(s.key || "")) out.push({lvl: "error", at, msg: `Idea ${nm(i)} has a slot with an invalid key "${s.key}".`});
    const lbl = `Idea ${nm(i)}`;
    i.prereqs.forEach((x, n) => walkRefs(x.cond, at, `${lbl} › prerequisite ${n + 1}`, keys, i));
    for (const k of ["movement", "integrated", "fanatical"]) walkRefs(i.states[k].effects, at, `${lbl} › ${VG.STATE_LABEL[k]} effects`, keys, i);
    for (const e of i.endings) { walkRefs(e.cond, at, `${lbl} › ending ${e.name}`, keys, i); walkRefs(e.effects, at, `${lbl} › ending ${e.name}`, keys, i); }
    const bids = new Set();
    for (const b of i.branches) { if (!/^\w+$/.test(b.id || "")) out.push({lvl: "error", at, msg: `${lbl} has a branch with an invalid ID "${b.id}".`}); if (bids.has(b.id)) out.push({lvl: "error", at, msg: `${lbl} has two branches called "${b.id}".`}); bids.add(b.id); }
    for (const f of i.focuses) if (f.branch && !bids.has(f.branch)) out.push({lvl: "warn", at: {...at, focus: f.uid}, msg: `${lbl} › focus ${f.name || f.id} belongs to branch "${f.branch}", which isn't defined.`});
  }
  // requirement loops between Ideas
  const state = new Map();
  const dfs = id => { state.set(id, 1); const i = sets.idea.get(id); for (const r of i?.requires || []) { if (!sets.idea.has(r.idea)) continue; if (state.get(r.idea) === 1) { out.push({lvl: "error", at: {kind: "idea", uid: i.uid}, msg: `Ideas require each other in a loop around ${nm(i)}.`}); continue; } if (!state.get(r.idea)) dfs(r.idea); } state.set(id, 2); };
  for (const id of sets.idea.keys()) if (!state.get(id)) dfs(id);
  // focus trees
  for (const [kind, c] of containers(p)) focusChecks(p, kind, c, out, walkRefs);
  // the Volksgeist canvas: clusters that overlap (around the first Origin), and anchors that name no focus
  const items = canvasItems(p, p.origins[0]), allFocus = new Set(containers(p).flatMap(([, c]) => c.focuses.map(f => f.id)));
  for (let a = 0; a < items.length; a++) for (let b = a + 1; b < items.length; b++) {
    const A = items[a], B = items[b];
    if (A.x < B.x + B.w && B.x < A.x + A.w && A.y < B.y + B.h && B.y < A.y + A.h) {
      const idea = B.kind === "idea" ? B : A;
      out.push({lvl: "warn", at: {kind: "idea", uid: idea.obj.uid, map: true}, msg: `Volksgeist map: ${nm(A.obj)} and ${nm(B.obj)} overlap. Drag one on the Volksgeist map.`});
    }
  }
  for (const i of p.ideas) if (i.layout?.anchor && !allFocus.has(i.layout.anchor)) out.push({lvl: "warn", at: {kind: "idea", uid: i.uid, map: true}, msg: `Idea ${nm(i)}'s layout anchor "${i.layout.anchor}" isn't a focus.`});
  for (const n of p.notes) {
    const at = {map: true, uid: "note:" + n.uid}, first = n.text.trim().split("\n")[0].slice(0, 30) || "(empty)";
    if (n.origin && !has("origin", n.origin)) out.push({lvl: "warn", at, msg: `Volksgeist map: note "${first}" belongs to Origin "${n.origin}", which doesn't exist.`});
    if (n.exported && !n.text.trim()) out.push({lvl: "warn", at, msg: "Volksgeist map: an empty note is marked to show in the game (it won't be exported)."});
  }
  return out;

  function walkRefs(fld, at, label, slotKeys, idea) {
    const walk = list => { for (const b of list || []) {
      const c = VG.CAT_BY_ID[b.t];
      if (c) for (const pr of c.params) {
        const v = b.p?.[pr.k];
        const blank = !String(v ?? "").trim();
        if (["value", "spirit", "idea", "origin", "faction"].includes(pr.type)) {
          if (blank) {
            const needed = !pr.opt || (c.id === "alignment" && pr.k === "value" && b.p.scope === "colonies with Value");
            if (needed) out.push({lvl: "error", at, msg: `${label}: "${c.label}" has no ${pr.label.replace(/\s*\(.*\)$/, "").toLowerCase()} picked.`});
          }
          else if (!has(pr.type, v)) out.push({lvl: "error", at, msg: `${label}: "${c.label}" points to ${KIND_INFO[pr.type].label} "${v}", which doesn't exist.`});
        } else if (pr.type === "slot" && !blank && v !== "anyone" && slotKeys && !slotKeys.has(v) && /^[A-Z]/.test(v) && !/\s/.test(v)) {
          out.push({lvl: "warn", at, msg: `${label}: "${c.label}" uses slot "${v}", which this Idea doesn't define. Add it under Slots, or ignore this if it's an empire name.`});
        } else if (pr.type === "branch" && idea && !blank && !idea.branches.some(b => b.id === v)) {
          out.push({lvl: "error", at, msg: `${label}: branch "${v}" isn't defined on ${nm(idea)}.`});
        } else if (c.id === "modifier" && pr.k === "stat") {
          const t = VG.modTypeOf(v);
          if (blank) out.push({lvl: "error", at, msg: `${label}: a modifier has no type picked.`});
          else if (t.custom && !/^[a-z0-9_]*(\$Resource\$[a-z0-9_]*)?$/.test(t.key)) out.push({lvl: "warn", at, msg: `${label}: modifier key "${t.key}" should be lowercase snake_case (letters, digits, _ and $Resource$).`});
          else if (t.custom) out.push({lvl: "info", at, msg: `${label}: "${t.key}" isn't in the modifier catalogue; the game carries it by name until something reads it.`});
          if (!blank && t.key.includes("$Resource$") && !String(b.p.resource || "").trim()) out.push({lvl: "error", at, msg: `${label}: modifier "${t.label}" has no resource picked.`});
        } else if (pr.type === "text" && blank && (c.id === "note" || c.id === "condition_note")) {
          out.push({lvl: "warn", at, msg: `${label}: an empty design note.`});
        }
      }
      for (const k in b.s || {}) walk(b.s[k]);
    } };
    walk(fld?.blocks);
  }
}
function focusChecks(p, kind, c, out, walkRefs) {
  const ids = new Map(), pos = new Map(), lbl = `${KIND_INFO[kind].label} ${c.name || c.id}`;
  const keys = kind === "idea" ? new Set(c.slots.map(s => s.key)) : null;
  for (const f of c.focuses) {
    const at = {kind, uid: c.uid, focus: f.uid};
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(f.id)) out.push({lvl: "error", at, msg: `${lbl} › focus ID "${f.id}" can only use letters, numbers and underscores.`});
    if (ids.has(f.id)) out.push({lvl: "error", at, msg: `${lbl} has two focuses with the ID "${f.id}".`});
    ids.set(f.id, f);
    const k = f.x + "," + f.y; if (pos.has(k)) out.push({lvl: "warn", at, msg: `${lbl} › "${f.name}" sits on top of "${pos.get(k).name}".`}); pos.set(k, f);
  }
  const bare = c.focuses.filter(f => !f.icon);  // one warning a tree: the game draws a placeholder glyph
  if (bare.length) out.push({lvl: "warn", at: {kind, uid: c.uid, focus: bare[0].uid}, msg: `${lbl}: ${bare.length === 1 ? "1 focus has" : `${bare.length} focuses have`} no icon (${bare.slice(0, 4).map(f => f.name || f.id).join(", ")}${bare.length > 4 ? ", …" : ""}).`});
  for (const f of c.focuses) {
    const at = {kind, uid: c.uid, focus: f.uid}, fl = `${lbl} › ${f.name || f.id}`;
    for (const g of f.prereq) for (const q of g) { if (!ids.has(q)) out.push({lvl: "error", at, msg: `${fl} needs focus "${q}", which isn't in this tree.`}); else if (ids.get(q).y >= f.y) out.push({lvl: "warn", at, msg: `${fl} isn't below its prerequisite "${ids.get(q).name}".`}); }
    for (const m of f.mutex) { if (!ids.has(m)) out.push({lvl: "error", at, msg: `${fl} excludes focus "${m}", which isn't in this tree.`}); else if (!ids.get(m).mutex.includes(f.id)) out.push({lvl: "warn", at, msg: `${fl} excludes "${m}", but not the other way round.`}); }
    for (const k2 of ["visible", "available", "bypass", "reward"]) walkRefs(f[k2], at, fl, keys, kind === "idea" ? c : null);
  }
  const st = new Map();
  const dfs = id => { st.set(id, 1); for (const g of ids.get(id).prereq) for (const q of g) { if (!ids.has(q)) continue; if (st.get(q) === 1) { out.push({lvl: "error", at: {kind, uid: c.uid, focus: ids.get(id).uid}, msg: `${lbl}: focus prerequisites loop around "${ids.get(id).name}".`}); continue; } if (!st.get(q)) dfs(q); } st.set(id, 2); };
  for (const id of ids.keys()) if (!st.get(id)) dfs(id);
}

if (typeof module !== "undefined") module.exports = {SCHEMA, VGC, KIND_INFO, newLayout, derivedAnchor, canvasItems, nodePositions, treeBounds, ENDING_RESULTS, blankProject, newValue, newSpirit, newFaction, newOrigin, newIdea, newPrereq, newEnding, newFocus, newNote, normalize, exportJSON, exportFiles, outline, validate, containers, nuid};
