"use strict";
const {app, BrowserWindow, Menu, dialog, ipcMain, shell, clipboard} = require("electron");
const path = require("path");
const fs = require("fs");

let win = null, dirty = false, forceClose = false;

function send(action) { win?.webContents.send("menu", action); }

function buildMenu() {
  const tpl = [
    {label: "&File", submenu: [
      {label: "New", accelerator: "CmdOrCtrl+N", click: () => send("new")},
      {label: "Open…", accelerator: "CmdOrCtrl+O", click: () => send("open")},
      {type: "separator"},
      {label: "Save", accelerator: "CmdOrCtrl+S", click: () => send("save")},
      {label: "Save As…", accelerator: "CmdOrCtrl+Shift+S", click: () => send("saveas")},
      {type: "separator"},
      {label: "Export JSON…", accelerator: "CmdOrCtrl+E", click: () => send("export")},
      {label: "Export to Game", accelerator: "CmdOrCtrl+Shift+E", click: () => send("exportgame")},
      {label: "Set Game Folder…", click: () => send("gamedir")},
      {type: "separator"},
      {role: "quit", label: "Exit"}]},
    {label: "&Edit", submenu: [
      {label: "Undo", accelerator: "CmdOrCtrl+Z", click: () => send("undo"), registerAccelerator: false},
      {label: "Redo", accelerator: "CmdOrCtrl+Y", click: () => send("redo"), registerAccelerator: false},
      {type: "separator"},
      {role: "cut"}, {role: "copy"}, {role: "paste"}, {role: "selectAll", registerAccelerator: false},
      {type: "separator"},
      {label: "Add Focus", accelerator: "N", click: () => send("add"), registerAccelerator: false},
      {label: "Duplicate", accelerator: "CmdOrCtrl+D", click: () => send("dup"), registerAccelerator: false},
      {label: "Delete", accelerator: "Delete", click: () => send("del"), registerAccelerator: false},
      {type: "separator"},
      {label: "Idea Map", click: () => send("map")}]},
    {label: "&View", submenu: [
      {label: "Zoom In", accelerator: "=", click: () => send("zoomin"), registerAccelerator: false},
      {label: "Zoom Out", accelerator: "-", click: () => send("zoomout"), registerAccelerator: false},
      {label: "Fit Tree", accelerator: "F", click: () => send("fit"), registerAccelerator: false},
      {type: "separator"},
      {role: "togglefullscreen"},
      {label: "Developer Tools", accelerator: "F12", click: () => win?.webContents.toggleDevTools()}]},
    {label: "&Help", submenu: [{label: "Shortcuts and Tips", accelerator: "F1", click: () => send("help")}]}
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(tpl));
}

function createWindow() {
  win = new BrowserWindow({
    width: 1500, height: 920, minWidth: 980, minHeight: 600, backgroundColor: "#14171c", title: "Volksgeist Lab", show: false, icon: path.join(__dirname, "renderer", "icon.png"),
    webPreferences: {preload: path.join(__dirname, "preload.js"), contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false}
  });
  win.loadFile(path.join(__dirname, "renderer", "index.html"));
  win.once("ready-to-show", () => {
    win.maximize(); win.show();
    const arg = process.argv.slice(app.isPackaged ? 1 : 2).find(a => /\.vglab$/i.test(a));
    if (arg && fs.existsSync(arg)) win.webContents.send("open-path", {path: arg, text: fs.readFileSync(arg, "utf8")});
  });
  win.on("close", e => {
    if (dirty && !forceClose) { e.preventDefault(); win.webContents.send("close-request"); }
  });
  win.webContents.setWindowOpenHandler(({url}) => { if (/^https?:/.test(url)) shell.openExternal(url); return {action: "deny"}; });
}

const FILTERS = [{name: "Volksgeist Lab project", extensions: ["vglab"]}, {name: "All files", extensions: ["*"]}];

