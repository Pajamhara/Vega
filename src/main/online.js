// Recherche de morceaux en ligne (iTunes Search : métadonnées, pochettes, extraits de 30 s)
// et recherche de paroles (LRCLIB, base communautaire). La logique est isolée du réseau pour être testable.

const COVER_HOST = /(^|\.)mzstatic\.com$/i;

function coverUrlOk(url) {
  try {
    const u = new URL(url);
    return u.protocol === "https:" && COVER_HOST.test(u.hostname);
  } catch {
    return false;
  }
}

// Réponse iTunes -> liste de morceaux simplifiés
function mapItunes(json) {
  const list = json && Array.isArray(json.results) ? json.results : [];
  return list
    .filter((r) => r && r.trackName && r.artistName && (!r.kind || r.kind === "song"))
    .map((r) => ({
      id: String(r.trackId || `${r.artistName}-${r.trackName}`),
      title: r.trackName,
      artist: r.artistName,
      album: r.collectionName || "",
      year: r.releaseDate ? Number(String(r.releaseDate).slice(0, 4)) || null : null,
      genre: r.primaryGenreName || "",
      duration: r.trackTimeMillis || null,
      preview: r.previewUrl && /^https:\/\//.test(r.previewUrl) ? r.previewUrl : "",
      artwork: r.artworkUrl100 ? String(r.artworkUrl100).replace(/\/\d+x\d+bb\./, "/600x600bb.") : "",
    }));
}

async function searchSongs(fetchJson, q) {
  const term = String(q || "").trim();
  if (term.length < 2) return [];
  const params = new URLSearchParams({ term, media: "music", entity: "song", limit: "25", country: "FR" });
  return mapItunes(await fetchJson(`https://itunes.apple.com/search?${params}`));
}

// Choisit la meilleure correspondance de paroles : même durée (à quelques secondes près) si connue
function pickLyrics(list, { duration_ms } = {}) {
  const usable = (Array.isArray(list) ? list : []).filter((x) => x && !x.instrumental && typeof x.plainLyrics === "string" && x.plainLyrics.trim());
  if (!usable.length) return null;
  if (duration_ms) {
    const close = usable.filter((x) => x.duration && Math.abs(x.duration * 1000 - duration_ms) <= 5000);
    if (close.length) return close[0];
  }
  return usable[0];
}

async function findLyrics(fetchJson, { title, artist, duration_ms }) {
  if (!String(title || "").trim()) return { found: false };
  const params = new URLSearchParams({ track_name: title, artist_name: artist || "" });
  const hit = pickLyrics(await fetchJson(`https://lrclib.net/api/search?${params}`), { duration_ms });
  if (!hit) return { found: false };
  return {
    found: true,
    lyrics: hit.plainLyrics.replace(/\r\n?/g, "\n").trim(),
    matched: { title: hit.trackName, artist: hit.artistName, album: hit.albumName || "" },
  };
}

module.exports = { coverUrlOk, mapItunes, searchSongs, pickLyrics, findLyrics };
