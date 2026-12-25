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
  const usable = (Array.isArray(list) ? list : []).filter((x) => x && !x.instrumental && ((typeof x.plainLyrics === "string" && x.plainLyrics.trim()) || (typeof x.syncedLyrics === "string" && x.syncedLyrics.trim())));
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
  const synced = typeof hit.syncedLyrics === "string" && /\[\d+:\d{2}/.test(hit.syncedLyrics) ? hit.syncedLyrics.replace(/\r\n?/g, "\n").trim() : "";
  const plain = typeof hit.plainLyrics === "string" && hit.plainLyrics.trim() ? hit.plainLyrics : require("../shared/lrc.js").toPlain(synced);
  return {
    found: true,
    lyrics: plain.replace(/\r\n?/g, "\n").trim(),
    synced, // paroles horodatées (format LRC), vide si le service n'en a pas
    matched: { title: hit.trackName, artist: hit.artistName, album: hit.albumName || "" },
  };
}


/* ---------- Vidéos YouTube (API officielle YouTube Data v3, avec la clé de l'utilisateur) ---------- */

const decode = (t) => String(t || "").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'");

function mapYoutube(json) {
  const items = json && Array.isArray(json.items) ? json.items : [];
  return items
    .filter((it) => it && it.id && /^[A-Za-z0-9_-]{11}$/.test(String(it.id.videoId || "")) && it.snippet)
    .map((it) => {
      const t = it.snippet.thumbnails || {};
      const thumb = (t.medium || t.default || {}).url || "";
      return { id: it.id.videoId, title: decode(it.snippet.title), channel: decode(it.snippet.channelTitle), thumb: /^https:\/\/i\.ytimg\.com\//.test(thumb) ? thumb : "" };
    });
}

// Messages d'erreur lisibles (la clé n'apparaît jamais dans un message)
function youtubeError(status, json) {
  const reason = json && json.error && json.error.errors && json.error.errors[0] && json.error.errors[0].reason;
  const msg = (json && json.error && json.error.message) || "";
  if (reason === "quotaExceeded" || reason === "dailyLimitExceeded" || reason === "rateLimitExceeded") return "Le quota gratuit de YouTube est atteint pour aujourd'hui. Réessaie demain ou colle le lien de la vidéo.";
  if (reason === "keyInvalid" || /API key not valid/i.test(msg)) return "La clé API YouTube est invalide. Vérifie-la dans les réglages de la recherche automatique.";
  if (reason === "accessNotConfigured" || reason === "forbidden" || /not been used|disabled/i.test(msg)) return "L'API « YouTube Data API v3 » n'est pas activée pour cette clé dans ton compte Google Cloud.";
  return `YouTube a répondu par une erreur (${status}).`;
}

// fetchRaw(url) -> { ok, status, json } ; renvoie jusqu'à 6 vidéos lisibles hors de YouTube
async function searchYoutube(fetchRaw, key, { title, artist } = {}) {
  if (!key) { const e = new Error("Aucune clé API YouTube n'est configurée."); e.code = "NO_KEY"; throw e; }
  const q = [artist, title].filter(Boolean).join(" ").trim();
  if (!q) return [];
  const params = new URLSearchParams({ part: "snippet", type: "video", videoEmbeddable: "true", videoSyndicated: "true", maxResults: "6", q, key });
  const r = await fetchRaw(`https://www.googleapis.com/youtube/v3/search?${params}`);
  if (!r.ok) throw new Error(youtubeError(r.status, r.json));
  return mapYoutube(r.json);
}

module.exports = { coverUrlOk, mapItunes, searchSongs, pickLyrics, findLyrics, mapYoutube, searchYoutube, youtubeError };
