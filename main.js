// Kafmonde : le jeu du site dans sa propre fenêtre.
// Le jeu reste en ligne : ses mises à jour arrivent sans réinstaller (bouton ⟳ du jeu, ou F5).
// Seule cette fenêtre (ce dossier) a besoin d'un nouvel installeur ; elle se met à jour toute seule
// depuis les Releases GitHub (immigreproduction-del/kafmonde, voir LISEZMOI.md).
const { app, BrowserWindow, Menu, Notification, dialog, ipcMain, nativeImage, net, screen, session, shell, powerMonitor } = require("electron");
const placement = require("./placement");
const fs = require("node:fs");
const path = require("node:path");

const SITE = "https://immigreprod.pages.dev";
// --adresse=… : l'appli sur un autre Kafmonde (le banc de test local, voir npm run local).
const flag = process.argv.find((arg) => arg.startsWith("--adresse="));
const GAME = new URL(flag ? flag.slice("--adresse=".length) : `${SITE}/monde/`);
const ORIGIN = GAME.origin;
// Les pages de l'appli : la connexion au kompte et « hors ligne ».
const LOGIN = path.join(__dirname, "connexion.html");
const OFFLINE = path.join(__dirname, "hors-ligne.html");
const BACKGROUND = "#0d0a16";
// La barre du haut est dessinée par le jeu (son en-tête) ; Windows n'y garde que ses trois boutons, à droite.
const BAR_HEIGHT = 48;
// Transparent : la barre du haut est posée sur la carte (en 16:9 sous elle), les boutons de Windows aussi.
const BAR = { color: "#00000000", symbolColor: "#ffffff", height: BAR_HEIGHT };
const UPDATE_EVERY = 6 * 3600 * 1000;
// L'icône : avec son bonnet de Noël du 1er décembre au 6 janvier (comme le jeu).
const CHRISTMAS = (() => { const now = new Date(); return now.getMonth() === 11 || (now.getMonth() === 0 && now.getDate() <= 6); })();
const ICON = path.join(__dirname, "build", CHRISTMAS ? "icon-noel.png" : "icon.png");

let win = null, desktop, quitting = false, autoPet = false, manualCheck;
app.on("before-quit", () => { quitting = true; });
function writeSettings(data) {
  fs.writeFileSync(SETTINGS(), JSON.stringify({ ...loadSettings(), ...data }));
}
// Sur Mac : les trois boutons ronds à gauche, le menu de l'appli en haut de l'écran, la pastille sur l'icône du Dock.
const MAC = process.platform === "darwin";
const RELEASE = "https://github.com/immigreproduction-del/kafmonde/releases/latest/download/";
async function downloadMac() {
  const name = "Kafmonde-Mac-" + process.arch + ".dmg";
  const available = await net.fetch(RELEASE + name, { method: "HEAD", signal: AbortSignal.timeout(6000) }).then(r => r.ok).catch(() => false);
  return shell.openExternal(RELEASE + (available ? name : "Kafmonde-Mac.dmg"));
}

// ---------------------------------------------------------------- IPv4 pour le site et le serveur du jeu
// Conserver la préférence IPv4 pour les deux serveurs sans refaire un démarrage Node à chaque lancement.
const SERVERS = ["immigreprod.pages.dev", "immigre-online.immigre-online.workers.dev"];
const routesFile = () => path.join(app.getPath("userData"), "routes.json");
function useRoutes() {
  let routes;
  try { routes = JSON.parse(fs.readFileSync(routesFile(), "utf8")); } catch { return; }
  if (!(routes.until > Date.now() && routes.until <= Date.now() + 3600000)) return;
  const rules = SERVERS.filter(host => net4(routes[host])).map(host => "MAP " + host + " " + routes[host]);
  if (rules.length) app.commandLine.appendSwitch("host-resolver-rules", rules.join(","));
}
const net4 = ip => require("node:net").isIPv4(ip);
async function refreshRoutes() {
  if (flag) return;
  const routes = { until: Date.now() + 3600000 };
  await Promise.all(SERVERS.map(async host => {
    try {
      const [record] = await require("node:dns").promises.resolve4(host, { ttl: true });
      if (net4(record.address)) {
        routes[host] = record.address;
        routes.until = Math.min(routes.until, Date.now() + record.ttl * 1000);
      }
    } catch {}
  }));
  if (Object.keys(routes).length > 1) await fs.promises.writeFile(routesFile(), JSON.stringify(routes)).catch(() => {});
}
if (!flag) useRoutes();

// ---------------------------------------------------------------- images par seconde
// Chromium suit la fréquence de l'écran (60 Hz le plus souvent). Pour viser 144 images par seconde sur un écran
// plus lent, il faut lever cette limite au lancement (le jeu plafonne ensuite lui-même à 144) : le choix est gardé
// dans reglages.json et vaut au prochain démarrage.
const SETTINGS = () => path.join(app.getPath("userData"), "reglages.json");
function loadSettings() {
  try { return JSON.parse(fs.readFileSync(SETTINGS(), "utf8")) || {}; } catch { return {}; }
}
const unlocked = Boolean(loadSettings().unlock);
if (unlocked) {
  app.commandLine.appendSwitch("disable-frame-rate-limit");
  app.commandLine.appendSwitch("disable-gpu-vsync");
}

