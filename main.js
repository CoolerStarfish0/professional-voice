const { app, BrowserWindow, ipcMain, screen, session } = require("electron");
const path = require("node:path");

let win;

function createWindow() {
  const area = screen.getPrimaryDisplay().workArea;
  win = new BrowserWindow({
    width: 330,
    height: 205,
    x: area.x + area.width - 350,
    y: area.y + area.height - 225,
    minWidth: 310,
    minHeight: 190,
    maxWidth: 380,
    maxHeight: 230,
    frame: false,
    transparent: true,
    resizable: true,
    alwaysOnTop: true,
    skipTaskbar: true,
    show: false,
    backgroundColor: "#00000000",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  win.loadFile("index.html");
  win.once("ready-to-show", () => win.show());
  win.on("closed", () => { win = null; });
}

app.whenReady().then(() => {
  session.defaultSession.setPermissionRequestHandler((webContents, permission, callback) => {
    callback(permission === "media" || permission === "audioCapture");
  });
  session.defaultSession.setPermissionCheckHandler((_webContents, permission) => {
    return permission === "media" || permission === "audioCapture";
  });

  ipcMain.on("window:minimize", () => win?.minimize());
  ipcMain.on("window:close", () => win?.hide());

  createWindow();
  app.on("activate", () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});

app.on("window-all-closed", (event) => {
  // Keep the small utility available until the user exits it from Task Manager.
  // On Windows this avoids an accidental close from hiding the overlay.
});
