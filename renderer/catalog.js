"use strict";
/* Volksgeist Lab catalog of effects and conditions.
   Entry: id, kind ("effect" | "trigger"), cat, label, params [{k, label, type, def, options, free}],
   gen(p) -> readable line, or slots [{k, label, kind}] + open(p) -> readable heading.
   Param types: number, int, text, cmp, bool, select, years, and reference types that pick from the
   project: value, spirit, idea, origin, faction, slot, focus, branch, state. */

const IDEA_STATES = ["latent", "movement", "integrated", "fanatical", "fulfilled", "abandoned"];
const STATE_LABEL = {latent: "Latent", movement: "Movement", integrated: "Integrated (Normal)", fanatical: "Fanatical", fulfilled: "Fulfilled", abandoned: "Abandoned"};
const COLONY_SCOPES = ["all colonies", "aligned colonies", "dissident colonies", "colonies with Value", "colonies clashing with this Idea", "conquered colonies", "new colonies"];
/* Modifiers v2 (rev 4): the same catalogue as the Research Designer. A Volksgeist effect is a Society source.
   kind: pct ("amount" is a percent: 10 = +10%), flat (+2), bool (1 = granted), scaled (per unit of ScaleBy).
   live: the game evaluates it today; the rest are carried by key until their systems read them. */