// ---------------------------------------------------------------- les cartes gardées sur le disque
// Le jeu télécharge une fois, en fond, les décors et les sons de toutes les cartes (appli.js) ; le cache de l'appli
// les garde longtemps (keepMedia) et a la place qu'il faut pour eux (1 Go au plus).
app.commandLine.appendSwitch("disk-cache-size", String(1024 * 1024 * 1024));
const MEDIA = /\.(webp|png|jpe?g|gif|svg|mp3|m4a|ogg|wav|mp4|webm|glb|ttf|woff2?)$/i;
// Le site dit « une heure » pour ses images et ses sons. Dans l'appli : une semaine pour un fichier versionné (?v=…,
// changé à chaque nouvelle version), une heure pour les autres ; au-delà, il sert encore ce qu'il a tout de suite et
// vérifie en fond s'il y a du neuf (stale-while-revalidate).
function keepMedia(details, callback) {
  const url = parse(details.url);
  if (details.method !== "GET" || details.statusCode !== 200 || url?.origin !== ORIGIN || !MEDIA.test(url.pathname)) return callback({});
  const headers = {};
  for (const [name, value] of Object.entries(details.responseHeaders || {})) if (name.toLowerCase() !== "cache-control") headers[name] = value;
  headers["Cache-Control"] = [`public, max-age=${/[?&]v=/.test(url.search) ? 604800 : 3600}, stale-while-revalidate=2592000`];
  callback({ responseHeaders: headers });
}

// ---------------------------------------------------------------- où l'on peut aller dans la fenêtre
const parse = (url) => { try { return new URL(url); } catch { return null; } };
const inGame = (url) => url?.origin === ORIGIN && url.pathname.startsWith("/monde");
const page = (url) => (url?.protocol === "file:" ? path.basename(decodeURIComponent(url.pathname)) : "");
const isOffline = (url) => page(url) === "hors-ligne.html";
const isAppPage = (url) => isOffline(url) || page(url) === "connexion.html";
const allowed = (url) => inGame(url) || isAppPage(url);
// Tout le reste (le site, les liens) s'ouvre dans le vrai navigateur.
function outside(raw) {
  const url = parse(raw);
  if (url && (url.protocol === "https:" || url.protocol === "http:")) shell.openExternal(url.href);
}

// ---------------------------------------------------------------- taille et place de la fenêtre
const STATE = () => path.join(app.getPath("userData"), "fenetre.json");
function loadState() {
  try { return JSON.parse(fs.readFileSync(STATE(), "utf8")) || {}; } catch { return {}; }
}
function saveState() {
  if (desktop?.mini()) {
    if (win && !win.isDestroyed()) writeSettings({ miniBounds: win.getNormalBounds() });
    return;
  }
  if (!win || win.isDestroyed()) return;
  const state = { bounds: win.getNormalBounds(), maximized: win.isMaximized(), fullscreen: win.isFullScreen(), zoom: win.webContents.getZoomLevel() };
  try { fs.writeFileSync(STATE(), JSON.stringify(state)); } catch {}
}
const restoreBounds = bounds => placement.restore(bounds, screen.getAllDisplays(), screen.getPrimaryDisplay());
let displayTimer, wakeCount = 0;
function refreshDisplays() {
  clearTimeout(displayTimer);
  displayTimer = setTimeout(() => {
    if (!win || win.isDestroyed()) return;
    if (!win.isMaximized() && !win.isFullScreen() && !win.isMinimized()) {
      const bounds = win.getBounds(), next = desktop?.mini()
        ? placement.place(bounds, screen.getDisplayMatching(bounds).workArea, 384) : restoreBounds(bounds);
      if (Object.keys(next).some(key => Math.abs(next[key] - bounds[key]) > 1)) win.setBounds(next);
    }
    if (pet && !pet.isDestroyed() && win.isMinimized()) pet.setBounds(petBounds());
    pushState();
  }, 250);
}
function nextDisplay() {
  if (!win || win.isDestroyed() || win.isFullScreen() || win.isMaximized() || win.isMinimized()) return;
  const bounds = win.getBounds();
  const display = placement.target(screen.getAllDisplays(), screen.getDisplayMatching(bounds).id);
  if (!display) return;
  const area = display.workArea;
  const fit = placement.place(bounds, area, desktop?.mini() ? 384 : 960);
  fit.x = area.x + Math.max(0, Math.round((area.width - fit.width) / 2));
  fit.y = area.y + Math.max(0, Math.round((area.height - fit.height) / 2));
  win.setBounds(fit);
  pushState();
}

