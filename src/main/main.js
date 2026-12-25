const { app, BrowserWindow, ipcMain, dialog, Menu, Tray, nativeImage, nativeTheme, net, shell, session } = require("electron");
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");
const AdmZip = require("adm-zip");
const { pathToFileURL } = require("url");

const config = require("./config");
const db = require("./db");
const updater = require("./updater");
const online = require("./online");
const musicscan = require("./musicscan");

let win = null;
let tray = null;
// Au démarrage de l'ordinateur, Windows relance l'application avec cet argument : elle reste alors dans la zone de notification
const LOGIN_OPTIONS = { args: ["--hidden"] };
const startHidden = process.argv.includes("--hidden") || (process.platform === "darwin" && app.getLoginItemSettings().wasOpenedAtLogin);

let quitting = false; // vrai quand l'utilisateur quitte vraiment l'application

const iconFile = () =>
  path.join(__dirname, "../../build", process.platform === "win32" ? "icon.ico" : "icon.png");

function showWindow() {
  if (!win || win.isDestroyed()) return createWindow();
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", showWindow);
}

app.on("before-quit", () => {
  quitting = true;
});

/* ---------- Données locales : pochettes téléchargées ---------- */

const coversDir = () => path.join(app.getPath("userData"), "covers");
const dbFile = () => path.join(app.getPath("userData"), "vega.db");

// Supprime les pochettes qui ne sont plus rattachées à aucun morceau
function cleanupCovers() {
  try {
    const used = new Set(db.api.coverFiles());
    for (const f of fs.readdirSync(coversDir())) if (db.COVER_RE.test(f) && !used.has(f)) fs.unlinkSync(path.join(coversDir(), f));
  } catch (e) {
    console.error("[pochettes] ménage impossible :", e.message);
  }
}

/* ---------- Réseau (uniquement depuis cette partie : l'interface n'a aucun accès direct à Internet) ---------- */

async function netFetch(url, asBuffer) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 10000);
  try {
    const r = await net.fetch(url, { signal: ctrl.signal, headers: { "User-Agent": `Vega/${app.getVersion()} (https://github.com/Pajamhara/vega)` } });
    if (!r.ok) throw new Error(`Le service a répondu par une erreur (${r.status}).`);
    return asBuffer ? Buffer.from(await r.arrayBuffer()) : await r.json();
  } catch (e) {
    if (e.name === "AbortError") throw new Error("Le service ne répond pas. Réessaie dans un instant.");
    if (/net::|fetch failed|ENOTFOUND|ECONN/i.test(String(e.message))) throw new Error("Impossible de joindre le service : vérifie ta connexion Internet.");
    throw e;
  } finally {
    clearTimeout(timer);
  }
}
const fetchJson = (url) => netFetch(url, false);

// Comme netFetch, mais renvoie { ok, status, json } même en cas d'erreur HTTP (pour lire le motif de l'API YouTube)
async function netFetchRaw(url) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 10000);
  try {
    const r = await net.fetch(url, { signal: ctrl.signal, headers: { "User-Agent": `Vega/${app.getVersion()} (https://github.com/Pajamhara/vega)` } });
    let json = null;
    try { json = await r.json(); } catch { /* corps vide ou non JSON */ }
    return { ok: r.ok, status: r.status, json };
  } catch (e) {
    if (e.name === "AbortError") throw new Error("Le service ne répond pas. Réessaie dans un instant.");
    throw new Error("Impossible de joindre le service : vérifie ta connexion Internet.");
  } finally {
    clearTimeout(timer);
  }
}

// Adresse du projet, utilisée pour identifier Vega auprès de YouTube (lecteur intégré)
const repoUrl = (() => {
  try {
    const r = require("../../package.json").repository;
    const m = ((typeof r === "string" ? r : r && r.url) || "").match(/github\.com[/:]([^/]+\/[^/.]+)/);
    return m ? `https://github.com/${m[1]}` : null;
  } catch { return null; }
})() || "https://github.com/Pajamhara/vega";

// La clé API YouTube reste dans ce processus : l'interface sait seulement si elle existe
const publicConfig = () => { const { youtubeApiKey, ...rest } = config.get(); return { ...rest, hasYoutubeKey: !!youtubeApiKey }; };