ipcMain.handle("open-project", async () => {
  const r = await dialog.showOpenDialog(win, {title: "Open project", filters: FILTERS, properties: ["openFile"]});
  if (r.canceled || !r.filePaths[0]) return null;
  return {path: r.filePaths[0], text: fs.readFileSync(r.filePaths[0], "utf8")};
});
ipcMain.handle("save-project", async (_e, filePath, text, suggested) => {
  let p = filePath;
  if (!p) {
    const r = await dialog.showSaveDialog(win, {title: "Save project", defaultPath: suggested || "volksgeist.vglab", filters: FILTERS});
    if (r.canceled || !r.filePath) return null;
    p = r.filePath;
  }
  const tmp = p + ".tmp";
  fs.writeFileSync(tmp, text, "utf8");
  fs.renameSync(tmp, p);
  return p;
});
// Writes the export's files under `root` (each written to a .tmp first, then swapped in, so the game never reads half a file).
function writeFiles(root, files) {
  try {
    for (const f of files) {
      const rel = String(f.path).replace(/\\/g, "/");
      if (rel.includes("..") || path.isAbsolute(rel)) throw new Error("bad path " + rel);
      const dest = path.join(root, ...rel.split("/"));
      fs.mkdirSync(path.dirname(dest), {recursive: true});
      let data;
      if (f.dataURL) {
        const m = /^data:[^;]+;base64,(.*)$/.exec(f.dataURL);
        if (!m) throw new Error("bad image data for " + rel);
        data = Buffer.from(m[1], "base64");
      } else data = Buffer.from(f.text, "utf8");
      fs.writeFileSync(dest + ".tmp", data);
      fs.renameSync(dest + ".tmp", dest);
    }
    return {folder: root, count: files.length};
  } catch (err) { return {error: String(err.message || err)}; }
}
ipcMain.handle("export-mod", async (_e, files, lastDir) => {
  const r = await dialog.showOpenDialog(win, {title: "Choose a folder for volksgeist.json", defaultPath: lastDir || undefined, properties: ["openDirectory", "createDirectory"]});
  if (r.canceled || !r.filePaths[0]) return null;
  return writeFiles(r.filePaths[0], files);
});

/* ---------------- Export to Game ---------------- */
// The game's Volksgeist folder: Content/assets/data/volksgeist of the Derelict Empires project. Looked for upward from the
// Lab's install folder, its source folder and the open project, so the usual layout (Tools/<Lab> beside
// Derelict_Empires_Hyperborea) needs no setup.
const GAME_SUBDIRS = [["Derelict_Empires_Hyperborea", "Derelict_Empires"], ["Derelict_Empires"], []];
const isDir = p => { try { return fs.statSync(p).isDirectory(); } catch { return false; } };
function findGameDir(projectPath) {
  const starts = [path.dirname(process.execPath), __dirname, process.cwd()];
  if (projectPath && path.isAbsolute(projectPath)) starts.unshift(path.dirname(projectPath));
  for (const start of starts) {
    let dir = start;
    for (let up = 0; up < 6; up++) {
      for (const sub of GAME_SUBDIRS) {
        const project = path.join(dir, ...sub);
        if (isDir(path.join(project, "Content", "assets", "data")) && fs.existsSync(path.join(project, "Derelict_Empires.hbproject")))
          return path.join(project, "Content", "assets", "data", "volksgeist");
      }
      const parent = path.dirname(dir); if (parent === dir) break; dir = parent;
    }
  }
  return null;
}
ipcMain.handle("find-game-dir", (_e, projectPath) => findGameDir(projectPath));
ipcMain.handle("dir-exists", (_e, p) => !!p && isDir(path.dirname(p)));
ipcMain.handle("pick-game-dir", async (_e, cur) => {
  const r = await dialog.showOpenDialog(win, {title: "The game's Volksgeist folder (Content/assets/data/volksgeist)", defaultPath: cur || findGameDir() || undefined, properties: ["openDirectory", "createDirectory"]});
  return r.canceled || !r.filePaths[0] ? null : r.filePaths[0];
});
ipcMain.handle("export-game", (_e, files, dir) => {
  if (!dir || !isDir(path.dirname(dir))) return {error: "the game folder " + dir + " isn't there (File > Set Game Folder…)"};
  return writeFiles(dir, files);
});
ipcMain.handle("open-folder", (_e, p) => shell.openPath(p));
ipcMain.on("set-dirty", (_e, v) => { dirty = !!v; win?.setDocumentEdited?.(dirty); });
ipcMain.on("confirm-close", () => { forceClose = true; win?.close(); });
ipcMain.on("copy", (_e, s) => clipboard.writeText(String(s)));

app.whenReady().then(() => { buildMenu(); createWindow(); });
app.on("window-all-closed", () => app.quit());