// ---------------------------------------------------------------- connexion au kompte
// Le jeu sans kompte s'arrête sur « Konnection requise » : l'appli montre plutôt sa page de connexion,
// puis revient au jeu. En cas de doute (le site ne répond pas), on reste dans le jeu.
async function connected() {
  try {
    // Seulement depuis le jeu lui-même (pas depuis une page d'erreur qui serait encore affichée).
    return await win.webContents.executeJavaScript(`!location.pathname.startsWith("/monde") || !location.protocol.startsWith("http") ? true
      : fetch("/api/community?view=session", { credentials: "same-origin", cache: "no-store" })
        .then((response) => (response.ok ? response.json() : null)).then((data) => !data || data.authenticated !== false).catch(() => true)`);
  } catch { return true; }
}
// Connexion ou création du kompte, comme le fait le site : le cookie de session reste dans l'appli.
function account(action, username, password) {
  return new Promise((resolve) => {
    const request = net.request({ method: "POST", url: new URL("/api/community", ORIGIN).href, useSessionCookies: true });
    request.setHeader("Content-Type", "application/json");
    let text = "";
    request.on("response", (response) => {
      response.on("data", (chunk) => { text += chunk; });
      response.on("end", () => {
        let data = {};
        try { data = JSON.parse(text); } catch {}
        if (response.statusCode < 300 && data.ok) resolve({ ok: true, name: data.user?.username || username });
        else resolve({ error: data.error || (response.statusCode === 429 ? "Trop d'essais : attends quelques minutes." : "Le site n'a pas répondu comme prévu.") });
      });
    });
    request.on("error", () => resolve({ error: "Pas de connexion au site. Vérifie internet." }));
    request.end(JSON.stringify({ action, username: String(username || "").slice(0, 24), password: String(password || "").slice(0, 200) }));
  });
}
ipcMain.handle("kafmonde:compte", async (event, { action, username, password } = {}) => {
  if (!isAppPage(parse(event.senderFrame?.url)) || !["login", "register"].includes(action)) return { error: "Action refusée." };
  const result = await account(action, username, password);
  if (result.ok) setTimeout(() => win?.webContents.loadURL(GAME.href), 350);
  return result;
});

// ---------------------------------------------------------------- le pont avec le jeu
// Le jeu (et seulement lui) peut demander une notification Windows, une pastille sur l'icône de la barre des tâches,
// faire clignoter la fenêtre, et passer en plein écran. Il reçoit l'état de la fenêtre pour caler son en-tête.
const fromGame = event => win && event.sender === win.webContents && event.senderFrame === win.webContents.mainFrame && inGame(parse(event.senderFrame?.url));
const memory = () => Math.round(app.getAppMetrics().reduce((n, m) => n + m.memory.workingSetSize, 0) / 1024);
ipcMain.handle("kafmonde:memory", event => fromGame(event) ? memory() : null);
function windowState() {
  if (!win || win.isDestroyed()) return null;
  const display = screen.getDisplayMatching(win.getBounds());
  const next = placement.target(screen.getAllDisplays(), display.id);
  return {
    ...desktop?.state(),
    fullscreen: win.isFullScreen(), maximized: win.isMaximized(), focused: win.isFocused(), bar: BAR_HEIGHT,
    onBattery: powerMonitor.isOnBatteryPower(), minimized: win.isMinimized(),
    displayHz: Math.round(display.displayFrequency || 60), scaleFactor: display.scaleFactor, unlocked, wakeCount,
    nextDisplay: next ? { width: next.size.width, height: next.size.height, hz: Math.round(next.displayFrequency || 60) } : null,
  };
}
// Windows annonce parfois la sortie du plein écran avant de l'avoir faite : on relit l'état un peu après.
let stateTimer = 0;
function pushState() {
  clearTimeout(stateTimer);
  stateTimer = setTimeout(() => {
    const state = windowState();
    if (state) win.webContents.send("kafmonde:state", state);
  }, 60);
}
ipcMain.handle("kafmonde:state", (event) => (fromGame(event) || isAppPage(parse(event.senderFrame?.url)) ? windowState() : null));
ipcMain.on("kafmonde:notify", (event, { title, body, tag } = {}) => {
  if (!fromGame(event) || !win || win.isFocused() || !Notification.isSupported()) return;
  const note = new Notification({ title: String(title || "Kafmonde").slice(0, 80), body: String(body || "").slice(0, 200), icon: ICON, silent: true });
  note.on("click", () => { if (win.isMinimized()) win.restore(); win.show(); win.focus(); win.webContents.send("kafmonde:open", String(tag || "")); });
  note.show();
});
ipcMain.on("kafmonde:badge", (event, { count, image } = {}) => {
  if (!fromGame(event) || !win) return;
  const n = Math.max(0, Math.min(99, count | 0));
  const icon = n && typeof image === "string" && image.startsWith("data:image/png;base64,") ? nativeImage.createFromDataURL(image) : null;
  if (MAC) {
    app.dock?.setBadge(n ? (n > 9 ? "9+" : String(n)) : "");
    if (n && !win.isFocused()) app.dock?.bounce("informational");
  } else {
    win.setOverlayIcon(icon && !icon.isEmpty() ? icon : null, n ? `${n} message${n > 1 ? "s" : ""}` : "");
    if (n && !win.isFocused()) win.flashFrame(true);
  }
  petCount = n;
  if (pet && !pet.isDestroyed()) pet.webContents.send("kafmonde:pet-count", n);
});
// hz : 30, 60, 144 ou 0 (l'écran). Renvoie { restart } quand il faut redémarrer pour que ça prenne.
ipcMain.handle("kafmonde:hz", (event, hz) => {
  if (!fromGame(event) || !win) return null;
  const value = [30, 60, 144].includes(Number(hz)) ? Number(hz) : 0;
  const screenHz = Math.round(screen.getDisplayMatching(win.getBounds())?.displayFrequency || 60);
  const unlock = value > screenHz + 2;
  try { fs.writeFileSync(SETTINGS(), JSON.stringify({ ...loadSettings(), hz: value, unlock })); } catch {}
  return { restart: unlock && !unlocked, screenHz };
});
ipcMain.on("kafmonde:relaunch", (event) => {
  if (!fromGame(event)) return;
  app.relaunch();
  app.exit(0);
});
ipcMain.on("kafmonde:window", (event, action) => {
  if (!(fromGame(event) || isAppPage(parse(event.senderFrame?.url))) || !win) return;
  if (desktop?.mini() && ["fullscreen", "maximize"].includes(action)) return desktop.toggle(false);
  if (action === "fullscreen") win.setFullScreen(!win.isFullScreen());
  else if (action === "next-display" && fromGame(event)) nextDisplay();
  else if (action === "minimize") win.minimize();
  else if (action === "maximize") (win.isMaximized() ? win.unmaximize() : win.maximize());
  else if (action === "devtools") win.webContents.toggleDevTools();
});