// Fenêtre de secours pour les vidéos dont le propriétaire interdit la lecture intégrée
let videoWin = null;
function openVideoWindow(videoId) {
  if (!/^[A-Za-z0-9_-]{11}$/.test(String(videoId))) throw new Error("Vidéo invalide.");
  const url = `https://www.youtube.com/watch?v=${videoId}`;
  if (videoWin && !videoWin.isDestroyed()) { videoWin.loadURL(url); videoWin.focus(); return; }
  const allowed = (u) => { try { return /(^|\.)(youtube\.com|google\.com|googlevideo\.com|gstatic\.com|ytimg\.com)$/.test(new URL(u).hostname); } catch { return false; } };
  videoWin = new BrowserWindow({
    width: 1000, height: 620, title: "Vega — vidéo", autoHideMenuBar: true, backgroundColor: "#000000",
    webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, partition: "persist:vega-youtube" },
  });
  videoWin.setMenuBarVisibility(false);
  videoWin.webContents.setWindowOpenHandler(({ url: u }) => { if (/^https:\/\//.test(u) && !allowed(u)) shell.openExternal(u); return { action: "deny" }; });
  videoWin.webContents.on("will-navigate", (e, u) => { if (!allowed(u)) { e.preventDefault(); if (/^https:\/\//.test(u)) shell.openExternal(u); } });
  videoWin.on("closed", () => { videoWin = null; });
  videoWin.loadURL(url);
}

async function downloadCover(url) {
  if (!online.coverUrlOk(url)) throw new Error("Pochette non autorisée.");
  const buf = await netFetch(url, true);
  const jpg = buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  const png = buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  if ((!jpg && !png) || buf.length > 4 * 1024 * 1024) throw new Error("Pochette invalide.");
  const name = `${crypto.randomUUID()}.${png ? "png" : "jpg"}`;
  fs.mkdirSync(coversDir(), { recursive: true });
  fs.writeFileSync(path.join(coversDir(), name), buf);
  return name;
}

const AUDIO_EXT = db.AUDIO_EXT;

/* ---------- API exposée au renderer ---------- */

const api = {
  ...db.api,

  deleteSong: (id) => { const r = db.api.deleteSong(id); cleanupCovers(); return r; },

  // Recherche de morceaux (iTunes) : métadonnées, pochettes, extraits de 30 s
  searchOnline: ({ q }) => online.searchSongs(fetchJson, q),

  // Ajoute un résultat de recherche à la bibliothèque et télécharge sa pochette en local
  addFromSearch: async (r) => {
    let cover = null;
    if (r.artwork) cover = await downloadCover(r.artwork).catch(() => null);
    return db.api.addSong({
      title: r.title, artist: r.artist, album: r.album, year: r.year, genre: r.genre,
      cover, preview_url: r.preview, duration_ms: r.duration, source_id: r.id,
    });
  },

  // Paroles (LRCLIB, base communautaire)
  findLyrics: (args) => online.findLyrics(fetchJson, args || {}),

  // Relie automatiquement les morceaux sans audio aux fichiers d'un dossier de musique de l'utilisateur
  linkMusicFolder: async () => {
    const { canceled, filePaths } = await dialog.showOpenDialog(win, {
      title: "Choisir le dossier qui contient ta musique",
      properties: ["openDirectory"],
    });
    if (canceled || !filePaths[0]) return null;
    const files = musicscan.scanFolder(filePaths[0]);
    const { matches, unmatched } = musicscan.matchSongs(db.api.songsWithoutAudio(), files);
    for (const m of matches) db.api.setAudioPath(m.id, m.path);
    return { folder: filePaths[0], scanned: files.length, linked: matches.length, missing: unmatched.length };
  },

  // Ouvre une recherche du morceau sur un service d'écoute en ligne (dans le navigateur)
  openListen: ({ service, title, artist }) => {
    const q = encodeURIComponent([artist, title].filter(Boolean).join(" "));
    const urls = { youtube: `https://www.youtube.com/results?search_query=${q}`, spotify: `https://open.spotify.com/search/${q}` };
    if (!urls[service]) throw new Error("Service inconnu.");
    return shell.openExternal(urls[service]);
  },

  getCover: (file) => {
    if (!db.COVER_RE.test(String(file))) return null;
    const p = path.join(coversDir(), file);
    return fs.existsSync(p) ? `data:image/${file.endsWith(".png") ? "png" : "jpeg"};base64,` + fs.readFileSync(p).toString("base64") : null;
  },

  pickAudio: async () => {
    const { canceled, filePaths } = await dialog.showOpenDialog(win, {
      title: "Choisir le fichier audio du morceau",
      filters: [{ name: "Audio", extensions: ["mp3", "m4a", "aac", "wav", "ogg", "oga", "opus", "flac", "webm"] }],
      properties: ["openFile"],
    });
    return canceled || !filePaths[0] ? null : filePaths[0];
  },

  // Adresse lisible par le lecteur pour un fichier audio local (null s'il a été déplacé ou supprimé)
  audioUrl: (p) => (typeof p === "string" && AUDIO_EXT.test(p) && fs.existsSync(p) ? pathToFileURL(p).href : null),

  // Importe une tablature depuis un fichier texte (.txt, .cho, .chordpro…)
  importChartFile: async () => {
    const { canceled, filePaths } = await dialog.showOpenDialog(win, {
      title: "Importer une tablature",
      filters: [{ name: "Tablatures et textes", extensions: ["txt", "cho", "crd", "chordpro", "chopro", "pro", "md"] }],
      properties: ["openFile"],
    });
    if (canceled || !filePaths[0]) return null;
    const stat = fs.statSync(filePaths[0]);
    if (stat.size > 500 * 1024) throw new Error("Ce fichier est trop volumineux pour une tablature.");
    return { name: path.basename(filePaths[0]).replace(/\.[^.]+$/, ""), text: fs.readFileSync(filePaths[0], "utf8").replace(/^\uFEFF/, "") };
  },

  // Exporte une tablature en fichier texte (même format que Ultimate Guitar)
  exportSong: async (id) => {
    const s = db.api.getSong(id);
    const safe = `${s.artist ? s.artist + " - " : ""}${s.title}`.replace(/[\\/:*?"<>|]/g, "_");
    const { canceled, filePath } = await dialog.showSaveDialog(win, {
      title: "Exporter la tablature",
      defaultPath: `${safe}.txt`,
      filters: [{ name: "Texte", extensions: ["txt"] }],
    });
    if (canceled || !filePath) return false;
    const head = [`${s.title}${s.artist ? " - " + s.artist : ""}`, s.song_key ? `Tonalité : ${s.song_key}` : "", s.capo ? `Capo : case ${s.capo}` : ""].filter(Boolean).join("\n");
    fs.writeFileSync(filePath, `${head}\n\n${s.chart}\n`, "utf8");
    return true;
  },

  // Mode concert : plein écran
  setFullscreen: (on) => { if (win && !win.isDestroyed()) win.setFullScreen(!!on); return !!on; },

  // Exporte une setlist en fichier texte (ordre, tonalité, capo, tempo, notes, durée totale)
  exportSetlist: async (id) => {
    const pl = db.api.getPlaylist(id);
    const { canceled, filePath } = await dialog.showSaveDialog(win, {
      title: "Exporter la setlist",
      defaultPath: `${pl.name.replace(/[\\/:*?"<>|]/g, "_")}.txt`,
      filters: [{ name: "Texte", extensions: ["txt"] }],
    });
    if (canceled || !filePath) return false;
    const mmss = (ms) => (ms ? `${Math.floor(ms / 60000)}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, "0")}` : "");
    const lines = pl.songs.map((s, i) => {
      const meta = [s.song_key && `ton ${s.song_key}`, s.capo ? `capo ${s.capo}` : "", s.bpm && `${s.bpm} BPM`, s.entry_transpose != null && s.entry_transpose !== 0 ? `transposé ${s.entry_transpose > 0 ? "+" : ""}${s.entry_transpose}` : "", mmss(s.duration_ms)].filter(Boolean).join(" · ");
      return `${String(i + 1).padStart(2, " ")}. ${s.title}${s.artist ? " - " + s.artist : ""}${meta ? "  (" + meta + ")" : ""}${s.entry_note ? "\n      → " + s.entry_note : ""}`;
    });
    fs.writeFileSync(filePath, `${pl.name}\n${"=".repeat(pl.name.length)}\n${pl.songs.length} morceaux${pl.total_ms ? " · " + mmss(pl.total_ms) : ""}\n\n${lines.join("\n")}\n`, "utf8");
    return true;
  },

  version: () => app.getVersion(),
  getConfig: () => publicConfig(),
  setConfig: (patch) => {
    const { youtubeApiKey, ...safe } = patch || {}; // la clé ne se modifie que par setYoutubeKey
    const c = config.save(safe);
    if (safe.theme) nativeTheme.themeSource = c.theme;
    return publicConfig();
  },

  // Recherche automatique de la vidéo d'un morceau (API officielle YouTube, avec la clé de l'utilisateur)
  searchYoutube: (args) => online.searchYoutube(netFetchRaw, config.get().youtubeApiKey, args || {}),
  setYoutubeKey: (key) => {
    const k = String(key || "").trim();
    if (k && !/^[A-Za-z0-9_-]{20,80}$/.test(k)) throw new Error("Cette clé n'a pas le format attendu (une suite de lettres, chiffres, - et _).");
    config.save({ youtubeApiKey: k });
    return !!config.get().youtubeApiKey;
  },
  openVideoWindow: (videoId) => openVideoWindow(videoId),

  checkUpdates: () => updater.check({ isManual: true }),
  updateDownload: () => updater.download(),
  updateInstall: () => updater.install(),
  updateOpenPage: () => updater.openPage(),

  // Sauvegarde = un fichier .zip avec la base et les pochettes (les fichiers audio restent où ils sont)
  backup: async () => {
    const stamp = new Date().toISOString().slice(0, 10);
    const { canceled, filePath } = await dialog.showSaveDialog(win, {
      title: "Sauvegarder les données Vega",
      defaultPath: `vega-sauvegarde-${stamp}.zip`,
      filters: [{ name: "Sauvegarde Vega", extensions: ["zip"] }],
    });
    if (canceled || !filePath) return false;
    const tmp = path.join(app.getPath("temp"), `vega-${Date.now()}.db`);
    await db.backupTo(tmp);
    try {
      const zip = new AdmZip();
      zip.addFile("vega.db", fs.readFileSync(tmp));
      if (fs.existsSync(coversDir())) {
        for (const f of fs.readdirSync(coversDir())) if (db.COVER_RE.test(f)) zip.addFile(`covers/${f}`, fs.readFileSync(path.join(coversDir(), f)));
      }
      zip.writeZip(filePath);
    } finally {
      fs.rmSync(tmp, { force: true });
    }
    return true;
  },

  restore: async () => {
    const { canceled, filePaths } = await dialog.showOpenDialog(win, {
      title: "Restaurer une sauvegarde Vega",
      filters: [{ name: "Sauvegarde Vega", extensions: ["zip"] }],
      properties: ["openFile"],
    });
    if (canceled || !filePaths[0]) return false;

    const Database = require("better-sqlite3");
    const tmp = path.join(app.getPath("temp"), `vega-restore-${Date.now()}.db`);
    let entries;
    try {
      const zip = new AdmZip(filePaths[0]);
      entries = zip.getEntries();
      const dbEntry = entries.find((e) => e.entryName === "vega.db");
      if (!dbEntry) throw new Error("base absente");
      fs.writeFileSync(tmp, dbEntry.getData());
      const probe = new Database(tmp, { readonly: true, fileMustExist: true });
      probe.prepare("SELECT 1 FROM songs LIMIT 1").get();
      probe.close();
    } catch {
      fs.rmSync(tmp, { force: true });
      dialog.showErrorBox("Fichier invalide", "Ce fichier n'est pas une sauvegarde Vega valide.");
      return false;
    }

    const { response } = await dialog.showMessageBox(win, {
      type: "warning",
      title: "Restaurer la sauvegarde",
      message: "Ta bibliothèque actuelle sera remplacée.",
      detail: "Vega va redémarrer après la restauration. Les fichiers audio ne sont pas inclus dans la sauvegarde : ils doivent rester à leur emplacement.",
      buttons: ["Restaurer", "Annuler"],
      defaultId: 1,
      cancelId: 1,
    });
    if (response !== 0) {
      fs.rmSync(tmp, { force: true });
      return false;
    }

    db.close();
    fs.copyFileSync(tmp, dbFile());
    fs.rmSync(tmp, { force: true });
    fs.rmSync(coversDir(), { recursive: true, force: true });
    fs.mkdirSync(coversDir(), { recursive: true });
    for (const e of entries) {
      const m = /^covers\/([A-Za-z0-9-]+\.(?:jpg|png))$/.exec(e.entryName); // pas de chemins arbitraires
      if (m && !e.isDirectory) fs.writeFileSync(path.join(coversDir(), m[1]), e.getData());
    }
    app.relaunch();
    app.exit(0);
    return true;
  },
};

ipcMain.handle("api", (_event, name, ...args) => {
  if (!Object.prototype.hasOwnProperty.call(api, name)) throw new Error(`API inconnue : ${name}`);
  return api[name](...args);
});

/* ---------- Fenêtre ---------- */

function createWindow() {
  const cfg = config.get();
  nativeTheme.themeSource = cfg.theme;

  const iconPath = iconFile();
  win = new BrowserWindow({
    width: cfg.windowWidth,
    height: cfg.windowHeight,
    minWidth: 980,
    minHeight: 640,
    backgroundColor: cfg.theme === "dark" ? "#131610" : "#f6f8ef",
    title: `Vega v${app.getVersion()}`,
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  win.loadFile(path.join(__dirname, "../renderer/index.html"));
  win.once("ready-to-show", () => { if (!startHidden || !tray) win.show(); });

  // Garde la version dans le titre de la fenêtre
  win.on("page-title-updated", (e) => e.preventDefault());

  // Fermer la fenêtre = réduire dans la zone de notification (sauf « Quitter »)
  win.on("close", (e) => {
    if (quitting || !config.get().closeToTray) return;
    e.preventDefault();
    win.hide();
    if (tray && !config.get().trayHintShown && process.platform === "win32") {
      config.save({ trayHintShown: true });
      tray.displayBalloon({
        iconType: "info",
        title: "Vega continue de tourner",
        content: "Clique sur l'icône de la zone de notification pour rouvrir l'application, ou fais un clic droit pour la quitter.",
      });
    }
  });

  // Mémorise la taille de la fenêtre
  let timer = null;
  win.on("resize", () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (!win || win.isDestroyed() || win.isMaximized() || win.isMinimized()) return;
      const [w, h] = win.getSize();
      config.save({ windowWidth: w, windowHeight: h });
    }, 400);
  });

  // Les liens externes s'ouvrent dans le navigateur
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//.test(url)) require("electron").shell.openExternal(url);
    return { action: "deny" };
  });

  // Vérifie les mises à jour au démarrage, puis toutes les 6 heures (l'appli reste ouverte)
  updater.init(win);
  win.webContents.once("did-finish-load", () => setTimeout(() => updater.check(), 2500));
  if (!updateTimer) updateTimer = setInterval(() => updater.check(), 6 * 60 * 60 * 1000);
}

let updateTimer = null;

function createTray() {
  const file = iconFile();
  if (!fs.existsSync(file)) return;
  // Windows lit directement l'.ico multi-tailles ; macOS/Linux ont besoin d'une petite image
  tray = new Tray(process.platform === "win32" ? file : nativeImage.createFromPath(file).resize({ width: 18, height: 18 }));
  tray.setToolTip(`Vega v${app.getVersion()}`);
  const items = [{ label: `Ouvrir ${app.getName()}`, click: showWindow }];
  // Le démarrage automatique n'existe que sous Windows et macOS, et n'a de sens que pour l'application installée
  if (process.platform !== "linux") {
    items.push({
      label: "Lancer au démarrage de l'ordinateur",
      type: "checkbox",
      enabled: app.isPackaged,
      checked: app.getLoginItemSettings(LOGIN_OPTIONS).openAtLogin,
      click: (item) => app.setLoginItemSettings({ ...LOGIN_OPTIONS, openAtLogin: item.checked }),
    });
  }
  items.push({
    label: "Quitter",
    click: () => {
      quitting = true;
      app.quit();
    },
  });
  tray.setContextMenu(Menu.buildFromTemplate(items));
  tray.on("click", showWindow);
}

app.whenReady().then(() => {
  config.init(app.getPath("userData"));
  db.init(dbFile());
  fs.mkdirSync(coversDir(), { recursive: true });
  cleanupCovers();
  Menu.setApplicationMenu(null);
  // YouTube exige que les applications qui intègrent son lecteur s'identifient par un en-tête Referer
  session.defaultSession.webRequest.onBeforeSendHeaders({ urls: ["https://www.youtube-nocookie.com/embed/*"] }, (details, cb) => {
    details.requestHeaders["Referer"] = repoUrl;
    cb({ requestHeaders: details.requestHeaders });
  });
  createWindow();
  createTray();
  app.on("activate", showWindow); // clic sur l'icône du Dock (macOS)
});

app.on("window-all-closed", () => {
  // Avec la réduction en zone de notification, cet événement n'arrive qu'à la vraie fermeture
  if (quitting || !config.get().closeToTray) {
    db.close();
    if (process.platform !== "darwin") app.quit();
  }
});

app.on("will-quit", () => db.close());
