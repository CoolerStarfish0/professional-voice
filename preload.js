const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("appControls", {
  minimize: () => ipcRenderer.send("window:minimize"),
  close: () => ipcRenderer.send("window:close")
});