// ---------------------------------------------------------------- le perso sur le bureau
// Appli réduite : le perso du joueur vit sur le bureau (monde/bureau.html, servie par le site, comme le jeu) : il marche
// sur la barre des tâches, on l'attrape, on le lance. Sa fenêtre est transparente, toujours devant, et couvre l'écran
// sans la barre des tâches (pour qu'on puisse le lancer partout). La souris la traverse, sauf sur le perso : un double
// clic ramène le jeu, un clic droit le range jusqu'à la prochaine fois. Réglage : reglages.json, pet.
// Cloudflare Pages sert /monde/bureau.html sous /monde/bureau (sans .html).
const PET_PAGE = /^\/monde\/bureau(\.html)?$/;
let pet = null;
let petCount = 0, requestPet = false;
// Où est le perso dans sa fenêtre ({ x, y, w, h, held }, dit par la page) ; la souris est-elle prise ?
// L'appli suit elle-même le curseur (30 fois par seconde) : sur le perso, la fenêtre prend la souris, ailleurs elle la
// laisse passer. (Laisser Windows transmettre les mouvements à une fenêtre qui les ignore ne marche pas partout.)
let petBox = null;
let petCatch = false;
let petTimer = 0, releasePet, lastPoint;
function discardPet() {
  if (pet && !pet.isDestroyed() && !pet.isVisible()) pet.destroy();
}
function petCursor() {
  if (!pet || pet.isDestroyed() || !pet.isVisible()) return;
  const point = screen.getCursorScreenPoint();
  const bounds = pet.getBounds();
  const x = point.x - bounds.x, y = point.y - bounds.y;
  const box = petBox;
  const inside = Boolean(box && (box.held || (x >= box.x && x <= box.x + box.w && y >= box.y && y <= box.y + box.h)));
  if (inside !== petCatch) {
    petCatch = inside;
    pet.setIgnoreMouseEvents(!inside);
  }
  if (lastPoint && lastPoint.x === x && lastPoint.y === y && lastPoint.inside === inside) return;
  lastPoint = { x, y, inside };
  pet.webContents.send("kafmonde:pet-mouse", lastPoint);
}
function followCursor(on) {
  clearTimeout(petTimer);
  lastPoint = null;
  const poll = () => {
    const previous = lastPoint;
    petCursor();
    petTimer = setTimeout(poll, previous === lastPoint && !petCatch ? 85 : 33);
  };
  if (on) poll();
  if (!on) petCatch = false;
}
const petOn = () => loadSettings().pet !== false;
const fromPet = (event) => {
  const url = parse(event.senderFrame?.url);
  return pet && event.sender === pet.webContents && event.senderFrame === pet.webContents.mainFrame && url?.origin === ORIGIN && PET_PAGE.test(url.pathname);
};
function petBounds() {
  const area = screen.getDisplayMatching(win.getNormalBounds()).workArea;
  return { x: area.x, y: area.y, width: area.width, height: area.height };
}
async function showPet(force = false) {
  if (!win || (!petOn() && !force) || !inGame(parse(win.webContents.getURL()))) return;
  let look = null;
  try { look = JSON.parse(await win.webContents.executeJavaScript("JSON.stringify(window.WorldLook?.get?.() || null)")); } catch {}
  // Le temps de lire son apparence, il a pu revenir sur la fenêtre.
  if (!win || !win.isMinimized()) return;
  desktop?.menu();
  clearTimeout(releasePet);
  const bounds = petBounds();
  if (pet && !pet.isDestroyed()) {
    pet.setBounds(bounds);
    pet.webContents.send("kafmonde:pet-show", { look, count: petCount });
    pet.showInactive();
    followCursor(true);
    return;
  }
  pet = new BrowserWindow({
    ...bounds, show: false, frame: false, transparent: true, backgroundColor: "#00000000", hasShadow: false,
    resizable: false, movable: false, minimizable: false, maximizable: false, fullscreenable: false,
    skipTaskbar: true, focusable: false, title: "Kafmonde", icon: ICON,
    webPreferences: { preload: path.join(__dirname, "preload.js"), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false },
  });
  pet.setAlwaysOnTop(true, "floating");
  pet.setIgnoreMouseEvents(true);
  const wc = pet.webContents;
  wc.on("will-navigate", (event) => event.preventDefault());
  wc.setWindowOpenHandler(() => ({ action: "deny" }));
  wc.on("context-menu", (event) => event.preventDefault());
  // Le site injoignable : pas de perso, rien d'autre.
  wc.on("did-fail-load", (event, code, description, url, mainFrame) => { if (mainFrame) hidePet(); });
  pet.once("ready-to-show", () => { if (pet && win?.isMinimized()) { pet.showInactive(); followCursor(true); } });
  pet.on("closed", () => { pet = null; petBox = null; followCursor(false); });
  const url = new URL("/monde/bureau.html", ORIGIN);
  url.searchParams.set("look", JSON.stringify(look || {}));
  url.searchParams.set("n", String(petCount));
  wc.loadURL(url.href);
}
function hidePet() {
  followCursor(false);
  if (pet && !pet.isDestroyed()) {
    pet.setIgnoreMouseEvents(true);
    pet.setFocusable(false);
    pet.hide();
    desktop?.menu();
    clearTimeout(releasePet);
    releasePet = setTimeout(discardPet, 120000);
  }
}
function backToGame() {
  hidePet();
  if (!win) return;
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
}
ipcMain.on("kafmonde:pet", (event, action) => {
  if (!fromPet(event) || !pet || pet.isDestroyed()) return;
  if (action === "open") backToGame();
  else if (action === "hide") hidePet();
});
ipcMain.on("kafmonde:pet-box", (event, box) => {
  if (!fromPet(event) || !box || typeof box !== "object") return;
  const n = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
  petBox = { x: n(box.x), y: n(box.y), w: n(box.w), h: n(box.h), held: Boolean(box.held) };
});
ipcMain.handle("kafmonde:type", (event, on) => {
  if (!fromPet(event) || !pet.isVisible()) return false;
  pet.setFocusable(on === true);
  if (on) pet.focus();
  return true;
});
ipcMain.handle("kafmonde:edge", async event => {
  if (!fromPet(event) || !pet.isVisible()) return null;
  const helper = path.join(app.isPackaged ? process.resourcesPath : path.join(__dirname, "build"), "edge", MAC ? "edge" : "edge.exe");
  const rect = await new Promise(resolve => {
    require("node:child_process").execFile(helper, [String(process.pid)], { windowsHide: true, timeout: 1200, maxBuffer: 128 },
      (err, output) => resolve(err ? [] : output.trim().split(" ").map(Number)));
  });
  if (rect.length !== 3 || !rect.every(Number.isFinite) || !pet || !pet.isVisible()) return null;
  const area = pet.getBounds();
  const point = (x, y) => MAC ? { x, y } : screen.screenToDipPoint({ x, y });
  const a = point(rect[0], rect[1]), b = point(rect[2], rect[1]);
  return { left: a.x - area.x, right: b.x - area.x, top: a.y - area.y };
});
// Le relais entre le jeu et le perso : le jeu lui raconte ce qui se passe (un ami arrive, une lettre, ce qu'il y a dans
// le sac…), le perso demande des choses au jeu (le sac, manger). Des messages courts { type, data }, qui ne changent pas
// l'appli : de nouvelles idées passent par le site.
function petMessage(raw) {
  const type = String(raw?.type || "").slice(0, 24);
  if (!/^[a-z-]+$/.test(type)) return null;
  let data = {};
  try {
    const text = JSON.stringify(raw?.data ?? {});
    if (text.length > 8000) return null;
    data = JSON.parse(text);
  } catch { return null; }
  return { type, data };
}
ipcMain.on("kafmonde:pet-event", (event, raw) => {
  const message = petMessage(raw);
  if (!message || !fromGame(event) || fromPet(event) || !pet || pet.isDestroyed()) return;
  pet.webContents.send("kafmonde:pet-event", message);
});
ipcMain.on("kafmonde:pet-ask", (event, raw) => {
  const message = petMessage(raw);
  if (!message || !fromPet(event) || !win) return;
  // Ce qui se répond dans le jeu ouvert (les amis, répondre à une lettre) ramène d'abord le jeu.
  if (message.data?.open) backToGame();
  win.webContents.send("kafmonde:pet-ask", message);
});
// Le réglage, depuis le jeu : on (true/false) pour le changer ; renvoie l'état.
ipcMain.handle("kafmonde:pet-setting", (event, on) => {
  if (!fromGame(event)) return null;
  if (typeof on === "boolean") {
    try { fs.writeFileSync(SETTINGS(), JSON.stringify({ ...loadSettings(), pet: on })); } catch {}
    if (!on && pet && !pet.isDestroyed()) pet.destroy();
  }
  return petOn();
});