const RES = "$Resource$";
const MOD_TYPES = [
  {key: "global_$Resource$_output", label: "Resource output", group: "Economy", live: true, building: true},
  {key: "global_$Resource$_demand", label: "Operating cost: resource input", group: "Economy", color: "bad", live: true, building: true},
  {key: "global_upkeep_cost", label: "Operating cost: credit upkeep", group: "Economy", color: "bad", live: true, building: true},
  {key: "global_assembly_throughput", label: "Assembly throughput", group: "Economy"},
  {key: "global_build_speed", label: "Build speed", group: "Colony"},
  {key: "global_pai_growth", label: "PAI growth", group: "Colony"},
  {key: "global_growth_ceiling", label: "Growth ceiling", group: "Colony"},
  {key: "global_labour_points", label: "Labour points", group: "Colony"},
  {key: "global_building_cost", label: "Building cost", group: "Economy", color: "bad"},
  {key: "global_stockpile_capacity", label: "Stockpile capacity", group: "Economy"},
  {key: "global_$Resource$_extraction_speed", label: "Deposit extraction speed", group: "Economy"},
  {key: "can_extract_$Resource$", label: "Can extract resource", group: "Economy", kind: "bool"},
  {key: "ban_exports_of_$Resource$", label: "Ban exports of resource", group: "Economy", kind: "bool", color: "neutral"},
  {key: "ban_imports_of_$Resource$", label: "Ban imports of resource", group: "Economy", kind: "bool", color: "neutral"},
  {key: "global_stability", label: "Stability", group: "Colony", kind: "flat"},
  {key: "global_stability_modifier", label: "Stability %", group: "Colony"},
  {key: "global_influence", label: "Influence", group: "Colony", kind: "flat"},
  {key: "global_influence_scaled", label: "Influence per PAI level", group: "Colony", kind: "scaled"},
  {key: "global_unrest", label: "Unrest", group: "Colony", kind: "flat", color: "bad"},
  {key: "global_research_speed", label: "Research speed", group: "Research"},
  {key: "global_research_points", label: "Research points", group: "Research", kind: "flat"},
  {key: "global_research_ceiling", label: "Research ceiling", group: "Research", kind: "flat"},
  {key: "global_reverse_engineering_speed", label: "Reverse engineering speed", group: "Research"},
  {key: "global_tech_cost", label: "Tech cost", group: "Research", color: "bad"},
  {key: "global_claim_range", label: "Claim range", group: "Territory", kind: "flat"},
  {key: "global_claim_cost", label: "Claim cost", group: "Territory", color: "bad"},
  {key: "global_political_influence_modifier", label: "Political influence %", group: "Territory"},
  {key: "global_integration_speed", label: "Colony integration speed", group: "Territory"},
  {key: "global_colony_ship_cost", label: "Colony ship cost", group: "Territory", color: "bad"},
  {key: "global_immigration", label: "Immigration", group: "Colony"},
  {key: "allow_colony_charter", label: "Allow colony charters", group: "Territory", kind: "bool"},
  {key: "fleet_top_speed", label: "Fleet top speed", group: "Ships"},
  {key: "fleet_maintenance_cost", label: "Fleet maintenance cost", group: "Ships", color: "bad"},
  {key: "global_fuel_per_light_year", label: "Fuel per light year", group: "Ships", color: "bad"},
  {key: "global_ship_build_speed", label: "Ship build speed", group: "Ships"},
  {key: "ship_hull_integrity", label: "Hull integrity", group: "Ships"},
  {key: "ship_armor_rating", label: "Armor rating", group: "Ships"},
  {key: "ship_flux_capacity", label: "Flux capacity", group: "Ships"},
  {key: "ship_flux_dissipation", label: "Flux dissipation", group: "Ships"},
  {key: "ship_cargo_capacity", label: "Cargo capacity", group: "Ships"},
  {key: "ship_recovery_rate", label: "Recovery rate", group: "Ships"},
  {key: "allow_orbital_shipyard", label: "Allow orbital shipyards", group: "Ships", kind: "bool"},
  {key: "max_shipyard_level", label: "Max shipyard level", group: "Ships", kind: "flat"},
  {key: "army_strength_damage", label: "Army strength damage", group: "Army"},
  {key: "army_organization_damage", label: "Army organization damage", group: "Army"},
  {key: "army_maintenance_cost", label: "Army maintenance cost", group: "Army", color: "bad"},
  {key: "global_envoy_slots", label: "Envoy slots", group: "Diplomacy", kind: "flat"},
  {key: "allowed_alliance", label: "Allow alliances", group: "Diplomacy", kind: "bool"},
  {key: "minister_slots", label: "Minister slots", group: "Government", kind: "flat"},
  // The Volksgeist draft's own stats: carried by name ("volksgeist_<stat>") until a system reads them. upkeep is live.
  ...[["industry", "Industry"], ["research", "Research"], ["pop_growth", "Population growth"], ["trade_income", "Trade income"],
    ["influence", "Influence"], ["stability", "Stability"], ["combat_vs_target", "Combat vs the Target"],
    ["production_vs_target", "Production vs the Target"], ["colony_ship_cost", "Colony ship cost", "bad"], ["fortification", "Fortification"],
    ["salvage_efficiency", "Salvage efficiency"], ["immigration", "Immigration"], ["upkeep", "Building upkeep (= global_upkeep_cost)", "bad", true],
    ["war_exhaustion_gain", "War exhaustion gain", "bad"]].map(([key, label, color, live]) => ({key, label, group: "Volksgeist draft", color, live, legacy: true})),
].map(t => Object.assign({kind: "pct", color: "good", live: false}, Object.fromEntries(Object.entries(t).filter(([, v]) => v !== undefined))));
const MOD_BY_KEY = Object.fromEntries(MOD_TYPES.map(t => [t.key, t]));
const STATS = MOD_TYPES.map(t => [t.key, `${t.group} · ${t.label}${t.live ? "" : " (carried)"}`]);
// A modifier's catalogue entry, or for a custom key a guess from its name (EU5 conventions).
function modTypeOf(key) {
  const k = String(key || "").trim();
  return MOD_BY_KEY[k] || {key: k, label: k || "modifier", group: "Custom", custom: true, live: false,
    kind: /^(allow|allowed|can|ban|enable|disallow)_|_blocked$|_allowed$/.test(k) ? "bool" : /_scaled$/.test(k) ? "scaled" : /_slots$|^max_/.test(k) ? "flat" : "pct",
    color: /_cost$|_cost_modifier$|_unrest$|^ban_/.test(k) ? "bad" : "good"};
}
// The game's resources (data/Colony_Management/Resources/DA_Resource_<Name>.hbdata); a full asset path works too.
const RESOURCES = [["Food", "Food"], ["Ore", "Ore"], ["RareOre", "Rare Ore"], ["Gases", "Gases"], ["Organics", "Organics"], ["Fuel", "Fuel"],
  ["DomesticGoods", "Domestic Goods"], ["LuxuryGoods", "Luxury Goods"], ["HeavyMachinery", "Heavy Machinery"],
  ["RecreationalDrugs", "Recreational Drugs"], ["ConcordianEraElectronics", "Concordian-Era Electronics"]];
