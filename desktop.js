"use strict";
const { app, Menu, Tray, nativeImage, dialog, ipcMain, session, screen } = require("electron");
const fs = require("node:fs/promises");
const { place } = require("./placement");

// Conserve le même WebContents dans les deux tailles. La géométrie normale reste indépendante.
module.exports = function desktop(win, host) {
  let normal, tray, profile = {}, timer, crashed = [], changing = false;
  let opacity = Math.max(.45, Math.min(1, Number(host.settings().opacity) || 1));
  const game = () => win.webContents;
  const mini = () => Boolean(normal);
  const post = tag => { if (!win.isDestroyed()) game().send("kafmonde:open", tag); };
  const boot = () => app.isPackaged && app.getLoginItemSettings(process.platform === "win32" ? { args: ["--bureau"] } : {}).openAtLogin;
  let startup = boot();
  const state = () => ({ mini: mini(), opacity, startup, installed: app.isPackaged });
  const sync = () => { host.sync(); menu(); };
  async function toggle(on) {
    if (changing || on === mini() || win.isDestroyed()) return state();
    changing = true;
    try {
      if (win.isMinimized()) win.restore();
      if (on) {
        const bounds = win.getNormalBounds();
        const display = screen.getDisplayMatching(win.getBounds());
        const area = display.workArea;
        host.save();
        normal = { bounds, max: win.isMaximized(), full: win.isFullScreen(), zoom: game().getZoomLevel() };
        if (normal.full) {
          await new Promise(resolve => {
            const done = () => { clearTimeout(timeout); win.removeListener("leave-full-screen", done); resolve(); };
            const timeout = setTimeout(done, 1800);
            win.once("leave-full-screen", done);
            win.setFullScreen(false);
          });
          if (win.isFullScreen()) { normal = null; return state(); }
        }
        if (win.isMaximized()) win.unmaximize();
        win.setMinimumSize(384, 216);
        win.setMaximizable(false);
        game().setZoomLevel(0);
        const saved = host.settings().miniBounds;
        const start = { x: area.x + area.width - 538, y: area.y + area.height - 310, width: 512, height: 288 };
        win.setBounds(place(saved || start, area, 384));
        win.setAlwaysOnTop(true, "floating");
        win.setOpacity(opacity);
      } else {
        const previous = normal;
        host.write({ miniBounds: win.getNormalBounds() });
        win.setAlwaysOnTop(false);
        win.setOpacity(1);
        win.setMaximizable(true);
        win.setMinimumSize(960, 540);
        const fit = host.restore(previous.bounds);
        if (fit.width === previous.bounds.width && Math.abs(fit.height - previous.bounds.height) <= 2) fit.height = previous.bounds.height;
        win.setBounds(fit);
        game().setZoomLevel(previous.zoom);
        normal = null;
        if (previous.max) win.maximize();
        if (previous.full) win.setFullScreen(true);
      }
      sync();
      return state();
    } finally { changing = false; }
  }
  async function open(compact, tag) {
    host.back();
    if (!host.inGame()) { menu(); return; }
    await toggle(compact);
    if (tag) post(tag);
  }
  const action = async name => {
    if (name === "check") return host.check();
    if (name === "repair") {
      const { response } = await dialog.showMessageBox(win, {
        type: "question", buttons: ["Annuler", "Réparer et recharger"], defaultId: 0, cancelId: 0,
        message: "Reconstruire le cache du Kafmonde ?",
        detail: "Les images et les sons seront téléchargés à nouveau. Ton compte, ton sac et tes réglages sont conservés."
      });
      if (!response) return;
      await host.flush();
      await session.defaultSession.clearCache();
      host.reload();
      return "Cache reconstruit";
    }
    if (name === "report") {
      const file = await dialog.showSaveDialog(win, { title: "Exporter le diagnostic", defaultPath: "Kafmonde-diagnostic.json", filters: [{name:"JSON", extensions:["json"]}] });
      if (file.canceled || !file.filePath) return;
      // Aucun identifiant, texte du tchat, chemin personnel, URL ou cookie.
      const display = screen.getDisplayMatching(win.getBounds());
      const report = { version: app.getVersion(), systeme: process.platform, architecture: process.arch,
        date: new Date().toISOString(), electron: process.versions.electron, mini: mini(),
        ecran: display.size, hz: display.displayFrequency, echelle: display.scaleFactor,
        memoireMo: host.memory(), cacheMo: Math.round(await session.defaultSession.getCacheSize() / 1048576),
        fps: profile.fps, pingMs: profile.ping, incidents: crashed.slice(-10) };
      await fs.writeFile(file.filePath, JSON.stringify(report, null, 2));
      return "Diagnostic enregistré";
    }
  };
  function menu() {
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (!tray || tray.isDestroyed() || win.isDestroyed()) return;
      const label = (profile.name || "Kafmonde").replaceAll("&", "&&");
      const items = [
        { label, icon: profile.avatar, enabled: false },
        { label: "Faim " + (profile.food ?? "–") + " %    •    Soif " + (profile.thirst ?? "–") + " %", enabled: false },
        { label: "Amis en ligne  ·  " + (profile.online ?? 0), click: () => open(false, "friends") },
        { label: "Chuchotements  ·  " + (profile.unread ?? 0), click: () => open(false, "inbox") },
        { type: "separator" },
        { label: "Ouvrir le Kafmonde", click: () => open(false) },
        { label: "Mini-Kafmonde", type: "checkbox", checked: mini(), click: () => open(!mini()) },
        { label: host.visible() ? "Ranger le personnage" : "Afficher le personnage", click: host.pet },
        { label: "Ne pas déranger", type: "checkbox", checked: !!profile.quiet, click: () => post("quiet") },
        { type: "separator" },
        { label: "Réglages et dépannage", click: () => open(false, "settings") },
        { label: "Quitter Kafmonde", click: () => app.quit() }
      ];
      tray.setContextMenu(Menu.buildFromTemplate(items));
    }, 100);
  }
  function recover(reason) {
    if (win.isDestroyed() || host.quitting()) return;
    crashed.push({ reason, at: Date.now() });
    crashed = crashed.slice(-10);
    if (crashed.filter(c => Date.now() - c.at < 60000).length <= 2) {
      setTimeout(() => { if (!win.isDestroyed() && !host.quitting()) host.reload(); }, 600);
    } else {
      dialog.showMessageBox(win, { message: "Le jeu s’est arrêté plusieurs fois.", buttons: ["Recharger", "Réparer le cache", "Fermer"], cancelId: 2 })
        .then(({response}) => response === 1 ? action("repair") : response === 0 ? host.reload() : win.close());
    }
  }
  game().on("render-process-gone", (_, details) => { if (details.reason !== "clean-exit") recover(details.reason); });

  ipcMain.handle("kafmonde:mini", (e, on) => host.valid(e) ? toggle(!!on) : null);
  ipcMain.handle("kafmonde:desktop", async (e, name, value) => {
    if (!host.valid(e)) return;
    try {
      if (name === "opacity" && Number.isFinite(value)) {
        opacity = Math.max(.45, Math.min(1, value));
        if (mini()) win.setOpacity(opacity);
        host.write({ opacity });
        return state();
      }
      if (name === "startup" && app.isPackaged && typeof value === "boolean") {
        app.setLoginItemSettings({ openAtLogin: value, ...(process.platform === "win32" && { args: ["--bureau"] }) });
        startup = boot();
        return state();
      }
      if (["check","repair","report"].includes(name)) return await action(name);
    } catch { return "Action indisponible. Réessaie dans un instant."; }
  });
  ipcMain.on("kafmonde:profile", (e, p) => {
    if (!host.valid(e) || !p) return;
    const clamp = (n, max) => Math.min(max, Math.max(0, n | 0));
    const old = JSON.stringify([profile.name,profile.food,profile.thirst,profile.online,profile.unread,profile.quiet]);
    profile.name = String(p.name || "").slice(0, 30);
    for (const k of ["food","thirst","online","unread","fps","ping"]) profile[k] = clamp(p[k], k === "food" || k === "thirst" ? 100 : 9999);
    profile.quiet = !!p.quiet;
    if (typeof p.avatar === "string" && p.avatar.startsWith("data:image/png;base64,") && p.avatar.length < 64000) {
      const avatar = nativeImage.createFromDataURL(p.avatar);
      if (!avatar.isEmpty()) profile.avatar = avatar.resize({ width: 24, height: 24 });
    }
    if (p.avatar || old !== JSON.stringify([profile.name,profile.food,profile.thirst,profile.online,profile.unread,profile.quiet])) menu();
  });
  tray = new Tray(nativeImage.createFromPath(host.icon).resize({width:18,height:18}));
  tray.setToolTip("Kafmonde");
  if (process.platform === "win32") tray.on("click", () => tray.popUpContextMenu());
  menu();
  win.on("closed", () => { clearTimeout(timer); tray.destroy(); });
  return { mini, toggle, state, menu };
};