// ---------------------------------------------------------------- touches
function keys(event, input) {
  if (input.type !== "keyDown") return;
  const wc = win.webContents, ctrl = input.control || input.meta, key = input.key.length === 1 ? input.key.toLowerCase() : input.key;
  const act = (fn) => { event.preventDefault(); fn(); };
  if (ctrl && input.shift && key === "m" && !input.isAutoRepeat && inGame(parse(wc.getURL()))) return act(() => desktop.toggle(!desktop.mini()));
  if (desktop.mini() && key === "F11") return act(() => desktop.toggle(false));
  if (desktop.mini() && ctrl && ["+", "=", "-", "0"].includes(key)) return event.preventDefault();
  if (key === "F5" || (ctrl && key === "r")) act(() => reload(input.shift || (ctrl && key === "F5")));
  else if (key === "F11") act(() => win.setFullScreen(!win.isFullScreen()));
  else if (ctrl && (key === "+" || key === "=")) act(() => wc.setZoomLevel(Math.min(3, wc.getZoomLevel() + 0.5)));
  else if (ctrl && key === "-") act(() => wc.setZoomLevel(Math.max(-3, wc.getZoomLevel() - 0.5)));
  else if (ctrl && key === "0") act(() => wc.setZoomLevel(0));
  else if (key === "F12" || (ctrl && input.shift && key === "i")) act(() => wc.toggleDevTools());
}
function reload(hard = false) {
  const wc = win.webContents;
  if (isAppPage(parse(wc.getURL()))) wc.loadURL(GAME.href);
  else if (hard) wc.reloadIgnoringCache();
  else wc.reload();
}

