"use strict";
/* Volksgeist map: the game's Volksgeist canvas (UI/VolksgeistScreen), for placing National Ideas around an Origin.
   The Origin is fixed at the centre. Dragging an Idea snaps it to the game's 150 x 130 grid and sets its layout.x / layout.y.
   Every Idea is drawn as its Integrated cluster: the size the game gives it once it's on the canvas. */
const VM = {cam: null, drag: null};
const vgHost = $("#vgmap");

function vgOrigin() { return P.origins.find(o => o.uid === UI.vgOrigin) || P.origins[0] || null; }
function vgCam() {
  if (!VM.cam) { const r = vgHost.getBoundingClientRect(); VM.cam = {zoom: 0.5, x: (r.width || 900) / 2, y: (r.height || 600) / 2}; }
  return VM.cam;
}
function vgCentre() { const r = vgHost.getBoundingClientRect(), c = vgCam(); c.x = r.width / 2; c.y = r.height / 2; vgApply(); }
function vgZoomAt(z, cx, cy) {
  const c = vgCam(), r = vgHost.getBoundingClientRect(); z = Math.min(1.6, Math.max(0.15, z));
  cx ??= r.left + r.width / 2; cy ??= r.top + r.height / 2;
  const wx = (cx - r.left - c.x) / c.zoom, wy = (cy - r.top - c.y) / c.zoom;
  c.zoom = z; c.x = cx - r.left - wx * z; c.y = cy - r.top - wy * z; vgApply();
}
function vgApply() {
  const c = vgCam(), st = $("#vgstage"); if (!st) return;
  st.style.transform = `translate(${c.x}px,${c.y}px) scale(${c.zoom})`;
  vgHost.style.backgroundSize = `${VGC.cellW * c.zoom}px ${VGC.cellH * c.zoom}px`;
  vgHost.style.backgroundPosition = `${c.x}px ${c.y}px`;
  const z = $("#vgzoom"); if (z) z.textContent = Math.round(c.zoom * 100) + "%";
}
const vgIcon = f => { const ic = f.icon && P.icons.find(i => i.id === f.icon); return ic ? ic.data : null; };
const vgAnchor = i => i.layout.anchor || derivedAnchor(P, i.id);

