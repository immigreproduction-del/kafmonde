// Le pont entre les pages et l'appli.
// - Pages de l'appli (connexion, hors ligne) : le kompte, et l'état de la fenêtre pour leur barre de titre.
// - Le jeu (https, /monde) : notifications Windows, pastille de la barre des tâches, plein écran, état de la fenêtre,
//   images par seconde (lever la limite de l'écran, redémarrer), le perso sur le bureau (réglage).
// - La page du perso sur le bureau (/monde/bureau.html) : son apparence, le compte des messages, la souris.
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

if (/^https?:$/.test(location.protocol) && /^\/monde\/bureau(\.html)?$/.test(location.pathname)) {
  // Le perso sur la barre des tâches (appli réduite).
  contextBridge.exposeInMainWorld("kafmondePet", {
    onShow: (callback) => ipcRenderer.on("kafmonde:pet-show", (_event, data) => callback(data)),
    onCount: (callback) => ipcRenderer.on("kafmonde:pet-count", (_event, count) => callback(count)),
    hover: () => {},
    type: on => ipcRenderer.invoke("kafmonde:type", !!on),
    edge: () => ipcRenderer.invoke("kafmonde:edge"),
    // Le curseur, suivi par l'appli : { x, y, inside } dans la fenêtre ; et la place du perso, pour qu'elle sache
    // quand prendre la souris.
    onMouse: (callback) => ipcRenderer.on("kafmonde:pet-mouse", (_event, point) => callback(point)),
    box: (x, y, w, h, held) => ipcRenderer.send("kafmonde:pet-box", { x, y, w, h, held: Boolean(held) }),
    open: () => ipcRenderer.send("kafmonde:pet", "open"),
    hide: () => ipcRenderer.send("kafmonde:pet", "hide"),
    // Ce que le jeu lui raconte ({ type, data }) ; ce qu'il demande au jeu (data.open : ramène le jeu d'abord).
    onEvent: (callback) => ipcRenderer.on("kafmonde:pet-event", (_event, message) => callback(message?.type, message?.data || {})),
    ask: (type, data = {}) => ipcRenderer.send("kafmonde:pet-ask", { type: String(type), data }),
  });
} else if (location.protocol === "file:") {
  contextBridge.exposeInMainWorld("kafmonde", {
    ...windowApi,
    // action : "login" ou "register" ; renvoie { ok, name } ou { error }.
    account: (action, username, password) => ipcRenderer.invoke("kafmonde:compte", { action, username, password }),
  });
} else if (/^https?:$/.test(location.protocol) && location.pathname.startsWith("/monde")) {
  contextBridge.exposeInMainWorld("kafmondeApp", {
    ...windowApi,
    mini: on => ipcRenderer.invoke("kafmonde:mini", !!on),
    desktop: (action, value) => ipcRenderer.invoke("kafmonde:desktop", action, value),
    profile: data => ipcRenderer.send("kafmonde:profile", data),
    memory: () => ipcRenderer.invoke("kafmonde:memory"),
    notify: (title, body, tag = "") => ipcRenderer.send("kafmonde:notify", { title: String(title), body: String(body), tag: String(tag) }),
    badge: (count, image = "") => ipcRenderer.send("kafmonde:badge", { count: Number(count) || 0, image: String(image) }),
    onOpen: (callback) => ipcRenderer.on("kafmonde:open", (_event, tag) => callback(tag)),
    // 30, 60, 144 ou 0 (l'écran) ; renvoie { restart, screenHz }.
    frameRate: (hz) => ipcRenderer.invoke("kafmonde:hz", Number(hz) || 0),
    relaunch: () => ipcRenderer.send("kafmonde:relaunch"),
    // Le perso sur le bureau quand l'appli est réduite : on (true/false) pour changer ; renvoie l'état.
    pet: (on) => ipcRenderer.invoke("kafmonde:pet-setting", typeof on === "boolean" ? on : null),
    // Raconter au perso du bureau ce qui se passe, et répondre à ce qu'il demande.
    petEvent: (type, data = {}) => ipcRenderer.send("kafmonde:pet-event", { type: String(type), data }),
    onPetAsk: (callback) => ipcRenderer.on("kafmonde:pet-ask", (_event, message) => callback(message?.type, message?.data || {})),
  });
}
