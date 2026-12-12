VOLKSGEIST LAB 0.1 - design tool for the Derelict Empires Volksgeist society system
(Retooled from Focus Forge. Design only: author the content, check it, export it as JSON.)

GETTING STARTED
1. Unzip anywhere and run "Volksgeist Lab.exe". Windows SmartScreen may warn about an unknown
   publisher because the app isn't code-signed: click "More info", then "Run anyway".
2. The app opens with the Volksgeist v2 starter library, built from "Volksgeist v2 (Draft).md":
   the 10 Values, the National Spirits table, the example Ideas (Revanchist, The Great Trial,
   Scavenger Doctrine, Open Frontier, Purity Movement, plus a Fortress Worlds stub) and one
   example Origin. File > New offers the starter or an empty library.

THE LIBRARY (left panel)
- Origins (Ethnos): kind (shared / Core Faction exclusive), identity (bonuses, drawbacks,
  mechanics), 2-3 Values, 2 Founding Spirits, and an opening focus tree.
- National Ideas: weighted prerequisites (with Defining Triggers), partial threshold,
  required Ideas and their state (e.g. The Great Trial needs Revanchist to be Fanatical),
  Target/Theme slots, Values added/removed/clashing, Movement / Integrated / Fanatical
  effects, a branch pool, endings (fulfil, abandon, turn Fanatical, Revolution...) and a
  focus tree whose focuses can belong to branches.
- National Spirits: effect summary, exclusions, Values they add or remove, drift, modifiers.
- "Add a modifier" offers every modifier in the game's catalogue (Modifiers v2, the same list as the
  Research Designer), grouped by system; "(carried)" ones are stored by the game until a system reads
  them. Pick a resource for $Resource$ types, optionally a building category, an amount (percent for
  percent types, a number for flat ones, 1 = yes for permissions) and years (0 = permanent).
- Values: colour and clash pairs. Core Factions: for exclusive Origins and Ideas.
- Idea map: how Origins, Ideas and Spirits lead to each other. Click any box to open it.

EDITING
- Conditions and effects come from a Volksgeist catalog (Values, Spirits, Idea states,
  Alignment, Tension, fracture checks, wars and history against a slot, derelict sites,
  player choices, chance, if/else...). Anything else: a Custom entry or a design note.
- Renaming any ID (Value, Spirit, Idea, branch, slot, focus...) updates every reference.
- The bar at the bottom lists design problems: missing references, one-way exclusions or
  clashes, Founding Spirits that exclude each other, Ideas requiring each other in a loop,
  empty fields, focus tree mistakes. Click one to jump to it.
- Focus trees work like Focus Forge: drag focuses, drag the blue handle to link, M for
  mutually exclusive, right-click a line to remove it, N to add, Ctrl+Z to undo.

EXPORT TO GAME (Ctrl+Shift+E, or the "Export to Game" button)
Writes the same files straight into the game's Volksgeist folder, replacing its volksgeist.json:
  Derelict_Empires_Hyperborea/Derelict_Empires/Content/assets/data/volksgeist
The Lab finds it by looking up from its own folder (and the open project's); if it can't, it asks once.
File > Set Game Folder... changes it. In a running game, type de_volksgeist_reload in the console to pick
up the new file without restarting.

NOTES ON THE VOLKSGEIST MAP
Double-click empty canvas (or press "+ Note") to write a note; double-click a note to edit it, drag it to
move it, Del to delete it. Each note has a toggle: "Lab only" (the default, never exported) or "In game"
(exported as notes[] {text, x, y, width, color, origin} and drawn on the game's Volksgeist canvas).
The inspector sets its colour, width and whether it shows on every Origin's canvas or only one.
"Hide Lab-only notes" shows the map as the game will.

EXPORT (Ctrl+E)
Writes volksgeist.json (schema "volksgeist-lab/1") plus icons/<name>.png into a folder:
  values[]   {id, name, description, color, clashesWith[]}
  spirits[]  {id, name, description, effect, icon, excludes[], values{add,remove}, drift, modifiers[]}
  factions[] {id, name, description}
  origins[]  {id, name, kind, faction, icon, identity{summary,bonuses,drawbacks,mechanics},
              values[], foundingSpirits[], openingTree{focuses[]}}
  ideas[]    {id, name, description, icon, radical, exclusiveTo[], prerequisites[{weight,
              defining, condition[], note}], emergence{partialThreshold}, requires[{idea,state}],
              slots[{key,kind,description}], values{add,remove}, clashesWith[],
              states{movement,integrated,fanatical: {description, effects[]}}, fanaticalNote,
              branches[{id,name,description,core,weights}], endings[{name,description,result,
              condition[],effects[]}], focusTree{focuses[]}}
  focus      {id, name, description, icon, x, y, durationDays, branch, prerequisites[[ids]]
              (every group required, any one inside a group), mutuallyExclusive[], visible[],
              available[], bypass[], effects[], notes}
  condition/effect entries: {type, params{...}, <slot>: [nested entries]} such as
              {"type":"lost_wars","params":{"value":2,"who":"Target","years":10}};
              free text is {"type":"custom","text":"..."}.
Empty fields are left out. Projects themselves save as .vglab files (JSON with icons inside),
and your last session is restored automatically.