function renderVgMap() {
  if (!$("#vgstage")) {
    vgHost.replaceChildren(el("div", {id: "vgstage"}, el("svg", {id: "vglinks"}), el("div", {id: "vgitems"})),
      el("div", {class: "vgbar"}, el("button", {title: "Zoom out", onclick: () => vgZoomAt(vgCam().zoom / 1.2)}, "−"), el("span", {id: "vgzoom", text: "50%"}),
        el("button", {title: "Zoom in", onclick: () => vgZoomAt(vgCam().zoom * 1.2)}, "+"), el("button", {title: "Put the Origin back in the middle", onclick: vgCentre}, "Centre on Origin"),
        el("button", {title: "Add a note in the middle of the view (or double-click empty canvas)", onclick: () => { const r = vgHost.getBoundingClientRect(); vgAddNote(r.left + r.width / 2, r.top + r.height / 2); }}, "+ Note"),
        el("label", {class: "chk", title: "Hide notes that stay in the Lab"}, el("input", {type: "checkbox", id: "vglabonly", onchange: e => { VM.hideLabOnly = e.target.checked; renderVgMap(); }}), "Hide Lab-only notes")));
    // SVG made with createElement has no namespace: swap in a real one.
    const s = document.createElementNS("http://www.w3.org/2000/svg", "svg"); s.id = "vglinks"; $("#vglinks").replaceWith(s);
  }
  const origin = vgOrigin(), items = canvasItems(P, origin), nodeAt = new Map();
  const frag = document.createDocumentFragment();
  for (const it of items) {
    const o = it.obj, isO = it.kind === "origin", l = isO ? null : o.layout;
    const artH = isO ? VGC.originArt : VGC.art, splash = isO ? o.splash : l.splash;
    const sel = isO ? UI.vgSel === "origin" : UI.vgSel === o.uid;
    const cls = ["vgi", it.kind, sel ? "sel" : "", !isO && l.theme === "derelict" ? "derelict" : "", !isO && !it.placed ? "auto" : "", !isO && o.radical ? "radical" : ""].filter(Boolean).join(" ");
    const chip = isO ? el("span", {class: "vchip amber", text: "Anchored"}) : !it.placed ? el("span", {class: "vchip ghost", text: "Not placed"}) : el("span", {class: "vchip", text: `${l.x}, ${l.y}`});
    const box = el("div", {class: cls, "data-uid": isO ? "origin" : o.uid, style: `left:${it.x}px;top:${it.y}px;width:${it.w}px;height:${it.h}px`},
      el("div", {class: "art", style: `height:${artH}px`}, el("span", {class: "splash", text: splash ? splash : "no splash art"}),
        el("div", {class: "head"}, el("div", {class: "kick", text: isO ? (o.kind === "core" ? "CORE ORIGIN" : "ORIGIN") : (o.radical ? "RADICAL NATIONAL IDEA" : "NATIONAL IDEA")}),
          el("div", {class: "nm", text: nm(o)}), chip)));
    const top = isO ? VGC.originArt + 20 : VGC.art + 16;
    for (const n of nodePositions(o.focuses, it.w, top)) {
      const src = vgIcon(n.f);
      nodeAt.set(n.f.id, [it.x + n.x + VGC.node / 2, it.y + n.y, it.y + n.y + VGC.node]);
      box.append(el("div", {class: "vnode" + (src ? "" : " noicon"), title: n.f.id, style: `left:${n.x}px;top:${n.y}px`},
        src ? el("img", {src, alt: ""}) : el("span", {text: "no icon"}), el("div", {class: "vlbl", text: n.f.name || n.f.id})));
    }
    frag.append(box);
  }
  for (const n of vgNotes()) {
    if (VM.hideLabOnly && !n.exported && UI.vgSel !== "note:" + n.uid) continue;
    const sel = UI.vgSel === "note:" + n.uid;
    const toggle = el("button", {class: "vnvis", title: n.exported ? "Shown in the game: click to keep it in the Lab only" : "Lab only: click to show it in the game too",
      onclick: e => { e.stopPropagation(); n.exported = !n.exported; ch(); }}, n.exported ? "👁 In game" : "✎ Lab only");
    toggle.addEventListener("pointerdown", e => e.stopPropagation());
    const body = el("div", {class: "vntext" + (n.text.trim() ? "" : " empty"), text: n.text.trim() ? n.text : "Empty note: double-click to write"});
    frag.append(el("div", {class: "vgnote" + (n.exported ? " exported" : "") + (sel ? " sel" : ""), "data-note": n.uid,
      style: `left:${n.x}px;top:${n.y}px;width:${n.w}px;border-left-color:${n.color || "#E0A43A"}`},
      el("div", {class: "vnhead"}, el("span", {class: "vnscope", text: n.origin ? "This Origin" : "Every Origin"}), toggle), body));
  }
  $("#vgitems").replaceChildren(frag);
  if (VM.editNote) vgEditNote(VM.editNote);
  // links: prerequisites inside each tree (elbows), then each Idea's anchor focus to its cluster's header (dashed)
  const parts = [];
  for (const it of items) for (const f of it.obj.focuses) for (const g of f.prereq) for (const pid of g) {
    const a = nodeAt.get(pid), b = nodeAt.get(f.id); if (!a || !b) continue;
    const my = (a[2] + b[1]) / 2;
    parts.push(`<path class="${g.length > 1 ? "or" : ""}" d="M${a[0]},${a[2]} V${my} H${b[0]} V${b[1]}"/>`);
  }
  for (const it of items) {
    if (it.kind !== "idea") continue;
    const a = nodeAt.get(vgAnchor(it.obj)); if (!a) continue;
    const tx = Math.min(it.x + it.w, Math.max(it.x, a[0])), ty = Math.min(it.y + VGC.art, Math.max(it.y, a[2]));
    parts.push(`<path class="anchor${it.obj.layout.theme === "derelict" ? " derelict" : ""}" d="M${a[0]},${a[2]} L${tx},${ty}"/><circle cx="${tx}" cy="${ty}" r="5"/>`);
  }
  $("#vglinks").innerHTML = parts.join("");
  vgApply();
}