// TargetBuilding: a building category, or one building's asset path.
const BUILDING_CATEGORIES = [["Food", "Farming (Food)"], ["Mining", "Mining"], ["Industry", "Industry"], ["Military", "Military"], ["Civic", "Civic"], ["Spaceport", "Spaceport"]];
const resName = r => { const s = String(r || "").split("/").pop().replace(/\.hbdata$/i, "").replace(/^DA_Resource_/i, ""); const f = RESOURCES.find(x => x[0].toLowerCase() === s.toLowerCase()); return f ? f[1] : s; };
function modLine(p) {
  const t = modTypeOf(p.stat);
  const rn = p.resource ? resName(p.resource) : "?";
  const what = !t.key.includes(RES) ? t.label : /resource/i.test(t.label) ? t.label.replace(/resource/i, rn) : `${t.label} (${rn})`;
  const amt = t.kind === "bool" ? (+p.amount ? "yes" : "no") : `${sign(p.amount)}${t.kind === "pct" ? "%" : ""}${t.kind === "scaled" ? " each" : ""}`;
  return `${what} ${amt}${p.building ? ` (${p.building} buildings)` : ""}${+p.years ? ` for ${p.years} years` : ""}`;
}
const WAR_KINDS = ["normal", "existential (total victory or defeat)", "reclamation", "punitive"];
const sign = v => { const n = parseFloat(v); return isFinite(n) ? (n > 0 ? "+" + n : String(n)) : String(v); };
const fmtNum = v => { const n = parseFloat(v); return isFinite(n) ? String(+n.toFixed(4)) : String(v ?? ""); };
const cmpTxt = c => c === "<" ? "below" : c === "=" ? "exactly" : "above";
const cmpLine = (what, p, unit = "") => `${what} ${cmpTxt(p.cmp)} ${fmtNum(p.value)}${unit}`;
const ref = v => v ? String(v) : "?";
const within = p => p.years ? ` in the last ${fmtNum(p.years)} years` : "";
const vs = p => p.who && p.who !== "anyone" ? ` against ${p.who}` : "";

