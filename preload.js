"use strict";
const {contextBridge, ipcRenderer} = require("electron");

contextBridge.exposeInMainWorld("api", {
  openProject: () => ipcRenderer.invoke("open-project"),
  saveProject: (path, text, suggested) => ipcRenderer.invoke("save-project", path, text, suggested),
  exportMod: (files, lastDir) => ipcRenderer.invoke("export-mod", files, lastDir),
  openFolder: p => ipcRenderer.invoke("open-folder", p),
  exportGame: (files, dir) => ipcRenderer.invoke("export-game", files, dir),
  findGameDir: projectPath => ipcRenderer.invoke("find-game-dir", projectPath),
  pickGameDir: cur => ipcRenderer.invoke("pick-game-dir", cur),
  dirExists: p => ipcRenderer.invoke("dir-exists", p),
  setDirty: v => ipcRenderer.send("set-dirty", v),
  confirmClose: () => ipcRenderer.send("confirm-close"),
  copy: s => ipcRenderer.send("copy", s),
  onMenu: fn => ipcRenderer.on("menu", (_e, a) => fn(a)),
  onCloseRequest: fn => ipcRenderer.on("close-request", () => fn()),
  onOpenPath: fn => ipcRenderer.on("open-path", (_e, r) => fn(r)),
});
