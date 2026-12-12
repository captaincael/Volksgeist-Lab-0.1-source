"use strict";
/* Starter library built from "Volksgeist v2 (Draft)". Everything here is editable example content. */
function starterProject() {
  const M = (typeof window === "undefined") ? require("./model.js") : {blankProject, newValue, newSpirit, newOrigin, newIdea, newPrereq, newEnding, newFocus};
  const p = M.blankProject();
  p.name = "Volksgeist v2 starter";
  const B = (t, params = {}, slots) => { const b = {t, p: params}; if (slots) b.s = slots; return b; };
  // "Industry": the output of what Industry buildings make (Modifiers v2 has no single industry type).
  const industry = (amount, years) => ["DomesticGoods", "LuxuryGoods", "HeavyMachinery"].map(resource =>
    B("modifier", {stat: "global_$Resource$_output", resource, building: "Industry", amount, years}));
  const fld = (...blocks) => ({blocks, raw: ""});

  /* Values (§1.1) */
  const values = [["Militarist", "Glorifies force and the military."], ["Paranoid", "Expects betrayal from within and without."], ["Isolationist", "Keeps outsiders and foreign trade at arm's length."],
    ["Mercantile", "Lives by trade and profit."], ["Theocratic", "Faith shapes law and purpose."], ["Egalitarian", "Power and dignity are shared widely."], ["Authoritarian", "Order comes from a strong centre."],
    ["Nomadic", "At home on the move; settles lightly."], ["Xenophile", "Welcomes other species."], ["Xenophobe", "Distrusts and excludes other species."]];
  const colors = ["#c4553f", "#8f6bb8", "#6f8a99", "#d3a43f", "#c9b67a", "#5fa86b", "#7b6f6a", "#5f9fc4", "#59b3a5", "#a3423a"];
  const clash = {Xenophile: ["Xenophobe"], Xenophobe: ["Xenophile"], Egalitarian: ["Authoritarian"], Authoritarian: ["Egalitarian"], Isolationist: ["Mercantile"], Mercantile: ["Isolationist"]};
  values.forEach(([id, d], n) => { const v = M.newValue(id); v.desc = d + (clash[id] ? " (Clash pairs are a proposal; the spec doesn't define them yet.)" : ""); v.color = colors[n]; v.clashes = clash[id] || []; p.values.push(v); });

  /* National Spirits (§4) */
  const sp = (id, name, effect, excludes = [], extra = {}) => { const s = M.newSpirit(id); Object.assign(s, {name, effect, excludes}, extra); p.spirits.push(s); return s; };
  sp("spirit_hardworking", "Hardworking", "+50% Industry, −Pop Growth (fatigue).", ["spirit_decadent"], {modifiers: fld(...industry(50, 0), B("modifier", {stat: "global_pai_growth", amount: -10, years: 0}))});
  sp("spirit_resilient", "Resilient", "Fortress Economy: survives on minimal trade, slower infrastructure.", ["spirit_mercantile"]);
  sp("spirit_technocratic", "Technocratic", "AI Integration: faster research, risk of AI crises.");
  sp("spirit_xenophilic", "Xenophilic", "Cultural Hub: fast immigration, lower native loyalty.", ["spirit_xenophobic"], {valuesAdd: ["Xenophile"]});
  sp("spirit_xenophobic", "Xenophobic", "Fortress World: cheap auto-fortifications, no trade.", ["spirit_xenophilic", "spirit_mercantile"], {valuesAdd: ["Xenophobe"]});
  sp("spirit_mercantile", "Mercantile", "Trade Nexus: massive trade income, dependent on imports.", ["spirit_resilient", "spirit_xenophobic"], {valuesAdd: ["Mercantile"]});
  sp("spirit_warrior_culture", "Warrior Culture", "Elite military training, unstable in peacetime.", [], {drift: "Decades of sustained war.", develops: "Decades"});
  sp("spirit_decadent", "Decadent", "Powerful aristocracy, inefficient worker economy.", ["spirit_hardworking"]);
  sp("spirit_survivalist", "Survivalist", "Can colonize extreme worlds, higher building costs.");
  sp("spirit_proud_victors", "Proud Victors", "Granted by Revanchist's \"Vengeance Fulfilled\". Effects TBD.");
  sp("spirit_vindicated", "Vindicated", "Granted when The Great Trial is won. Effects TBD.");

  /* Example Origin */
  const o = M.newOrigin("origin_example_remnant_fleet");
  Object.assign(o, {name: "Example: Remnant Fleet", kind: "shared",
    summary: "Placeholder to show how an Origin fits together. The spec doesn't define any Origins yet, so replace this with your own.",
    bonuses: "Mobile shipyards; cheap colony ships.", drawbacks: "No developed homeworld; low starting industry.", mechanics: "The fleet is the capital until the first colony matures.",
    values: ["Nomadic", "Militarist"], foundingSpirits: ["spirit_resilient", "spirit_survivalist"]});
  const F = (c, id, name, x, y, opt = {}) => { const f = M.newFocus(id, x, y); Object.assign(f, {name}, opt); c.focuses.push(f); return f; };
  F(o, "rf_muster", "Muster the Fleet", 1, 0, {desc: "Take stock of what survived.", reward: fld(B("stability", {amount: 5}))});
  F(o, "rf_seek_ruins", "Seek the Old Ruins", 0, 1, {prereq: [["rf_muster"]], reward: fld(B("offer_idea", {idea: "idea_scavenger_doctrine", as: "movement"}))});
  F(o, "rf_new_worlds", "New Worlds Beckon", 2, 1, {prereq: [["rf_muster"]], reward: fld(B("offer_idea", {idea: "idea_open_frontier", as: "movement"}))});
  F(o, "rf_first_colony", "The First Colony", 1, 2, {prereq: [["rf_seek_ruins", "rf_new_worlds"]], reward: fld(B("modifier", {stat: "global_colony_ship_cost", amount: -20, years: 10}))});
  p.origins.push(o);

  /* National Ideas (§3) */
  const idea = (id, name, opt) => { const i = M.newIdea(id); Object.assign(i, {name}, opt); p.ideas.push(i); return i; };
  const pre = (weight, cond, extra = {}) => Object.assign(M.newPrereq(), {weight, cond}, extra);
  const end = (name, result, cond, effects, text = "") => Object.assign(M.newEnding(), {name, result, cond, effects, text});
  const st = (text, effects = fld()) => ({text, effects});

  const rev = idea("idea_revanchist", "Revanchist", {
    desc: "Revenge against the society's wrongdoer.", radical: true,
    slots: [{key: "Target", kind: "target", desc: "The opponent who wronged the society."}],
    prereqs: [
      pre(1, fld(B("humiliated", {value: 2, who: "Target", years: 10}))),
      pre(1, fld(B("lost_wars", {value: 2, who: "Target", years: 10})), {note: "X lost wars is TBD."}),
      pre(1, fld(B("lost_territory", {who: "Target", years: 10}))),
      pre(3, fld(B("genocide_victim", {who: "Target", years: 10})), {defining: true, note: "Defining Trigger: offered immediately as Normal; a later lost war against the same Target makes Fanatical near-certain."}),
    ],
    partialThreshold: "TBD", valuesAdd: ["Militarist"],
    states: {movement: st("Veterans and refugees demand a reckoning."), integrated: st("The branch builds toward war with the Target.", fld(B("modifier", {stat: "army_strength_damage", amount: 10, years: 0}))),
      fanatical: st("Revanchism is entrenched; leads toward The Great Trial.", fld(B("modifier", {stat: "army_strength_damage", amount: 20, years: 0}), B("add_tension", {amount: 10})))},
    fanaticalNote: "Turns Fanatical if the player entrenches it after losing the war, or near-certainly after a Defining Trigger plus another lost war.",
    endings: [
      end("Vengeance Fulfilled", "fulfil", fld(B("won_war", {who: "Target", years: 0})), fld(B("event", {name: "Vengeance Fulfilled", days: 0}), B("add_spirit", {spirit: "spirit_proud_victors"})), "The player may retire the Idea."),
      end("Defeat: Abandon or Entrench", "none", fld(B("condition_note", {text: "Lost the Revanchist war against the Target"})),
        fld(B("choice", {a: "Abandon Revanchism", b: "Entrench it"}, {optA: [B("set_idea_state", {idea: "", state: "abandoned"}), B("stability", {amount: -15}), B("war_exhaustion", {amount: -20})], optB: [B("set_idea_state", {idea: "", state: "fanatical"})]})),
        "The player's last chance to drop Revanchism. Once Fanatical, it stays."),
    ],
  });
  F(rev, "rv_military_buildup", "Military Build-up", 1, 0, {reward: fld(...industry(10, 10))});
  F(rev, "rv_war_propaganda", "War Propaganda", 3, 0, {reward: fld(B("alignment", {amount: 5, scope: "aligned colonies", value: ""}))});
  F(rev, "rv_combat_vs_target", "Know Thy Enemy", 1, 1, {prereq: [["rv_military_buildup"]], desc: "Combat bonuses against the Target.", reward: fld(B("modifier", {stat: "army_strength_damage", amount: 15, years: 0}))});
  F(rev, "rv_reclaim", "Reclaim Lost Worlds", 3, 1, {prereq: [["rv_war_propaganda"]], reward: fld(B("claim", {who: "Target", what: "lost worlds"}))});
  F(rev, "rv_reckoning", "The Reckoning", 2, 2, {prereq: [["rv_combat_vs_target"], ["rv_reclaim"]], desc: "The branch ends in war with the Target.", reward: fld(B("declare_war", {who: "Target", war: "reclamation"}))});

  const trial = idea("idea_great_trial", "The Great Trial", {
    desc: "The end point of Revanchism: a society that has nursed its grievance for a generation stakes everything on one final reckoning. Inspiration: TNO's \"Great Trial\".", radical: true,
    requires: [{idea: "idea_revanchist", state: "fanatical"}],
    slots: [{key: "Target", kind: "target", desc: "Inherited from Revanchist."}],
    prereqs: [
      pre(1, fld(B("slot_exists", {who: "Target"}))),
      pre(1, fld(B("stability_t", {cmp: ">", value: 60}), B("civil_war", {v: false})), {note: "Stability threshold is TBD."}),
      pre(1, fld(B("years_since_state", {idea: "idea_revanchist", state: "fanatical", cmp: ">", value: 20})), {note: "Years since entrenching is TBD."}),
    ],
    states: {movement: st(""), integrated: st("Large production and combat bonuses against the Target, at a heavy internal cost.",
      fld(B("modifier", {stat: "global_ship_build_speed", amount: 25, years: 0}), B("modifier", {stat: "army_strength_damage", amount: 25, years: 0}), B("add_tension", {amount: 20}), B("alignment_drift", {amount: -3, scope: "colonies clashing with this Idea", years: 0}))),
      fanatical: st("")},
    endings: [
      end("The Trial Is Ended", "fulfil", fld(B("won_war", {who: "Target", years: 0})),
        fld(B("event", {name: "The Trial Is Ended", days: 0}), B("set_idea_state", {idea: "idea_revanchist", state: "fulfilled"}), B("add_spirit", {spirit: "spirit_vindicated"}), B("note", {text: "Offer post-war Ideas: a Retribution branch or a Reconciliation branch."})),
        "Revanchist and The Great Trial resolve by completing their arc."),
      end("Broken by the Trial", "revolution", fld(B("condition_note", {text: "Lost the existential war against the Target"})), fld(B("revolution", {idea: ""})), "The society has broken itself; an immediate Revolution is likely."),
    ],
  });
  F(trial, "gt_total_mobilization", "Total Mobilization", 0, 0, {reward: fld(...industry(20, 0), B("stability", {amount: -10}))});
  F(trial, "gt_long_memory", "The Long Memory", 2, 0, {desc: "Propaganda that keeps the grievance alive.", reward: fld(B("alignment", {amount: 10, scope: "aligned colonies", value: ""}))});
  F(trial, "gt_reclaim", "Reclaim the Lost Worlds", 0, 1, {prereq: [["gt_total_mobilization"]], reward: fld(B("claim", {who: "Target", what: "all former worlds"}))});
  F(trial, "gt_weapons", "Weapons of the Reckoning", 2, 1, {prereq: [["gt_long_memory"]], reward: fld(B("unlock_tech", {tech: "Reckoning weapons", mode: "unlock"}))});
  F(trial, "gt_the_trial", "The Trial", 1, 2, {prereq: [["gt_reclaim"], ["gt_weapons"]], desc: "An existential war: peace only through total victory or defeat.", reward: fld(B("declare_war", {who: "Target", war: "existential (total victory or defeat)"}))});

  const scav = idea("idea_scavenger_doctrine", "Scavenger Doctrine", {
    desc: "The society builds its identity around reclaiming the old empires' ruins.",
    slots: [{key: "Theme", kind: "theme", desc: "A specific dead empire."}],
    prereqs: [pre(1, fld(B("derelict_sites", {cmp: ">", value: 3})), {note: "X sites is TBD."}), pre(1, fld(B("salvage_techs", {cmp: ">", value: 2})), {note: "Y techs is TBD."}), pre(1, fld(B("NOT", {}, {then: [B("has_value", {value: "Isolationist"})]})))],
    branches: [{id: "salvage", name: "Salvage", desc: "Always included.", core: true, weights: ""}, {id: "reverse", name: "Reverse Engineering", desc: "", core: false, weights: "Technocratic Spirit ×2"},
      {id: "archaeology", name: "Archaeology", desc: "", core: false, weights: "Theocratic Value ×2"}],
    states: {movement: st("Salvagers and archaeologists push for a doctrine."), integrated: st("Salvage efficiency, reverse engineering, archaeological expeditions.", fld(B("modifier", {stat: "global_reverse_engineering_speed", amount: 15, years: 0}))),
      fanatical: st("\"Heirs of [Theme]\": claims on that empire's old territory; rivals who salvage it are resented.", fld(B("claim", {who: "Theme", what: "the dead empire's old territory"}), B("note", {text: "Opinion penalty with rivals who salvage the Theme's ruins."})))},
  });
  F(scav, "sd_salvage_crews", "Salvage Crews", 2, 0, {branch: "salvage", reward: fld(B("modifier", {stat: "global_reverse_engineering_speed", amount: 10, years: 0}))});
  F(scav, "sd_reverse_engineering", "Reverse Engineering", 1, 1, {branch: "reverse", prereq: [["sd_salvage_crews"]], reward: fld(B("unlock_tech", {tech: "Derelict systems", mode: "research boost"}))});
  F(scav, "sd_expeditions", "Archaeological Expeditions", 3, 1, {branch: "archaeology", prereq: [["sd_salvage_crews"]], reward: fld(B("event", {name: "Expedition to the ruins", days: 30}))});
  F(scav, "sd_heirs", "Heirs of the Fallen", 2, 2, {branch: "salvage", prereq: [["sd_reverse_engineering", "sd_expeditions"]], visible: fld(B("idea_state", {idea: "idea_scavenger_doctrine", state: "fanatical"})), reward: fld(B("claim", {who: "Theme", what: "old territory"}))});

  const fr = idea("idea_open_frontier", "Open Frontier", {
    desc: "Expansionist settler culture.",
    prereqs: [pre(2, fld(B("colonized_recently", {value: 4, years: 10})), {note: "N worlds in M years is TBD."}), pre(1, fld(B("home_density", {cmp: "<", value: 40}))),
      pre(1, fld(B("OR", {}, {then: [B("has_value", {value: "Nomadic"}), B("has_value", {value: "Egalitarian"})]})), {note: "Nomadic or Egalitarian (weighted)."})],
    states: {movement: st("Settlers clamour for new land."), integrated: st("Cheaper colony ships, frontier stability, homesteading.", fld(B("modifier", {stat: "global_colony_ship_cost", amount: -15, years: 0}))),
      fanatical: st("Colonizing is mandatory.", fld(B("note", {text: "Stability penalty whenever no colony is being founded."})))},
  });
  F(fr, "of_cheap_ships", "Settler Ships", 0, 0, {reward: fld(B("modifier", {stat: "global_colony_ship_cost", amount: -10, years: 0}))});
  F(fr, "of_frontier_stability", "Frontier Justice", 2, 0, {reward: fld(B("alignment", {amount: 5, scope: "new colonies", value: ""}))});
  F(fr, "of_homesteading", "Homesteading Acts", 1, 1, {prereq: [["of_cheap_ships"], ["of_frontier_stability"]], reward: fld(B("modifier", {stat: "global_pai_growth", amount: 10, years: 0}))});

  const pur = idea("idea_purity_movement", "Purity Movement", {
    desc: "Xenophobic consolidation.", radical: true,
    prereqs: [pre(1, fld(B("OR", {}, {then: [B("has_spirit", {spirit: "spirit_xenophobic"}), B("alien_attack", {kind: "attacked", years: 10}), B("alien_attack", {kind: "occupied", years: 20})]})))],
    clashes: ["Xenophile"], valuesAdd: ["Xenophobe"],
    states: {movement: st("Purity rallies spread through the core worlds."), integrated: st("Unlocks Ideas that need a Radical Idea, such as Fortress Worlds.", fld(B("alignment", {amount: -10, scope: "colonies with Value", value: "Xenophile"}))),
      fanatical: st("", fld(B("fracture_check", {scope: "colonies clashing with this Idea"})))},
  });
  F(pur, "pm_rallies", "Purity Rallies", 1, 0, {reward: fld(B("stability", {amount: 5}))});
  F(pur, "pm_close_borders", "Close the Borders", 1, 1, {prereq: [["pm_rallies"]], reward: fld(B("modifier", {stat: "global_immigration", amount: -50, years: 0}))});
  idea("idea_fortress_worlds", "Fortress Worlds", {desc: "Stub: unlocked by Purity Movement (a Radical Idea). Fill in.", requires: [{idea: "idea_purity_movement", state: "integrated"}]});
  return p;
}
if (typeof module !== "undefined") module.exports = {starterProject};