/* ---------------- dragging, panning, zoom ---------------- */
vgHost.addEventListener("pointerdown", e => {
  if (e.button !== 0 || e.target.closest(".vgbar") || e.target.closest(".vgnote textarea")) return;
  const c = vgCam(), noteEl = e.target.closest(".vgnote");
  if (noteEl) {
    const n = P.notes.find(x => x.uid === noteEl.dataset.note);
    if (n) { VM.drag = {type: "note", note: n, sx: e.clientX, sy: e.clientY, nx: n.x, ny: n.y, moved: false}; vgHost.setPointerCapture(e.pointerId); return; }
  }
  const box = e.target.closest(".vgi");
  const idea = box && box.dataset.uid !== "origin" ? P.ideas.find(i => i.uid === box.dataset.uid) : null;
  if (idea) {
    const it = canvasItems(P, vgOrigin()).find(x => x.obj === idea), l = idea.layout;
    VM.drag = {type: "item", idea, sx: e.clientX, sy: e.clientY, cx: l.placed ? l.x : Math.round(it.x / VGC.cellW), cy: l.placed ? l.y : Math.round(it.y / VGC.cellH), moved: false};
  } else VM.drag = {type: "pan", sx: e.clientX, sy: e.clientY, px: c.x, py: c.y, moved: false, origin: !!box};
  vgHost.setPointerCapture(e.pointerId);
});
vgHost.addEventListener("pointermove", e => {
  const d = VM.drag; if (!d) return;
  const dx = e.clientX - d.sx, dy = e.clientY - d.sy, c = vgCam();
  if (!d.moved && Math.hypot(dx, dy) < 5) return;  // the game's drag threshold
  d.moved = true;
  if (d.type === "pan") { c.x = d.px + dx; c.y = d.py + dy; vgHost.classList.add("panning"); vgApply(); return; }
  if (d.type === "note") {  // free placement, snapped to 10 dp
    const n = d.note, x = Math.round((d.nx + dx / c.zoom) / 10) * 10, y = Math.round((d.ny + dy / c.zoom) / 10) * 10;
    if (n.x !== x || n.y !== y) { n.x = x; n.y = y; UI.vgSel = "note:" + n.uid; renderVgMap(); }
    return;
  }
  const l = d.idea.layout, x = d.cx + Math.round(dx / c.zoom / VGC.cellW), y = d.cy + Math.round(dy / c.zoom / VGC.cellH);
  if (!l.placed || l.x !== x || l.y !== y) { l.placed = true; l.x = x; l.y = y; UI.vgSel = d.idea.uid; renderVgMap(); }
});
vgHost.addEventListener("pointerup", () => {
  const d = VM.drag; VM.drag = null; vgHost.classList.remove("panning"); if (!d) return;
  if ((d.type === "item" || d.type === "note") && d.moved) { commit(); runValidation(); renderRight(); return; }
  if (d.type === "note") { UI.vgSel = "note:" + d.note.uid; renderVgMap(); renderRight(); return; }
  if (!d.moved) { UI.vgSel = d.type === "item" ? d.idea.uid : d.origin ? "origin" : null; renderVgMap(); renderRight(); }
});
vgHost.addEventListener("dblclick", e => {
  if (e.target.closest(".vgbar") || e.target.closest(".vgnote textarea")) return;
  const note = e.target.closest(".vgnote"); if (note) { vgEditNote(note.dataset.note); return; }
  const box = e.target.closest(".vgi.idea"); if (box) { go("idea", box.dataset.uid, "tree"); return; }
  if (!e.target.closest(".vgi")) vgAddNote(e.clientX, e.clientY);
});