const CATALOG = [
  /* ---------------- effects ---------------- */
  // Volksgeist
  {id: "add_spirit", kind: "effect", cat: "Volksgeist", label: "Add National Spirit", params: [{k: "spirit", label: "Spirit", type: "spirit", def: ""}], gen: p => `Add Spirit ${ref(p.spirit)}`},
  {id: "remove_spirit", kind: "effect", cat: "Volksgeist", label: "Remove National Spirit", params: [{k: "spirit", label: "Spirit", type: "spirit", def: ""}], gen: p => `Remove Spirit ${ref(p.spirit)}`},
  {id: "add_value", kind: "effect", cat: "Volksgeist", label: "Add Value", params: [{k: "value", label: "Value", type: "value", def: ""}], gen: p => `Add Value ${ref(p.value)}`},
  {id: "remove_value", kind: "effect", cat: "Volksgeist", label: "Remove Value", params: [{k: "value", label: "Value", type: "value", def: ""}], gen: p => `Remove Value ${ref(p.value)}`},
  {id: "offer_idea", kind: "effect", cat: "Volksgeist", label: "Offer a National Idea", params: [{k: "idea", label: "Idea", type: "idea", def: ""}, {k: "as", label: "Offered as", type: "select", options: ["decision", "movement"], def: "decision"}],
    gen: p => `Offer Idea ${ref(p.idea)} as a ${p.as || "decision"}`},
  {id: "integrate_idea", kind: "effect", cat: "Volksgeist", label: "Integrate a National Idea (event)", params: [{k: "idea", label: "Idea", type: "idea", def: ""}, {k: "state", label: "As", type: "select", options: ["integrated", "fanatical"], def: "integrated"}],
    gen: p => `Integrate Idea ${ref(p.idea)} as ${STATE_LABEL[p.state] || p.state} (ignores the cooldown)`},
  {id: "set_idea_state", kind: "effect", cat: "Volksgeist", label: "Set an Idea's state", params: [{k: "idea", label: "Idea (blank = this one)", type: "idea", def: "", opt: true}, {k: "state", label: "State", type: "state", def: "fanatical"}],
    gen: p => `Set ${p.idea || "this Idea"} to ${STATE_LABEL[p.state] || p.state}`},
  {id: "fanatical_chance", kind: "effect", cat: "Volksgeist", label: "Change chance of turning Fanatical", params: [{k: "idea", label: "Idea (blank = this one)", type: "idea", def: "", opt: true}, {k: "amount", label: "Change (%)", type: "number", def: 25}],
    gen: p => `${p.idea || "This Idea"}: ${sign(p.amount)}% chance to turn Fanatical at the next escalation point`},
  {id: "unlock_branch", kind: "effect", cat: "Volksgeist", label: "Unlock a focus branch", params: [{k: "branch", label: "Branch", type: "branch", def: ""}], gen: p => `Unlock branch ${ref(p.branch)}`},
  {id: "add_tension", kind: "effect", cat: "Volksgeist", label: "Change internal Tension", params: [{k: "amount", label: "Change", type: "number", def: 5}], gen: p => `Tension ${sign(p.amount)}`},
  {id: "revolution", kind: "effect", cat: "Volksgeist", label: "Trigger a Revolution", params: [{k: "idea", label: "Rallies around (Idea, optional)", type: "idea", def: "", opt: true}],
    gen: p => `Revolution: civil war between Loyalists and Revolutionaries${p.idea ? ` rallying around ${p.idea}` : ""}`},
  // Colonies
  {id: "alignment", kind: "effect", cat: "Colonies", label: "Change colony Alignment", params: [{k: "amount", label: "Change", type: "number", def: 5}, {k: "scope", label: "In", type: "select", options: COLONY_SCOPES, def: "all colonies"}, {k: "value", label: "Value (if 'with Value')", type: "value", def: "", opt: true}],
    gen: p => `Alignment ${sign(p.amount)} in ${p.scope === "colonies with Value" ? `colonies with Value ${ref(p.value)}` : p.scope}`},
  {id: "alignment_drift", kind: "effect", cat: "Colonies", label: "Alignment drift over time", params: [{k: "amount", label: "Per year", type: "number", def: 1}, {k: "scope", label: "In", type: "select", options: COLONY_SCOPES, def: "all colonies"}, {k: "years", label: "For (years, 0 = while active)", type: "int", def: 0}],
    gen: p => `Alignment ${sign(p.amount)} per year in ${p.scope}${+p.years ? ` for ${p.years} years` : " while active"}`},
  {id: "fracture_check", kind: "effect", cat: "Colonies", label: "Force a fracture check", params: [{k: "scope", label: "In", type: "select", options: COLONY_SCOPES, def: "colonies clashing with this Idea"}], gen: p => `Fracture check in ${p.scope}`},
  {id: "spawn_movement", kind: "effect", cat: "Colonies", label: "Spawn a Separatist Movement", params: [{k: "scope", label: "In", type: "select", options: COLONY_SCOPES, def: "dissident colonies"}], gen: p => `Separatist Movement rises in ${p.scope}`},
  // Polity
  {id: "stability", kind: "effect", cat: "Polity", label: "Change Stability", params: [{k: "amount", label: "Change", type: "number", def: -10}], gen: p => `Stability ${sign(p.amount)}`},
  {id: "war_exhaustion", kind: "effect", cat: "Polity", label: "Change War Exhaustion", params: [{k: "amount", label: "Change", type: "number", def: -10}], gen: p => `War Exhaustion ${sign(p.amount)}`},
  {id: "modifier", kind: "effect", cat: "Polity", label: "Add a modifier", params: [{k: "stat", label: "Modifier", type: "select", options: STATS, def: "global_$Resource$_output", free: true},
      {k: "resource", label: "Resource (for $Resource$ types)", type: "select", options: RESOURCES, def: "", free: true, opt: true},
      {k: "building", label: "Only buildings (category, optional)", type: "select", options: BUILDING_CATEGORIES, def: "", free: true, opt: true},
      {k: "amount", label: "Amount (% for percent types, 1 = yes)", type: "number", def: 10}, {k: "years", label: "Years (0 = permanent)", type: "int", def: 0}],
    gen: modLine},
  {id: "resource", kind: "effect", cat: "Polity", label: "Gain or lose a resource", params: [{k: "resource", label: "Resource", type: "text", def: "alloys"}, {k: "amount", label: "Amount", type: "number", def: 100}],
    gen: p => `${sign(p.amount)} ${p.resource}`},
  {id: "unlock_tech", kind: "effect", cat: "Polity", label: "Unlock or boost a technology", params: [{k: "tech", label: "Technology", type: "text", def: ""}, {k: "mode", label: "", type: "select", options: ["unlock", "research boost"], def: "unlock"}],
    gen: p => `${p.mode === "research boost" ? "Research boost for" : "Unlock"} ${ref(p.tech)}`},
  // War & diplomacy
  {id: "declare_war", kind: "effect", cat: "War & diplomacy", label: "Go to war", params: [{k: "who", label: "Against (slot or empire)", type: "slot", def: "Target"}, {k: "war", label: "Kind of war", type: "select", options: WAR_KINDS, def: "normal"}],
    gen: p => `War against ${ref(p.who)} (${p.war})`},
  {id: "claim", kind: "effect", cat: "War & diplomacy", label: "Gain claims", params: [{k: "who", label: "On (slot or empire)", type: "slot", def: "Target"}, {k: "what", label: "Claim on", type: "text", def: "lost worlds"}],
    gen: p => `Claims on ${p.what} of ${ref(p.who)}`},
  {id: "opinion", kind: "effect", cat: "War & diplomacy", label: "Change opinion", params: [{k: "who", label: "Of (slot or empire)", type: "slot", def: "Target"}, {k: "amount", label: "Change", type: "number", def: -50}],
    gen: p => `Opinion of ${ref(p.who)} ${sign(p.amount)}`},
  // Events & notes
  {id: "event", kind: "effect", cat: "Events & notes", label: "Fire an event", params: [{k: "name", label: "Event", type: "text", def: "Vengeance Fulfilled"}, {k: "days", label: "Delay (days)", type: "int", def: 0}],
    gen: p => `Event "${p.name}"${+p.days ? ` after ${p.days} days` : ""}`},
  {id: "set_flag", kind: "effect", cat: "Events & notes", label: "Set a flag", params: [{k: "flag", label: "Flag", type: "text", def: ""}], gen: p => `Set flag ${ref(p.flag)}`},
  {id: "clear_flag", kind: "effect", cat: "Events & notes", label: "Clear a flag", params: [{k: "flag", label: "Flag", type: "text", def: ""}], gen: p => `Clear flag ${ref(p.flag)}`},
  {id: "note", kind: "effect", cat: "Events & notes", label: "Design note (free text)", params: [{k: "text", label: "Describe the effect", type: "text", def: ""}], gen: p => p.text || "(note)"},
  // Logic & scopes
  {id: "if", kind: "effect", cat: "Logic", label: "If…", params: [], slots: [{k: "limit", label: "Only if", kind: "trigger"}, {k: "then", label: "Then", kind: "effect"}, {k: "else", label: "Otherwise", kind: "effect"}], open: () => "If"},
  {id: "chance", kind: "effect", cat: "Logic", label: "With a chance…", params: [{k: "percent", label: "Chance (%)", type: "number", def: 50}], slots: [{k: "then", label: "Then", kind: "effect"}], open: p => `With ${fmtNum(p.percent)}% chance`},
  {id: "choice", kind: "effect", cat: "Logic", label: "Player choice (event options)", params: [{k: "a", label: "Option A", type: "text", def: "Accept"}, {k: "b", label: "Option B", type: "text", def: "Refuse"}],
    slots: [{k: "optA", label: "Option A", kind: "effect"}, {k: "optB", label: "Option B", kind: "effect"}], open: p => `Choice: "${p.a}" or "${p.b}"`},
  {id: "every_colony", kind: "effect", cat: "Logic", label: "Every colony…", params: [], slots: [{k: "limit", label: "Only colonies where", kind: "trigger"}, {k: "then", label: "Do", kind: "effect"}], open: () => "Every colony"},
  {id: "for_slot", kind: "effect", cat: "Logic", label: "For the Target / slot…", params: [{k: "who", label: "Slot", type: "slot", def: "Target"}], slots: [{k: "then", label: "Do", kind: "effect"}], open: p => `For ${ref(p.who)}`},

  /* ---------------- conditions ---------------- */
  // Volksgeist
  {id: "has_value", kind: "trigger", cat: "Volksgeist", label: "Has Value", params: [{k: "value", label: "Value", type: "value", def: ""}], gen: p => `Has Value ${ref(p.value)}`},
  {id: "has_spirit", kind: "trigger", cat: "Volksgeist", label: "Has National Spirit", params: [{k: "spirit", label: "Spirit", type: "spirit", def: ""}], gen: p => `Has Spirit ${ref(p.spirit)}`},
  {id: "idea_state", kind: "trigger", cat: "Volksgeist", label: "Idea is in a state", params: [{k: "idea", label: "Idea", type: "idea", def: ""}, {k: "state", label: "State", type: "state", def: "integrated"}],
    gen: p => `${ref(p.idea)} is ${STATE_LABEL[p.state] || p.state}`},
  {id: "years_since_state", kind: "trigger", cat: "Volksgeist", label: "Years since an Idea changed state", params: [{k: "idea", label: "Idea", type: "idea", def: ""}, {k: "state", label: "Became", type: "state", def: "fanatical"}, {k: "cmp", label: "", type: "cmp", def: ">"}, {k: "value", label: "Years", type: "number", def: 20}],
    gen: p => `${cmpLine(`Years since ${ref(p.idea)} became ${STATE_LABEL[p.state] || p.state}`, p)}`},
  {id: "origin_is", kind: "trigger", cat: "Volksgeist", label: "Origin is", params: [{k: "origin", label: "Origin", type: "origin", def: ""}], gen: p => `Origin is ${ref(p.origin)}`},
  {id: "faction_is", kind: "trigger", cat: "Volksgeist", label: "Core Faction is", params: [{k: "faction", label: "Faction", type: "faction", def: ""}], gen: p => `Core Faction is ${ref(p.faction)}`},
  {id: "tension", kind: "trigger", cat: "Volksgeist", label: "Internal Tension", params: [{k: "cmp", label: "", type: "cmp", def: ">"}, {k: "value", label: "Value", type: "number", def: 50}], gen: p => cmpLine("Tension", p)},
  {id: "ideas_count", kind: "trigger", cat: "Volksgeist", label: "Number of integrated Ideas", params: [{k: "cmp", label: "", type: "cmp", def: ">"}, {k: "value", label: "Count", type: "int", def: 3}], gen: p => cmpLine("Integrated Ideas", p)},
  // Colonies
  {id: "avg_alignment", kind: "trigger", cat: "Colonies", label: "Average Alignment", params: [{k: "cmp", label: "", type: "cmp", def: ">"}, {k: "value", label: "Value (0–100)", type: "number", def: 60}], gen: p => cmpLine("Average Alignment", p)},
  {id: "dissident_share", kind: "trigger", cat: "Colonies", label: "Share of Dissident colonies", params: [{k: "cmp", label: "", type: "cmp", def: ">"}, {k: "value", label: "Share (%)", type: "number", def: 30}], gen: p => cmpLine("Dissident colonies", p, "%")},
  {id: "colony_count", kind: "trigger", cat: "Colonies", label: "Number of colonies", params: [{k: "cmp", label: "", type: "cmp", def: ">"}, {k: "value", label: "Count", type: "int", def: 5}], gen: p => cmpLine("Colonies", p)},
  {id: "colonized_recently", kind: "trigger", cat: "Colonies", label: "Colonized worlds recently", params: [{k: "value", label: "At least (worlds)", type: "int", def: 3}, {k: "years", label: "In the last (years)", type: "int", def: 10}],
    gen: p => `Colonized at least ${fmtNum(p.value)} worlds${within(p)}`},
  {id: "home_density", kind: "trigger", cat: "Colonies", label: "Home population density", params: [{k: "cmp", label: "", type: "cmp", def: "<"}, {k: "value", label: "Density (%)", type: "number", def: 40}], gen: p => cmpLine("Home population density", p, "%")},
  // History
  {id: "lost_wars", kind: "trigger", cat: "History", label: "Lost wars", params: [{k: "value", label: "At least", type: "int", def: 2}, {k: "who", label: "Against (slot, empire or anyone)", type: "slot", def: "anyone"}, {k: "years", label: "In the last (years, 0 = ever)", type: "int", def: 10}],
    gen: p => `Lost at least ${fmtNum(p.value)} wars${vs(p)}${within(p)}`},
  {id: "humiliated", kind: "trigger", cat: "History", label: "Humiliated", params: [{k: "value", label: "At least (times)", type: "int", def: 2}, {k: "who", label: "By (slot, empire or anyone)", type: "slot", def: "anyone"}, {k: "years", label: "In the last (years, 0 = ever)", type: "int", def: 10}],
    gen: p => `Humiliated at least ${fmtNum(p.value)} times${p.who && p.who !== "anyone" ? ` by ${p.who}` : ""}${within(p)}`},
  {id: "lost_territory", kind: "trigger", cat: "History", label: "Lost territory", params: [{k: "who", label: "To (slot, empire or anyone)", type: "slot", def: "anyone"}, {k: "years", label: "In the last (years, 0 = ever)", type: "int", def: 10}],
    gen: p => `Lost territory${p.who && p.who !== "anyone" ? ` to ${p.who}` : ""}${within(p)}`},
  {id: "genocide_victim", kind: "trigger", cat: "History", label: "Victim of genocide", params: [{k: "who", label: "By (slot, empire or anyone)", type: "slot", def: "anyone"}, {k: "years", label: "In the last (years, 0 = ever)", type: "int", def: 10}],
    gen: p => `Victim of genocide${p.who && p.who !== "anyone" ? ` by ${p.who}` : ""}${within(p)}`},
  {id: "won_war", kind: "trigger", cat: "History", label: "Won a war", params: [{k: "who", label: "Against (slot, empire or anyone)", type: "slot", def: "Target"}, {k: "years", label: "In the last (years, 0 = ever)", type: "int", def: 0}],
    gen: p => `Won a war${vs(p)}${within(p)}`},
  {id: "alien_attack", kind: "trigger", cat: "History", label: "Attacked or occupied by aliens", params: [{k: "kind", label: "", type: "select", options: ["attacked", "occupied"], def: "attacked"}, {k: "years", label: "In the last (years, 0 = ever)", type: "int", def: 10}],
    gen: p => `${p.kind === "occupied" ? "Occupied" : "Attacked"} by aliens${within(p)}`},
  // Polity
  {id: "stability_t", kind: "trigger", cat: "Polity", label: "Stability", params: [{k: "cmp", label: "", type: "cmp", def: ">"}, {k: "value", label: "Value", type: "number", def: 50}], gen: p => cmpLine("Stability", p)},
  {id: "at_war", kind: "trigger", cat: "Polity", label: "At war", params: [{k: "v", label: "Yes", type: "bool", def: true}], gen: p => p.v ? "At war" : "At peace"},
  {id: "at_war_with", kind: "trigger", cat: "Polity", label: "At war with", params: [{k: "who", label: "Slot or empire", type: "slot", def: "Target"}], gen: p => `At war with ${ref(p.who)}`},
  {id: "civil_war", kind: "trigger", cat: "Polity", label: "In a civil war", params: [{k: "v", label: "Yes", type: "bool", def: true}], gen: p => p.v ? "In a civil war" : "No active civil war"},
  {id: "slot_exists", kind: "trigger", cat: "Polity", label: "Target still exists", params: [{k: "who", label: "Slot", type: "slot", def: "Target"}], gen: p => `${ref(p.who)} still exists`},
  {id: "derelict_sites", kind: "trigger", cat: "Derelicts", label: "Owns derelict sites", params: [{k: "cmp", label: "", type: "cmp", def: ">"}, {k: "value", label: "Sites", type: "int", def: 3}], gen: p => cmpLine("Derelict sites owned", p)},
  {id: "salvage_techs", kind: "trigger", cat: "Derelicts", label: "Salvage-based technologies", params: [{k: "cmp", label: "", type: "cmp", def: ">"}, {k: "value", label: "Techs", type: "int", def: 2}], gen: p => cmpLine("Salvage-based techs", p)},
  {id: "has_flag", kind: "trigger", cat: "Events & notes", label: "Has flag", params: [{k: "flag", label: "Flag", type: "text", def: ""}], gen: p => `Has flag ${ref(p.flag)}`},
  {id: "condition_note", kind: "trigger", cat: "Events & notes", label: "Design note (free text)", params: [{k: "text", label: "Describe the condition", type: "text", def: ""}], gen: p => p.text || "(note)"},
  // Logic
  {id: "OR", kind: "trigger", cat: "Logic", label: "Any of (OR)", params: [], slots: [{k: "then", label: "Any of", kind: "trigger"}], open: () => "Any of"},
  {id: "NOT", kind: "trigger", cat: "Logic", label: "None of (NOT)", params: [], slots: [{k: "then", label: "None of", kind: "trigger"}], open: () => "None of"},
  {id: "AND", kind: "trigger", cat: "Logic", label: "All of (AND)", params: [], slots: [{k: "then", label: "All of", kind: "trigger"}], open: () => "All of"},
  {id: "same_opponent", kind: "trigger", cat: "Logic", label: "Committed by the same opponent…", params: [{k: "who", label: "Fills slot", type: "slot", def: "Target"}], slots: [{k: "then", label: "All of, by one opponent", kind: "trigger"}],
    open: p => `By the same opponent (becomes ${ref(p.who)})`},
];
const CAT_BY_ID = Object.fromEntries(CATALOG.map(c => [c.id, c]));

