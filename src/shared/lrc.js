// Paroles synchronisées (format LRC : « [01:23.45] texte »)
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.VegaLrc = factory();
})(typeof self !== "undefined" ? self : this, function () {
  const TS = /\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g;

  // -> { lines: [{ t (secondes), text }], offset (secondes) } ; une ligne peut porter plusieurs horodatages (refrains)
  function parse(text) {
    const lines = [];
    let offset = 0;
    for (const raw of String(text || "").replace(/\r\n?/g, "\n").split("\n")) {
      const off = /^\s*\[offset:\s*([+-]?\d+)\s*\]/i.exec(raw);
      if (off) { offset = Number(off[1]) / 1000; continue; }
      if (/^\s*\[[a-z]+:[^\]]*\]\s*$/i.test(raw) && !/^\s*\[\d/.test(raw)) continue; // balises [ar:…] [ti:…] [length:…]
      const stamps = [...raw.matchAll(TS)];
      if (!stamps.length) continue;
      const lyric = raw.replace(TS, "").trim();
      for (const m of stamps) {
        const frac = m[3] ? Number("0." + m[3].padEnd(3, "0")) : 0;
        lines.push({ t: Number(m[1]) * 60 + Number(m[2]) + frac, text: lyric });
      }
    }
    lines.sort((a, b) => a.t - b.t);
    if (offset) for (const l of lines) l.t = Math.max(0, l.t + offset);
    return { lines, offset };
  }

  // Index de la ligne en cours à l'instant t (-1 avant la première)
  function activeIndex(lines, t) {
    let lo = 0, hi = lines.length - 1, ans = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (lines[mid].t <= t) { ans = mid; lo = mid + 1; } else hi = mid - 1;
    }
    return ans;
  }

  // Texte brut (sans horodatages) d'un LRC
  const toPlain = (text) => parse(text).lines.map((l) => l.text).join("\n").replace(/\n{3,}/g, "\n\n").trim();

  return { parse, activeIndex, toPlain };
});