// ---------------------------------------------------------------- la fenêtre
const MIN_W = 960;
function createWindow() {
  const saved = loadState();
  // Les cartes sont en 16:9 : la fenêtre aussi, pour que la carte entière la remplisse sans être rognée ni aplatie.
  const place = restoreBounds(saved.bounds);
  win = new BrowserWindow({
    ...place,
    minWidth: MIN_W, minHeight: Math.round(MIN_W * 9 / 16), show: false, title: "Kafmonde", backgroundColor: BACKGROUND,
    icon: ICON, autoHideMenuBar: true,
    ...(MAC ? { titleBarStyle: "hidden", trafficLightPosition: { x: 16, y: 17 } } : { titleBarStyle: "hidden", titleBarOverlay: BAR }),
    webPreferences: {
      preload: path.join(__dirname, "preload.js"), additionalArguments: [`--kafmonde-version=${app.getVersion()}`],
      contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false, autoplayPolicy: "no-user-gesture-required",
    },
  });
  win.setAspectRatio(16 / 9);
  // Sous Windows, la création avec barre superposée peut rogner 1 ou 2 pixels.
  // Réappliquer les dimensions en coordonnées écran évite cette perte à chaque lancement.
  if (!MAC) win.setBounds(place);
  // Agrandie, elle garde la barre des tâches (le jeu prolonge les bords de la carte dans ce qui dépasse du 16:9).
  if (saved.maximized) win.maximize();
  if (saved.fullscreen) win.setFullScreen(true);
  autoPet = app.isPackaged && !flag && (process.argv.includes("--bureau") || (MAC && app.getLoginItemSettings().wasOpenedAtLogin));
  if (!autoPet) win.show();

  const wc = win.webContents;
  desktop = require("./desktop")(win, {
    icon: ICON, valid: fromGame, back: backToGame, write: writeSettings, settings: loadSettings,
    sync: pushState, save: saveState, restore: restoreBounds, memory, quitting: () => quitting,
    inGame: () => inGame(parse(wc.getURL())),
    visible: () => pet?.isVisible(), pet: () => {
      if (!inGame(parse(wc.getURL()))) return backToGame();
      if (pet?.isVisible()) hidePet();
      else if (win.isMinimized()) showPet(true);
      else { requestPet = true; win.minimize(); }
    },
    reload: () => wc.loadURL(GAME.href).catch(() => {}),
    flush: () => inGame(parse(wc.getURL())) && !wc.isCrashed()
      ? wc.executeJavaScript('localStorage.removeItem("kafapp-cartes"); window.WorldCompte?.push()').catch(() => {}) : null,
    check: () => manualCheck ? manualCheck() : "La vérification sera disponible dans quelques secondes."
  });
  wc.on("before-input-event", keys);
  wc.on("will-navigate", (event, url) => { if (!allowed(parse(url))) { event.preventDefault(); outside(url); } });
  wc.on("will-redirect", (event, url) => { if (!allowed(parse(url))) { event.preventDefault(); outside(url); } });
  wc.setWindowOpenHandler(({ url }) => { outside(url); return { action: "deny" }; });
  // Pas de réseau, site injoignable : une petite page qui réessaie toute seule.
  wc.on("did-fail-load", (event, code, description, url, mainFrame) => {
    if (!mainFrame || code === -3 || isOffline(parse(url))) return; // -3 : remplacé par une autre navigation
    if (autoPet) { autoPet = false; win.show(); }
    if (code === -400 || code === -402) {
      if (!wc.repaired) {
        wc.repaired = true;
        session.defaultSession.clearCache().then(() => wc.loadURL(GAME.href)).catch(() => wc.loadFile(OFFLINE, { query: { u: GAME.href } }));
        return;
      }
    }
    wc.loadFile(OFFLINE, { query: { u: allowed(parse(url)) ? url : GAME.href } });
  });
  // Le zoom gardé, remis une fois sur le jeu (il suit ensuite les rechargements).
  let zoom = Number.isFinite(saved.zoom) ? saved.zoom : null;
  wc.on("did-finish-load", async () => {
    const url = parse(wc.getURL());
    if (zoom !== null && inGame(url)) { wc.setZoomLevel(zoom); zoom = null; }
    if (!inGame(url)) return;
    if (pet && !pet.isDestroyed()) pet.destroy();
    const ok = await connected();
    if (!win || !inGame(parse(wc.getURL()))) return;
    if (!ok) {
      autoPet = false;
      if (desktop.mini()) await desktop.toggle(false);
      win.show();
      wc.loadFile(LOGIN);
    } else if (win.isMinimized()) {
      showPet().catch(() => {});
    } else if (autoPet) {
      autoPet = false;
      requestPet = true;
      win.showInactive();
      win.minimize();
    }
  });
  // Copier-coller au clic droit dans le tchat ; rien sur le jeu.
  wc.on("context-menu", (event, params) => {
    const items = params.isEditable
      ? [{ role: "cut", label: "Couper" }, { role: "copy", label: "Copier" }, { role: "paste", label: "Coller" }, { type: "separator" }, { role: "selectAll", label: "Tout sélectionner" }]
      : params.selectionText.trim() ? [{ role: "copy", label: "Copier" }] : [];
    if (items.length) Menu.buildFromTemplate(items).popup({ window: win });
  });

  let saveTimer = 0;
  const later = () => { clearTimeout(saveTimer); saveTimer = setTimeout(saveState, 800); };
  for (const name of ["resize", "move", "maximize", "unmaximize", "enter-full-screen", "leave-full-screen"]) win.on(name, later);
  for (const name of ["maximize", "unmaximize", "enter-full-screen", "leave-full-screen", "focus", "blur", "resize"]) win.on(name, pushState);
  // Revenir sur la fenêtre éteint le clignotement de la barre des tâches.
  win.on("focus", () => { if (!MAC) win.flashFrame(false); hidePet(); });
  // Réduite : son perso sort sur la barre des tâches ; revenue, il rentre.
  win.on("minimize", () => { pushState(); showPet(requestPet).catch(() => {}); requestPet = false; });
  win.on("restore", hidePet);
  win.on("restore", refreshDisplays);
  win.on("move", pushState);
  wc.on("zoom-changed", later);
  win.on("close", saveState);
  win.on("closed", () => {
    win = null;
    if (pet && !pet.isDestroyed()) pet.destroy();
  });

  wc.loadURL(GAME.href);
}