/* ---------------- notes ---------------- */
// The notes on the shown Origin's canvas: every-Origin ones and this Origin's own.
function vgNotes() { const o = vgOrigin(); return P.notes.filter(n => !n.origin || n.origin === o?.id); }
function vgAddNote(cx, cy) {
  const c = vgCam(), r = vgHost.getBoundingClientRect();
  const n = newNote(Math.round((cx - r.left - c.x) / c.zoom / 10) * 10, Math.round((cy - r.top - c.y) / c.zoom / 10) * 10);
  P.notes.push(n); UI.vgSel = "note:" + n.uid; VM.editNote = n.uid; commit(); renderVgMap(); renderRight(); runValidation();
}
// Write on a note in place: a textarea over its text; leaving it (or Ctrl+Enter / Escape) keeps the text.
function vgEditNote(uid) {
  VM.editNote = null;
  const n = P.notes.find(x => x.uid === uid), box = vgHost.querySelector(`.vgnote[data-note="${uid}"]`); if (!n || !box) return;
  const ta = el("textarea", {class: "vnedit", rows: Math.max(3, n.text.split("\n").length + 1), spellcheck: "true"}); ta.value = n.text;
  box.querySelector(".vntext").replaceWith(ta); ta.focus(); ta.select();
  ta.addEventListener("pointerdown", e => e.stopPropagation());
  ta.addEventListener("input", () => { n.text = ta.value; ta.rows = Math.max(3, ta.value.split("\n").length + 1); setDirty(true); });
  ta.addEventListener("keydown", e => { e.stopPropagation(); if (e.key === "Escape" || (e.key === "Enter" && (e.ctrlKey || e.metaKey))) { e.preventDefault(); ta.blur(); } });
  ta.addEventListener("blur", () => { n.text = ta.value; commit(); renderVgMap(); renderRight(); runValidation(); });
}
function vgDeleteNote(n) { P.notes = P.notes.filter(x => x !== n); if (UI.vgSel === "note:" + n.uid) UI.vgSel = null; commit(); renderVgMap(); renderRight(); runValidation(); toast("Note deleted"); }
function noteFields(n) {
  const vis = el("input", {type: "checkbox"}); vis.checked = n.exported; vis.addEventListener("change", () => { n.exported = vis.checked; ch(); });
  const col = el("input", {type: "color"}); col.value = /^#[0-9a-f]{6}$/i.test(n.color) ? n.color : "#E0A43A";
  col.addEventListener("input", () => { n.color = col.value; renderVgMap(); setDirty(true); }); col.addEventListener("change", () => { n.color = col.value; ch(); });
  const sw = ["#E0A43A", "#5FC8D8", "#E5732E", "#7DBE6A", "#B48EE0", "#8593A2"].map(c => el("button", {class: "swatch", title: c, style: `background:${c}`, onclick: () => { n.color = c; ch(); }}));
  const wid = el("input", {type: "number", min: 80, step: 10}); wid.value = n.w; wid.addEventListener("change", () => { const v = parseFloat(wid.value); n.w = Number.isFinite(v) ? Math.max(80, Math.round(v)) : 260; ch(); });
  const o = vgOrigin(), scope = el("select", {}, el("option", {value: "", text: "Every Origin's canvas"}),
    P.origins.map(x => el("option", {value: x.id, text: `Only ${nm(x)}'s canvas`})));
  scope.value = n.origin; scope.addEventListener("change", () => { n.origin = scope.value; if (n.origin && n.origin !== o?.id) { const t = P.origins.find(x => x.id === n.origin); if (t) UI.vgOrigin = t.uid; } ch(); });
  const text = textArea(n, "text", 6, {spellcheck: "true", placeholder: "Write anything: reminders, design intent, labels for an area of the map…"});
  text.addEventListener("input", () => renderVgMap());
  return [el("h3", {text: "Note"}),
    el("label", {class: "chk", style: "margin:8px 0"}, vis, "Show in the game (exported to volksgeist.json and drawn on the game's Volksgeist canvas)"),
    fld("Text", text),
    el("div", {class: "fld"}, el("label", {}, "Colour"), el("div", {class: "addrow"}, ...sw, col)),
    el("div", {class: "two"}, fld("Width (dp)", wid), fld("Position", el("div", {class: "hint", text: `${n.x}, ${n.y} dp from the Origin's centre`}))),
    fld("Shown on", scope),
    el("div", {class: "addrow", style: "margin-top:10px"}, el("button", {text: "Write on the canvas", onclick: () => vgEditNote(n.uid)}), el("button", {text: "Delete note", onclick: () => vgDeleteNote(n)})),
    el("p", {class: "hint", style: "margin-top:10px", text: "Drag a note to move it. Double-click a note to write on it; double-click empty canvas for a new one. Del deletes the selected note."})];
}
vgHost.addEventListener("wheel", e => { e.preventDefault(); vgZoomAt(vgCam().zoom * (e.deltaY < 0 ? 1.1 : 1 / 1.1), e.clientX, e.clientY); }, {passive: false});
window.addEventListener("resize", () => { if (UI.nav.kind === "vgmap") vgApply(); });

