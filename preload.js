// Le pont entre les pages et l'appli.
// - Pages de l'appli (connexion, hors ligne) : le kompte, et l'état de la fenêtre pour leur barre de titre.
// - Le jeu (https, /monde) : notifications Windows, pastille de la barre des tâches, plein écran, état de la fenêtre.
// Le reste du site n'en reçoit rien.
const { contextBridge, ipcRenderer } = require("electron");

const version = (process.argv.find((arg) => arg.startsWith("--kafmonde-version=")) || "").split("=")[1] || "";
const windowApi = {
  version,
  frameless: true,
  state: () => ipcRenderer.invoke("kafmonde:state"),
  onState: (callback) => ipcRenderer.on("kafmonde:state", (_event, state) => callback(state)),
  window: (action) => ipcRenderer.send("kafmonde:window", String(action)),
};

if (location.protocol === "file:") {
  contextBridge.exposeInMainWorld("kafmonde", {
    ...windowApi,
    // action : "login" ou "register" ; renvoie { ok, name } ou { error }.
    account: (action, username, password) => ipcRenderer.invoke("kafmonde:compte", { action, username, password }),
  });
} else if (/^https?:$/.test(location.protocol) && location.pathname.startsWith("/monde")) {
  contextBridge.exposeInMainWorld("kafmondeApp", {
    ...windowApi,
    notify: (title, body, tag = "") => ipcRenderer.send("kafmonde:notify", { title: String(title), body: String(body), tag: String(tag) }),
    badge: (count, image = "") => ipcRenderer.send("kafmonde:badge", { count: Number(count) || 0, image: String(image) }),
    onOpen: (callback) => ipcRenderer.on("kafmonde:open", (_event, tag) => callback(tag)),
  });
}
