"use strict";
const REF_TYPES = ["value", "spirit", "idea", "origin", "faction", "slot", "focus", "branch"];
/* Block editor: edits a field {blocks: [...], raw: ""} made of catalog entries.
   ctx: {kind: "effect"|"trigger", focusIds: () => [ids], change: (structural:boolean) => void} */

function el(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === "class") e.className = v;
    else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else if (k === "text") e.textContent = v;
    else e.setAttribute(k, v === true ? "" : v);
  }
  for (const k of kids.flat()) if (k != null) e.append(k.nodeType ? k : document.createTextNode(k));
  return e;
}

function pickerSelect(kind, onPick) {
  const sel = el("select", {"aria-label": kind === "trigger" ? "Add a condition" : "Add an effect"});
  sel.append(el("option", {value: "", text: kind === "trigger" ? "+ Add a condition…" : "+ Add an effect…"}));
  const cats = {};
  for (const c of CATALOG) if (c.kind === kind) (cats[c.cat] ||= []).push(c);
  for (const [cat, list] of Object.entries(cats)) {
    const g = el("optgroup", {label: cat});
    for (const c of list) g.append(el("option", {value: c.id, text: c.label}));
    sel.append(g);
  }
  sel.append(el("optgroup", {label: "Other"}, el("option", {value: "raw", text: "Custom (free text)"})));
  sel.addEventListener("change", () => { if (sel.value) { onPick(sel.value); sel.value = ""; } });
  return sel;
}

function paramInput(pr, b, ctx) {
  const v = b.p[pr.k];
  const set = (val, structural) => { b.p[pr.k] = val; ctx.change(structural); };
  if (pr.type === "bool") {
    const i = el("input", {type: "checkbox"}); i.checked = !!v;
    i.addEventListener("change", () => set(i.checked, true));
    return el("label", {class: "bool"}, i, pr.label);
  }
  if (pr.type === "cmp") {
    const s = el("select", {"aria-label": "Comparison"});
    for (const o of [">", "<", "="]) s.append(el("option", {value: o, text: o === ">" ? "more than" : o === "<" ? "less than" : "equal to"}));
    s.value = v || ">";
    s.addEventListener("change", () => set(s.value, true));
    return el("label", {class: "cmp"}, "", s);
  }
  let input;
  if (pr.type === "state") {
    input = el("select");
    for (const o of IDEA_STATES) input.append(el("option", {value: o, text: STATE_LABEL[o]}));
    input.value = v || "integrated";
    input.addEventListener("change", () => set(input.value, true));
    return el("label", {}, pr.label, input);
  }
  if (pr.type === "select" && pr.free) {
    // A real dropdown of every option (grouped by the "Group · Label" prefix), plus "Custom key…" for anything else.
    // (A text box with a datalist only suggests entries matching what's typed, which hid most of the catalogue.)
    const opts = pr.options.map(o => Array.isArray(o) ? o : [o, o]);
    const custom = !!v && !opts.some(([k]) => k === v);
    const s = el("select");
    if (pr.opt || !v) s.append(el("option", {value: "", text: pr.opt ? "(none)" : "(pick one)"}));
    const groups = new Map();
    for (const [k, label] of opts) {
      const at = label.indexOf(" · "), g = at > 0 ? label.slice(0, at) : "", t = at > 0 ? label.slice(at + 3) : label;
      if (!groups.has(g)) groups.set(g, []);
      groups.get(g).push(el("option", {value: k, title: k, text: k.includes("_") ? `${t} — ${k}` : t}));
    }
    for (const [g, list] of groups) g ? s.append(el("optgroup", {label: g}, ...list)) : s.append(...list);
    s.append(el("option", {value: "__custom", text: "Custom key…"}));
    const txt = el("input", {type: "text", value: custom ? v : "", spellcheck: "false", placeholder: "custom_key"});
    txt.hidden = !custom;
    s.value = custom ? "__custom" : (v ?? "");
    s.addEventListener("change", () => { if (s.value === "__custom") { txt.hidden = false; txt.focus(); return; } txt.hidden = true; set(s.value, true); });
    txt.addEventListener("input", () => { b.p[pr.k] = txt.value.trim(); ctx.change(false); });
    txt.addEventListener("change", () => ctx.change(true, true));
    return el("label", {}, pr.label, el("span", {class: "freesel"}, s, txt));
  }
  if (pr.type === "select" && !pr.free) {
    input = el("select");
    for (const o of pr.options) input.append(el("option", {value: o, text: o}));
    input.value = v;
    input.addEventListener("change", () => set(input.value, true));
  } else {
    input = el("input", {type: pr.type === "number" || pr.type === "int" ? "number" : "text", step: pr.type === "int" ? "1" : "any", value: v ?? "", spellcheck: "false"});
    let listId = null, opts = null;
    if (pr.type === "select") { listId = "dl_" + pr.k + "_" + pr.options.length; opts = pr.options; }
    else if (REF_TYPES.includes(pr.type)) { listId = "dl_ref_" + pr.type; opts = ctx.opts ? ctx.opts(pr.type) : []; }
    if (listId) {
      input.setAttribute("list", listId);
      if (!document.getElementById(listId)) document.body.append(el("datalist", {id: listId}));
      document.getElementById(listId).replaceChildren(...opts.map(o => Array.isArray(o) ? el("option", {value: o[0], label: o[1]}) : el("option", {value: o})));
      input.placeholder = {value: "Value ID", spirit: "Spirit ID", idea: "Idea ID", origin: "Origin ID", faction: "Faction ID", slot: "Target", focus: "Focus ID", branch: "Branch ID"}[pr.type] || "";
    }
    input.addEventListener("input", () => { b.p[pr.k] = pr.type === "number" || pr.type === "int" ? input.value : input.value.trim(); ctx.change(false); });
    input.addEventListener("change", () => ctx.change(true, true));
  }
  return el("label", {}, pr.label, input);
}

