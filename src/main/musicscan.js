// Association automatique des morceaux de la bibliothèque aux fichiers audio d'un dossier de l'utilisateur
const fs = require("fs");
const path = require("path");

const AUDIO = /\.(mp3|m4a|aac|wav|ogg|oga|opus|flac|webm)$/i;

// Forme comparable : minuscules, sans accents, sans ponctuation ni mentions entre parenthèses
const norm = (s) =>
  String(s || "")
    .toLowerCase()
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/\(.*?\)|\[.*?\]/g, " ")
    .replace(/[^a-z0-9]+/g, "");

// Liste les fichiers audio d'un dossier (sous-dossiers compris, avec des limites de sécurité)
function scanFolder(root, { maxDepth = 6, maxFiles = 40000 } = {}) {
  const out = [];
  const stack = [[root, 0]];
  while (stack.length && out.length < maxFiles) {
    const [dir, depth] = stack.pop();
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { continue; } // dossier illisible : on l'ignore
    for (const e of entries) {
      if (e.name.startsWith(".")) continue;
      const full = path.join(dir, e.name);
      if (e.isDirectory()) { if (depth < maxDepth) stack.push([full, depth + 1]); }
      else if (e.isFile() && AUDIO.test(e.name)) out.push({ path: full, name: norm(path.parse(e.name).name), folder: norm(path.basename(dir)), parent: norm(path.basename(path.dirname(dir))) });
    }
  }
  return out;
}

// songs : [{ id, title, artist }] ; files : résultat de scanFolder
function matchSongs(songs, files) {
  const matches = [], unmatched = [];
  for (const s of songs) {
    const nt = norm(s.title), na = norm(s.artist);
    if (nt.length < 2) { unmatched.push(s.id); continue; }
    let best = null, bestScore = 0;
    for (const f of files) {
      const hasArtist = !na || f.name.includes(na) || f.folder.includes(na) || f.parent.includes(na);
      if (!hasArtist) continue;
      let score = 0;
      if (f.name === na + nt || f.name === nt + na) score = 100;
      else if (f.name === nt) score = 90;
      else if (nt.length >= 4 && (f.name.startsWith(nt) || f.name.endsWith(nt))) score = 70;
      else if (nt.length >= 4 && f.name.includes(nt)) score = 50;
      else continue;
      if (na && (f.name.includes(na))) score += 5; // l'artiste est aussi dans le nom du fichier
      score -= Math.min(20, Math.abs(f.name.length - nt.length) / 10); // à score égal, le nom le plus proche du titre
      if (score > bestScore) { best = f; bestScore = score; }
    }
    if (best) matches.push({ id: s.id, path: best.path }); else unmatched.push(s.id);
  }
  return { matches, unmatched };
}

module.exports = { norm, scanFolder, matchSongs, AUDIO };
