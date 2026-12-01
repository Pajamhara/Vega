// Moteur de tablatures de Vega : accords au-dessus des paroles (style Ultimate Guitar),
// conversion ChordPro, transposition, diagrammes d'accords. Utilisé par l'application et par l'interface.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.VegaChart = factory();
})(typeof self !== "undefined" ? self : this, function () {
  const SHARP = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
  const FLAT = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"];
  const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  // Ce qui peut suivre la note : m, maj7, sus4, add9, dim, 7, (b5)…
  const SUFFIX_RE = /^(?:maj|min|dim|aug|sus|add|alt|dom|m|M|[0-9]|[#b+\-°ø(),Δ])*$/;
  const EXTRA_RE = /^(?:\||\|\||\||\/|-|–|—|%|~|\.{2,}|N\.?C\.?|\(?x\d+\)?|\(|\)|\*|:|\|:|:\|)$/i;

  const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const semi = (letter, acc) => (NOTE[letter] + (acc === "#" ? 1 : acc === "b" ? -1 : 0) + 12) % 12;

  /* ---------- Accords ---------- */

  // "F#m7/C#" -> { root: 6, suffix: "m7", bass: 1 } ; null si ce n'est pas un accord
  function parseChord(tok) {
    const m = /^([A-G])([#b]?)(.*?)(?:\/([A-G])([#b]?))?$/.exec(tok);
    if (!m || !SUFFIX_RE.test(m[3])) return null;
    return { root: semi(m[1], m[2]), suffix: m[3], bass: m[4] ? semi(m[4], m[5]) : null };
  }

  const stripParens = (t) => t.replace(/^\(+/, "").replace(/\)+$/, "");
  const isChordToken = (t) => !!parseChord(t);

  function transposeChord(tok, n, flat) {
    const c = parseChord(tok);
    if (!c) return tok;
    const names = flat ? FLAT : SHARP;
    return names[(c.root + n + 120) % 12] + c.suffix + (c.bass != null ? "/" + names[(c.bass + n + 120) % 12] : "");
  }

  /* ---------- Lignes ---------- */

  function isChordLine(line) {
    const t = line.trim();
    if (!t || /^\[.*\]$/.test(t)) return false;
    const toks = t.split(/\s+/);
    let chords = 0;
    for (const raw of toks) {
      const tok = stripParens(raw);
      if (tok && isChordToken(tok)) chords++;
      else if (!EXTRA_RE.test(raw) && !EXTRA_RE.test(tok)) return false;
    }
    return chords > 0;
  }

  const isSectionLine = (l) =>
    /^\s*\[[^\]]+\]\s*$/.test(l) ||
    /^\s*(intro|verse|chorus|bridge|outro|solo|pre-?chorus|refrain|couplet|pont|interlude|instrumental|riff|coda)\b[ \d.]*:?\s*$/i.test(l);

  const isTabLine = (l) => /^\s*[eEBGDAa]?\s*\|[-\dhpbrsx\/\\~()^<>*.|\s\w]{4,}$/.test(l) && /-/.test(l);

  /* ---------- Transposition ---------- */

  // Faut-il écrire les altérations en bémols ? (selon la tonalité d'arrivée, ou le style du morceau)
  function preferFlat(text, n) {
    const lines = text.split("\n");
    let sharps = 0, flats = 0, first = null;
    for (const l of lines) {
      if (!isChordLine(l)) continue;
      for (const raw of l.trim().split(/\s+/)) {
        const tok = stripParens(raw), c = parseChord(tok);
        if (!c) continue;
        if (!first) first = c;
        if (/^[A-G]#/.test(tok)) sharps++;
        if (/^[A-G]b/.test(tok)) flats++;
      }
    }
    if (!first) return false;
    if (n === 0) return flats > sharps;
    const root = (first.root + n + 120) % 12;
    const minor = /^m(?!aj)/.test(first.suffix) || /^min/.test(first.suffix);
    return (minor ? [2, 7, 0, 5, 10, 3] : [5, 10, 3, 8, 1, 6]).includes(root);
  }

  // Remplace les accords d'une ligne en gardant l'alignement avec les paroles
  function transposeLine(line, n, flat) {
    let out = "";
    const re = /\S+/g;
    let m;
    while ((m = re.exec(line))) {
      const raw = m[0];
      const lead = (/^\(+/.exec(raw) || [""])[0], trail = (/\)+$/.exec(raw) || [""])[0];
      const core = raw.slice(lead.length, raw.length - trail.length);
      const next = lead + (core && isChordToken(core) ? transposeChord(core, n, flat) : core) + trail;
      const col = Math.max(m.index, out.length ? out.length + 1 : 0);
      out += " ".repeat(col - out.length) + next;
    }
    return out;
  }

  function transposeText(text, n, flat) {
    if (!n) return text;
    if (flat === undefined) flat = preferFlat(text, n);
    return text.split("\n").map((l) => (isChordLine(l) ? transposeLine(l, n, flat) : l)).join("\n");
  }

  /* ---------- Import : ChordPro et balises Ultimate Guitar ---------- */

  function inlineToUg(line) {
    const re = /\[([^\]]+)\]/g;
    let m, last = 0, lyric = "", chords = "", has = false;
    while ((m = re.exec(line))) {
      if (isChordToken(m[1])) {
        lyric += line.slice(last, m.index);
        const col = Math.max(lyric.length, chords.length ? chords.length + 1 : 0);
        chords += " ".repeat(col - chords.length) + m[1];
        has = true;
      } else lyric += line.slice(last, m.index + m[0].length);
      last = m.index + m[0].length;
    }
    lyric += line.slice(last);
    lyric = lyric.replace(/\s+$/, "");
    return has ? (lyric.trim() ? [chords, lyric] : [chords]) : [line];
  }

  function convertChordPro(text) {
    const meta = {};
    const out = [];
    let converted = false;
    for (const line of text.split("\n")) {
      const d = /^\s*\{\s*([a-z_]+)\s*(?::\s*(.*?))?\s*\}\s*$/i.exec(line);
      if (d) {
        converted = true;
        const k = d[1].toLowerCase(), v = (d[2] || "").trim();
        if (k === "title" || k === "t") meta.title = v;
        else if (k === "artist" || k === "a") meta.artist = v;
        else if (k === "key") meta.key = v;
        else if (k === "capo") meta.capo = parseInt(v, 10) || 0;
        else if (k === "comment" || k === "c" || k === "ci") out.push(`[${v}]`);
        else if (/^(soc|start_of_chorus)$/.test(k)) out.push(`[${v || "Chorus"}]`);
        else if (/^(sov|start_of_verse)$/.test(k)) out.push(`[${v || "Verse"}]`);
        else if (/^(sob|start_of_bridge)$/.test(k)) out.push(`[${v || "Bridge"}]`);
        else if (/^(eoc|eov|eob|end_of_\w+)$/.test(k)) out.push("");
        continue;
      }
      if (/\[[A-G][#b]?[^\]\s]*\]/.test(line)) {
        const parts = inlineToUg(line);
        if (parts.length > 1 || parts[0] !== line) converted = true;
        out.push(...parts);
      } else out.push(line);
    }
    return { text: out.join("\n"), meta, converted };
  }

  // Nettoie un texte collé ou importé : balises [ch]/[tab], retours chariot, ChordPro, lignes vides en trop
  function normalize(raw) {
    let t = String(raw || "").replace(/\r\n?/g, "\n").replace(/\t/g, "    ");
    t = t.replace(/\[\/?ch\]/gi, "").replace(/\[\/?tab\]/gi, "");
    const cp = convertChordPro(t);
    t = cp.text.split("\n").map((l) => l.replace(/\s+$/, "")).join("\n");
    t = t.replace(/\n{3,}/g, "\n\n").replace(/^\n+/, "").replace(/\n+$/, "");
    return { text: t, meta: cp.meta, converted: cp.converted };
  }

  /* ---------- Analyse ---------- */

  function extractChords(text) {
    const seen = new Map();
    for (const l of text.split("\n")) {
      if (!isChordLine(l)) continue;
      for (const raw of l.trim().split(/\s+/)) {
        const tok = stripParens(raw);
        if (tok && isChordToken(tok)) seen.set(tok, (seen.get(tok) || 0) + 1);
      }
    }
    return [...seen.entries()].map(([name, count]) => ({ name, count }));
  }

  function guessKey(text) {
    const first = extractChords(text)[0];
    return first ? first.name.replace(/\/.*$/, "") : "";
  }

  /* ---------- Rendu HTML ---------- */

  function toHtml(text, { semitones = 0, flat } = {}) {
    const src = transposeText(text, semitones, flat);
    return src.split("\n").map((l) => {
      if (!l.trim()) return `<div class="ln sp">&nbsp;</div>`;
      if (isSectionLine(l)) return `<div class="ln sec">${esc(l.trim())}</div>`;
      if (isChordLine(l)) {
        return `<div class="ln cl">${esc(l).replace(/[^\s()|/%~*:-]+(?:\/[A-G][#b]?)?/g, (t) => (isChordToken(t) ? `<span class="chord" data-chord="${esc(t)}">${t}</span>` : t))}</div>`;
      }
      if (isTabLine(l)) return `<div class="ln tab">${esc(l)}</div>`;
      return `<div class="ln ll">${esc(l)}</div>`;
    }).join("");
  }

  /* ---------- Diagrammes d'accords (guitare, accordage standard) ---------- */
  // Cordes de la grave (Mi) à l'aiguë (mi) ; -1 = corde non jouée, 0 = à vide

  const OPEN = {
    C: [-1, 3, 2, 0, 1, 0], D: [-1, -1, 0, 2, 3, 2], E: [0, 2, 2, 1, 0, 0], F: [1, 3, 3, 2, 1, 1], G: [3, 2, 0, 0, 0, 3],
    A: [-1, 0, 2, 2, 2, 0], B: [-1, 2, 4, 4, 4, 2], Am: [-1, 0, 2, 2, 1, 0], Dm: [-1, -1, 0, 2, 3, 1], Em: [0, 2, 2, 0, 0, 0],
    C7: [-1, 3, 2, 3, 1, 0], D7: [-1, -1, 0, 2, 1, 2], E7: [0, 2, 0, 1, 0, 0], G7: [3, 2, 0, 0, 0, 1], A7: [-1, 0, 2, 0, 2, 0], B7: [-1, 2, 1, 2, 0, 2],
    Cmaj7: [-1, 3, 2, 0, 0, 0], Dmaj7: [-1, -1, 0, 2, 2, 2], Emaj7: [0, 2, 1, 1, 0, 0], Fmaj7: [-1, -1, 3, 2, 1, 0], Gmaj7: [3, 2, 0, 0, 0, 2], Amaj7: [-1, 0, 2, 1, 2, 0],
    Am7: [-1, 0, 2, 0, 1, 0], Dm7: [-1, -1, 0, 2, 1, 1], Em7: [0, 2, 0, 0, 0, 0],
    Asus2: [-1, 0, 2, 2, 0, 0], Asus4: [-1, 0, 2, 2, 3, 0], Dsus2: [-1, -1, 0, 2, 3, 0], Dsus4: [-1, -1, 0, 2, 3, 3], Esus4: [0, 2, 2, 2, 0, 0],
    Cadd9: [-1, 3, 2, 0, 3, 0],
  };
  // Formes barrées déplaçables : racine sur la 6e corde (forme de Mi) ou sur la 5e (forme de La)
  const E_SHAPE = { "": [0, 2, 2, 1, 0, 0], m: [0, 2, 2, 0, 0, 0], 7: [0, 2, 0, 1, 0, 0], m7: [0, 2, 0, 0, 0, 0], maj7: [0, 2, 1, 1, 0, 0], sus4: [0, 2, 2, 2, 0, 0], 5: [0, 2, 2, -1, -1, -1] };
  const A_SHAPE = { "": [-1, 0, 2, 2, 2, 0], m: [-1, 0, 2, 2, 1, 0], 7: [-1, 0, 2, 0, 2, 0], m7: [-1, 0, 2, 0, 1, 0], maj7: [-1, 0, 2, 1, 2, 0], sus2: [-1, 0, 2, 2, 0, 0], sus4: [-1, 0, 2, 2, 3, 0], dim: [-1, 0, 1, 2, 1, -1], 5: [-1, 0, 2, 2, -1, -1] };

  // Famille d'un accord (les extensions rares sont ramenées à la forme la plus proche)
  function quality(suffix) {
    const s = suffix.replace(/\(.*?\)/g, "");
    if (/^(maj|M|Δ)/.test(s) && /(7|9|11|13)/.test(s)) return "maj7";
    if (/^(dim|°|ø)/.test(s)) return "dim";
    if (/^(m(?!aj)|min)/.test(s)) return /(7|9|11|13)/.test(s) ? "m7" : "m";
    if (/^sus2/.test(s)) return "sus2";
    if (/^sus/.test(s)) return "sus4";
    if (/^5$/.test(s)) return "5";
    if (/^(7|9|11|13)/.test(s)) return "7";
    return "";
  }

  // { frets: [6 valeurs], simplified: bool } pour un accord, ou null
  function chordShape(name) {
    const c = parseChord(name.replace(/\/.*$/, ""));
    if (!c) return null;
    const q = quality(c.suffix);
    const key = SHARP[c.root] + q;
    const simplified = q !== c.suffix.replace(/\(.*?\)/g, "") || !!c.bass;
    if (OPEN[key]) return { frets: OPEN[key], simplified };
    const fe = (c.root - 4 + 12) % 12, fa = (c.root - 9 + 12) % 12;
    const useE = E_SHAPE[q] && (!A_SHAPE[q] || fe <= fa);
    const tpl = useE ? E_SHAPE[q] : A_SHAPE[q];
    if (!tpl) return null;
    const fret = useE ? fe : fa;
    return { frets: tpl.map((v) => (v < 0 ? -1 : v + fret)), simplified };
  }

  function chordSvg(name, shape) {
    const f = shape.frets, played = f.filter((x) => x > 0);
    const base = played.length && Math.max(...played) > 4 ? Math.min(...played) : 1;
    const X0 = 14, Y0 = 26, DX = 11, DY = 14;
    let s = `<svg viewBox="0 0 ${X0 + DX * 5 + 14} 100" width="76" height="102" role="img" aria-label="Accord ${esc(name)}">`;
    s += `<text x="${X0 + DX * 2.5}" y="11" text-anchor="middle" font-size="12" font-weight="700" fill="currentColor">${esc(name)}</text>`;
    for (let i = 0; i < 6; i++) s += `<line x1="${X0 + i * DX}" y1="${Y0}" x2="${X0 + i * DX}" y2="${Y0 + DY * 5}" stroke="currentColor" stroke-opacity=".55"/>`;
    for (let r = 0; r <= 5; r++) s += `<line x1="${X0}" y1="${Y0 + r * DY}" x2="${X0 + DX * 5}" y2="${Y0 + r * DY}" stroke="currentColor" stroke-opacity="${r === 0 && base === 1 ? 1 : 0.55}" stroke-width="${r === 0 && base === 1 ? 2.2 : 1}"/>`;
    if (base > 1) s += `<text x="${X0 + DX * 5 + 3}" y="${Y0 + DY * 0.7}" font-size="9" fill="currentColor">${base}fr</text>`;
    // barré : doigt posé à plat sur la même case, de la corde la plus grave à la plus aiguë
    const minF = played.length ? Math.min(...played) : 0;
    if (minF > 0) {
      const idx = f.map((v, i) => (v === minF ? i : -1)).filter((i) => i >= 0);
      if (idx.length >= 2 && idx[idx.length - 1] === 5) {
        const cy = Y0 + (minF - base + 0.5) * DY;
        s += `<rect x="${X0 + idx[0] * DX - 3}" y="${cy - 4}" width="${(5 - idx[0]) * DX + 6}" height="8" rx="4" fill="currentColor" fill-opacity=".85"/>`;
      }
    }
    f.forEach((v, i) => {
      const x = X0 + i * DX;
      if (v < 0) s += `<text x="${x}" y="${Y0 - 5}" text-anchor="middle" font-size="9" fill="currentColor">×</text>`;
      else if (v === 0) s += `<circle cx="${x}" cy="${Y0 - 7}" r="3" fill="none" stroke="currentColor"/>`;
      else s += `<circle cx="${x}" cy="${Y0 + (v - base + 0.5) * DY}" r="4.2" fill="currentColor"/>`;
    });
    return s + "</svg>";
  }

  return { parseChord, isChordToken, isChordLine, isSectionLine, isTabLine, transposeChord, transposeText, preferFlat, normalize, convertChordPro, extractChords, guessKey, toHtml, chordShape, chordSvg, SHARP, FLAT };
});