// ---------------------------------------------------------------- mises à jour de l'appli
// Elle lit latest.yml dans la dernière Release GitHub ; sans réseau ou sans Release, rien ne se passe.
function updates() {
  if (!app.isPackaged || flag) { manualCheck = () => "Version de test locale."; return; }
  if (MAC) return macUpdates();
  const { autoUpdater } = require("electron-updater");
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.on("error", () => {});
  autoUpdater.on("update-downloaded", async (info) => {
    if (!win) return;
    const { response } = await dialog.showMessageBox(win, {
      type: "info", title: "Kafmonde", buttons: ["Redémarrer", "Plus tard"], defaultId: 0, cancelId: 1,
      message: `La version ${info.version} de l'appli Kafmonde est prête.`,
      detail: "Elle s'installe en redémarrant l'appli, ou toute seule la prochaine fois que tu la fermes.",
    });
    if (response === 0) autoUpdater.quitAndInstall(true, true);
  });
  manualCheck = async () => {
    const result = await autoUpdater.checkForUpdates();
    if (!result) return "Vérification indisponible.";
    return result?.isUpdateAvailable ? "Mise à jour en téléchargement." : "Ton application est à jour.";
  };
  const check = () => manualCheck().catch(() => {});
  check();
  setInterval(check, UPDATE_EVERY);
}