/* ---------------- crumb and inspector ---------------- */
function vgCrumb(c) {
  const os = el("select", {"aria-label": "Origin at the centre"}, P.origins.map(o => el("option", {value: o.uid, text: nm(o)})));
  os.value = vgOrigin()?.uid || ""; os.addEventListener("change", () => { UI.vgOrigin = os.value; renderAll(); });
  c.replaceChildren(el("span", {class: "kind", text: "Overview"}), el("h1", {text: "Volksgeist map"}),
    P.origins.length > 1 ? el("label", {class: "chk"}, "Origin ", os) : null,
    el("span", {class: "hint", text: "The game's canvas. Drag an Idea to place it; drag empty space to pan; double-click an Idea for its focus tree, or empty space for a note."}));
}
function vgInspector() {
  if (UI.vgSel?.startsWith("note:")) { const n = P.notes.find(x => "note:" + x.uid === UI.vgSel); if (n) return insp.replaceChildren(...noteFields(n)); }
  if (UI.vgSel && UI.vgSel !== "origin") {
    const i = P.ideas.find(x => x.uid === UI.vgSel);
    if (i) return insp.replaceChildren(el("h3", {text: nm(i)}), el("div", {class: "sub", text: i.id}), ...layoutFields(i),
      el("div", {class: "addrow", style: "margin-top:10px"}, el("button", {text: "Design sheet", onclick: () => go("idea", i.uid, "sheet")}), el("button", {text: "Focus tree", onclick: () => go("idea", i.uid, "tree")})));
  }
  const o = vgOrigin();
  if (UI.vgSel === "origin" && o) return insp.replaceChildren(el("h3", {text: nm(o)}), el("div", {class: "sub", text: o.id}), ...originLayoutFields(o));
  const placed = P.ideas.filter(i => i.layout.placed).length;
  insp.replaceChildren(el("h3", {text: "Volksgeist map"}),
    el("p", {class: "hint", text: `${placed} of ${P.ideas.length} National Ideas placed. Unplaced ones sit in the game's default ring around the Origin until you drag them.`}),
    el("h2", {style: "margin-top:12px", text: "How it maps to the game"}),
    el("p", {class: "hint", text: `The Origin is ${VGC.origin} × ${VGC.origin} at the centre. Ideas snap to ${VGC.cellW} × ${VGC.cellH} cells counted from it (exported as layout.x / layout.y). A dashed line runs from the focus that offers an Idea (its anchor) to its cluster. Players can still move clusters in their own save.`}),
    el("p", {class: "hint", text: "Click an Idea or the Origin to edit its layout."}),
    el("h2", {style: "margin-top:12px", text: `Notes (${P.notes.length})`}),
    el("p", {class: "hint", text: `Double-click empty canvas (or press + Note) to write a note. Notes stay in the Lab unless you mark them "In game": those are exported and drawn on the game's canvas. ${P.notes.filter(n => n.exported).length} of ${P.notes.length} will be exported.`}));
}
// The Layout fields for an Idea (the map inspector and the Idea sheet's Layout tab share them).
function layoutFields(i) {
  const l = i.layout, num = (k, attrs) => { const n = el("input", {type: "number", step: 1, ...attrs}); n.value = l[k];
    n.addEventListener("change", () => { const v = parseFloat(n.value); l[k] = Number.isFinite(v) ? Math.round(v) : 0; if (k === "x" || k === "y") l.placed = true; ch(); }); return n; };
  const derived = derivedAnchor(P, i.id), focusName = id => { for (const [, c] of containers(P)) { const f = c.focuses.find(g => g.id === id); if (f) return `${f.name} (${nm(c)})`; } return id; };
  const an = el("select", {}, el("option", {value: "", text: derived ? `Derived: ${focusName(derived)}` : "Derived: no focus offers it"}),
    containers(P).map(([, c]) => c.focuses.length ? el("optgroup", {label: nm(c)}, c.focuses.map(f => el("option", {value: f.id, text: f.name || f.id}))) : null));
  an.value = l.anchor; an.addEventListener("change", () => { l.anchor = an.value; ch(); });
  const th = el("select", {}, el("option", {value: "standard", text: "Standard (amber)"}), el("option", {value: "derelict", text: "Derelict (cyan)"}));
  th.value = l.theme || "standard"; th.addEventListener("change", () => { l.theme = th.value; ch(); });
  const fold = el("input", {type: "checkbox"}); fold.checked = l.fold !== false; fold.addEventListener("change", () => { l.fold = fold.checked; ch(); });
  return [el("h2", {style: "margin-top:4px", text: "Layout"}),
    el("div", {class: "two"}, fld("X (cells)", num("x")), fld("Y (cells)", num("y"))),
    el("p", {class: "hint", text: l.placed ? `Its top-left sits ${l.x} × ${VGC.cellW} px, ${l.y} × ${VGC.cellH} px from the Origin's centre.` : "Not placed: the game puts it in the default ring around the Origin."}),
    l.placed ? el("div", {class: "addrow"}, el("button", {text: "Back to the default ring", onclick: () => { l.placed = false; ch(); }})) : null,
    fld("Anchor", an, "The focus whose effects raise it. Derived from the first focus with \"Offer a National Idea\" unless you pick one."),
    fld("Width (cells)", num("width", {min: 0}), "0 fits the focus tree (at least 2 cells)."),
    fld("Frame theme", th),
    fld("Splash art", textIn(l, "splash", {spellcheck: "false", placeholder: "splash/open_frontier.png"}), "Shown across the top of its cluster (120 px tall). A path under the game's Content folder."),
    el("label", {class: "chk"}, fold, "Fold to its header once Fulfilled or Abandoned")];
}
function originLayoutFields(o) {
  return [el("h2", {style: "margin-top:4px", text: "Layout"}), el("p", {class: "hint", text: `Anchored at the centre of the canvas, ${VGC.origin} × ${VGC.origin}.`}),
    fld("Splash art", textIn(o, "splash", {spellcheck: "false", placeholder: "splash/origin.png"}), `Shown across the top of the Origin (${VGC.originArt} px tall). A path under the game's Content folder.`)];
}