function blockEl(b, list, i, ctx, kind) {
  const c = b.t === "raw" ? null : CAT_BY_ID[b.t];
  const move = d => { const j = i + d; if (j < 0 || j >= list.length) return; [list[i], list[j]] = [list[j], list[i]]; ctx.change(true); };
  const acts = el("span", {class: "acts"},
    el("button", {class: "ghost", title: "Move up", "aria-label": "Move up", onclick: () => move(-1)}, "↑"),
    el("button", {class: "ghost", title: "Move down", "aria-label": "Move down", onclick: () => move(1)}, "↓"),
    el("button", {class: "ghost", title: "Remove", "aria-label": "Remove", onclick: () => { list.splice(i, 1); ctx.change(true); }}, "✕"));
  if (!c && b.t !== "raw") {
    return el("div", {class: "blk raw"}, el("div", {class: "top"}, el("b", {text: `Unknown entry "${b.t}"`}), acts));
  }
  if (b.t === "raw") {
    const ta = el("textarea", {spellcheck: "true", placeholder: kind === "trigger" ? "Describe a condition the catalog doesn't cover" : "Describe an effect the catalog doesn't cover"});
    ta.value = b.code || "";
    ta.addEventListener("input", () => { b.code = ta.value; ctx.change(false); });
    ta.addEventListener("change", () => ctx.change(true, true));
    return el("div", {class: "blk raw"}, el("div", {class: "top"}, el("b", {text: "Custom"}), acts), ta);
  }
  const box = el("div", {class: "blk " + c.kind}, el("div", {class: "top"}, el("b", {text: c.label}), acts));
  if (c.params.length) box.append(el("div", {class: "params"}, c.params.map(pr => paramInput(pr, b, ctx))));
  for (const s of c.slots || []) {
    const inner = (b.s ||= {})[s.k] ||= [];
    box.append(el("div", {class: "slot"}, el("div", {class: "lab", text: s.label}), listEl(inner, s.kind, ctx)));
  }
  return box;
}

function listEl(list, kind, ctx) {
  const wrap = el("div", {class: "blocks"});
  if (!list.length) wrap.append(el("div", {class: "empty-slot", text: kind === "trigger" ? "No conditions." : "No effects yet."}));
  list.forEach((b, i) => wrap.append(blockEl(b, list, i, ctx, kind)));
  wrap.append(el("div", {class: "addrow"}, pickerSelect(kind, id => { list.push(newBlock(id)); ctx.change(true); })));
  return wrap;
}

/* Render a whole field editor into container. */
function renderField(container, field, ctx) {
  field.blocks ||= [];
  container.replaceChildren(listEl(field.blocks, ctx.kind, ctx));
  if (field.raw && field.raw.trim()) {
    const ta = el("textarea", {spellcheck: "false"}); ta.value = field.raw;
    ta.addEventListener("input", () => { field.raw = ta.value; ctx.change(false); });
    ta.addEventListener("change", () => ctx.change(true, true));
    container.append(el("div", {class: "fld", style: "margin-top:8px"}, el("div", {class: "lab", text: "Extra script"}), ta));
  }
}