// Sur Mac, l'appli n'est pas signée par Apple : elle ne peut pas se remplacer toute seule. Elle regarde la version de la
// dernière Release (le latest.yml de Windows, même numéro) et propose de télécharger la nouvelle.
function macUpdates() {
  let told = "";
  const newer = (a, b) => {
    const x = a.split(".").map(Number), y = b.split(".").map(Number);
    for (let i = 0; i < 3; i += 1) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
    return false;
  };
  const check = async (manual = false) => {
    try {
      const response = await net.fetch(RELEASE + "latest.yml", { cache: "no-store", signal: AbortSignal.timeout(8000) });
      const version = /^version:\s*([\d.]+)/m.exec(await response.text())?.[1];
      if (!version || !win) return "Vérification indisponible.";
      if (!newer(version, app.getVersion())) return "Ton application est à jour.";
      if (!manual && version === told) return;
      told = version;
      const { response: choice } = await dialog.showMessageBox(win, {
        type: "info", title: "Kafmonde", buttons: ["Télécharger", "Plus tard"], defaultId: 0, cancelId: 1,
        message: `La version ${version} de l'appli Kafmonde est sortie.`,
        detail: "Télécharge-la, puis glisse Kafmonde dans Applications pour remplacer l'ancienne.",
      });
      if (choice === 0) await downloadMac();
      return "Version " + version + " disponible.";
    } catch { return "Vérification indisponible."; }
  };
  manualCheck = () => check(true);
  check();
  setInterval(check, UPDATE_EVERY);
}

// Le menu de l'appli sur Mac (sans lui, Cmd+Q, Cmd+C et Cmd+V ne marchent pas). Sur Windows, aucun menu.
function macMenu() {
  return Menu.buildFromTemplate([
    { label: "Kafmonde", submenu: [
      { role: "about", label: "À propos de Kafmonde" }, { type: "separator" },
      { role: "hide", label: "Masquer Kafmonde" }, { role: "hideOthers", label: "Masquer les autres" }, { role: "unhide", label: "Tout afficher" },
      { type: "separator" }, { role: "quit", label: "Quitter Kafmonde" },
    ] },
    { label: "Édition", submenu: [
      { role: "undo", label: "Annuler" }, { role: "redo", label: "Rétablir" }, { type: "separator" },
      { role: "cut", label: "Couper" }, { role: "copy", label: "Copier" }, { role: "paste", label: "Coller" }, { role: "selectAll", label: "Tout sélectionner" },
    ] },
    { label: "Fenêtre", submenu: [
      { role: "minimize", label: "Placer dans le Dock" }, { role: "zoom", label: "Agrandir" },
      { role: "togglefullscreen", label: "Plein écran" }, { type: "separator" }, { role: "front", label: "Tout ramener au premier plan" },
    ] },
  ]);
}

// ---------------------------------------------------------------- démarrage
// Une seule fenêtre : relancer l'appli ramène celle qui est ouverte.
if (!app.requestSingleInstanceLock()) app.quit();
else {
  if (!MAC) app.setAppUserModelId("fr.immigreprod.kafmonde");
  Menu.setApplicationMenu(MAC ? macMenu() : null);
  app.on("second-instance", () => {
    if (!win) return;
    backToGame();
  });
  app.whenReady().then(() => {
    // Le jeu n'a besoin ni du micro, ni de la caméra, ni de la position.
    session.defaultSession.setPermissionRequestHandler((contents, permission, callback) => callback(["fullscreen", "clipboard-sanitized-write"].includes(permission)));
    session.defaultSession.webRequest.onHeadersReceived({ urls: ["*://*/*"] }, keepMedia);
    // L'icône du Dock suit celle de la saison (bonnet de Noël en décembre).
    if (MAC) app.dock?.setIcon(ICON);
    for (const event of ["display-added", "display-removed", "display-metrics-changed"]) screen.on(event, refreshDisplays);
    powerMonitor.on("on-ac", pushState);
    powerMonitor.on("on-battery", pushState);
    powerMonitor.on("resume", () => { wakeCount++; refreshDisplays(); refreshRoutes(); });
    createWindow();
    refreshRoutes();
    setInterval(refreshRoutes, 240000);
    setTimeout(updates, 10000);
  });
  app.on("window-all-closed", () => app.quit());
}