function newBlock(id) {
  if (id === "raw") return {t: "raw", code: ""};
  const c = CAT_BY_ID[id];
  const b = {t: id, p: {}};
  for (const pr of c.params) b.p[pr.k] = pr.def;
  if (c.slots) { b.s = {}; for (const s of c.slots) b.s[s.k] = []; }
  return b;
}

/* Readable outline of a block list (used for previews and the design sheet). */
function genBlocks(list, ind) {
  const pad = "  ".repeat(ind), out = [];
  for (const b of list || []) {
    if (b.t === "raw") { for (const l of String(b.code || "").split("\n")) if (l.trim()) out.push(pad + "• " + l.trim()); continue; }
    const c = CAT_BY_ID[b.t];
    if (!c) { out.push(pad + `• (unknown: ${b.t})`); continue; }
    if (!c.slots) { out.push(pad + "• " + c.gen(b.p || {})); continue; }
    out.push(pad + "• " + c.open(b.p || {}) + ":");
    for (const s of c.slots) {
      const inner = b.s?.[s.k] || [];
      if (!inner.length) continue;
      if (c.slots.length > 1) out.push(pad + "  " + s.label + ":");
      out.push(...genBlocks(inner, ind + (c.slots.length > 1 ? 2 : 1)));
    }
  }
  return out;
}

/* Structured form for JSON export. */
function blocksJSON(list) {
  return (list || []).map(b => {
    if (b.t === "raw") return {type: "custom", text: String(b.code || "")};
    const c = CAT_BY_ID[b.t];
    const o = {type: b.t};
    if (c && c.params.length) o.params = {...b.p};
    if (c && c.slots) for (const s of c.slots) { const inner = b.s?.[s.k] || []; if (inner.length) o[s.k] = blocksJSON(inner); }
    return o;
  });
}

if (typeof module !== "undefined") module.exports = {CATALOG, CAT_BY_ID, newBlock, genBlocks, blocksJSON, IDEA_STATES, STATE_LABEL, fmtNum, MOD_TYPES, modTypeOf, RESOURCES, BUILDING_CATEGORIES};
