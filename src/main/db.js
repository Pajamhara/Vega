// Base SQLite de Vega : bibliothèque de morceaux avec leurs tablatures (accords + paroles)
const Database = require("better-sqlite3");
const Chart = require("../shared/chart.js");
const Youtube = require("../shared/youtube.js");
const Lrc = require("../shared/lrc.js");

let db = null;

const COVER_RE = /^[A-Za-z0-9-]{8,64}\.(?:jpg|png)$/;
const AUDIO_EXT = /\.(mp3|m4a|aac|wav|ogg|oga|opus|flac|webm)$/i;

function init(file) {
  db = new Database(file);
  db.pragma("foreign_keys = ON");
  // Tri alphabétique français : insensible à la casse et aux accents (« Été » se range avec les E)
  db.function("fold", { deterministic: true }, (v) => (v == null ? "" : String(v).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/œ/g, "oe").replace(/æ/g, "ae")));
  migrate();
  return db;
}

function close() {
  if (db) db.close();
  db = null;
}

function migrate() {
  const version = db.pragma("user_version", { simple: true });
  if (version < 1) {
    db.exec(`
      CREATE TABLE songs (
        id          INTEGER PRIMARY KEY AUTOINCREMENT,
        title       TEXT NOT NULL,
        artist      TEXT NOT NULL DEFAULT '',
        album       TEXT NOT NULL DEFAULT '',
        year        INTEGER,
        genre       TEXT NOT NULL DEFAULT '',
        song_key    TEXT NOT NULL DEFAULT '',
        capo        INTEGER NOT NULL DEFAULT 0 CHECK (capo BETWEEN 0 AND 12),
        tuning      TEXT NOT NULL DEFAULT 'EADGBE',
        bpm         INTEGER CHECK (bpm IS NULL OR bpm BETWEEN 20 AND 300),
        difficulty  INTEGER CHECK (difficulty IS NULL OR difficulty BETWEEN 1 AND 3),
        chart       TEXT NOT NULL DEFAULT '',          -- accords au-dessus des paroles (format Ultimate Guitar)
        chord_count INTEGER NOT NULL DEFAULT 0,        -- nombre d'accords différents détectés dans la tablature
        notes       TEXT NOT NULL DEFAULT '',
        tags        TEXT NOT NULL DEFAULT '',          -- étiquettes séparées par des virgules, en minuscules
        favorite    INTEGER NOT NULL DEFAULT 0,
        transpose   INTEGER NOT NULL DEFAULT 0,        -- transposition mémorisée pour ce morceau
        cover       TEXT,                              -- fichier de pochette dans le dossier covers
        audio_path  TEXT,                              -- fichier audio local (chemin)
        preview_url TEXT NOT NULL DEFAULT '',          -- extrait de 30 s (iTunes)
        duration_ms INTEGER,
        plays       INTEGER NOT NULL DEFAULT 0,
        last_played TEXT,
        created_at  TEXT NOT NULL DEFAULT (date('now')),
        source_id   TEXT
      );
      CREATE INDEX idx_songs_artist ON songs(artist COLLATE NOCASE);
    `);
    db.pragma("user_version = 1");
  }
  if (version < 2) {
    db.exec(`
      CREATE TABLE playlists (
        id         INTEGER PRIMARY KEY AUTOINCREMENT,
        name       TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (date('now'))
      );
      CREATE TABLE playlist_songs (
        playlist_id INTEGER NOT NULL REFERENCES playlists(id) ON DELETE CASCADE,
        song_id     INTEGER NOT NULL REFERENCES songs(id) ON DELETE CASCADE,
        position    INTEGER NOT NULL,
        PRIMARY KEY (playlist_id, song_id)
      );
      CREATE INDEX idx_playlist_songs_song ON playlist_songs(song_id);
    `);
    db.pragma("user_version = 2");
  }
  if (version < 3) {
    db.exec("ALTER TABLE songs ADD COLUMN youtube_id TEXT");
    db.pragma("user_version = 3");
  }
  if (version < 4) {
    db.exec(`
      ALTER TABLE songs ADD COLUMN lrc TEXT;                                          -- paroles synchronisées (LRC)
      ALTER TABLE playlists ADD COLUMN kind TEXT NOT NULL DEFAULT 'playlist';         -- 'playlist' ou 'setlist'
      ALTER TABLE playlist_songs ADD COLUMN note TEXT NOT NULL DEFAULT '';            -- note de scène (setlist)
      ALTER TABLE playlist_songs ADD COLUMN transpose INTEGER;                        -- transposition propre à cette setlist
    `);
    db.pragma("user_version = 4");
  }
}

/* ---------- Utilitaires ---------- */

const str = (v, max = 200) => String(v ?? "").trim().slice(0, max);
const intOrNull = (v, lo, hi) => {
  if (v === "" || v == null) return null;
  const n = parseInt(v, 10);
  return Number.isFinite(n) && n >= lo && n <= hi ? n : null;
};
const need = (cond, msg) => { if (!cond) throw new Error(msg); };
const localDate = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

const cleanTags = (t) =>
  [...new Set((Array.isArray(t) ? t : String(t || "").split(",")).map((x) => String(x).trim().toLowerCase().slice(0, 30)).filter(Boolean))].slice(0, 12).join(",");

function cleanSong(d) {
  const title = str(d.title, 150);
  need(title, "Le titre est obligatoire.");
  // La tablature est nettoyée à l'enregistrement : balises UG retirées, ChordPro converti en accords sur les paroles
  const norm = Chart.normalize(d.chart);
  const chart = norm.text.slice(0, 60000);
  const audio = d.audio_path ? String(d.audio_path) : null;
  need(!audio || AUDIO_EXT.test(audio), "Format audio non pris en charge.");
  return {
    title,
    artist: str(d.artist || norm.meta.artist, 100),
    album: str(d.album, 120),
    year: intOrNull(d.year, 1000, 2100),
    genre: str(d.genre, 40),
    song_key: str(d.song_key || norm.meta.key, 12),
    capo: intOrNull(d.capo ?? norm.meta.capo, 0, 12) ?? 0,
    tuning: str(d.tuning || "EADGBE", 20),
    bpm: intOrNull(d.bpm, 20, 300),
    difficulty: intOrNull(d.difficulty, 1, 3),
    chart,
    chord_count: Chart.extractChords(chart).length,
    notes: str(d.notes, 2000),
    tags: cleanTags(d.tags),
    cover: d.cover && COVER_RE.test(String(d.cover)) ? String(d.cover) : null,
    audio_path: audio,
    preview_url: /^https:\/\//.test(d.preview_url || "") ? String(d.preview_url).slice(0, 400) : "",
    duration_ms: intOrNull(d.duration_ms, 1000, 7200000),
    source_id: d.source_id ? str(d.source_id, 40) : null,
    youtube_id: Youtube.extractId(d.youtube_id),
    lrc: d.lrc && Lrc.parse(d.lrc).lines.length ? String(d.lrc).slice(0, 80000) : null,
  };
}

const LIST_COLS = `id, title, artist, album, year, genre, song_key, capo, tuning, bpm, difficulty, chord_count, tags, favorite,
  cover, (audio_path IS NOT NULL) AS has_audio, (preview_url != '') AS has_preview, (youtube_id IS NOT NULL) AS has_video, (lrc IS NOT NULL) AS has_lrc, duration_ms, (chart != '') AS has_chart, plays, last_played, created_at`;

const SORTS = {
  recent: "created_at DESC, id DESC",
  title: "fold(title)",
  artist: "fold(artist), fold(title)",
  played: "(last_played IS NULL), last_played DESC, id DESC",
  plays: "plays DESC, fold(title)",
};

const rowOut = (r) => ({ ...r, favorite: !!r.favorite, has_audio: !!r.has_audio, has_preview: !!r.has_preview, has_video: !!r.has_video, has_lrc: !!r.has_lrc, has_chart: !!r.has_chart });

/* ---------- API ---------- */

function renumber(playlistId) {
  const ids = db.prepare("SELECT song_id FROM playlist_songs WHERE playlist_id = ? ORDER BY position").all(playlistId).map((r) => r.song_id);
  const upd = db.prepare("UPDATE playlist_songs SET position = ? WHERE playlist_id = ? AND song_id = ?");
  ids.forEach((sid, k) => upd.run(k, playlistId, sid));
}

const api = {
  meta: () => ({ audioExtensions: AUDIO_EXT.source }),

  listSongs: ({ q, tag, status, sort, playlist_id } = {}) => {
    const where = [];
    const p = {};
    if (q && String(q).trim()) {
      p.like = `%${String(q).trim().replace(/[%_]/g, "")}%`;
      where.push("(title LIKE @like OR artist LIKE @like OR album LIKE @like OR tags LIKE @like OR chart LIKE @like)");
    }
    if (playlist_id) { where.push("id IN (SELECT song_id FROM playlist_songs WHERE playlist_id = @pl)"); p.pl = Number(playlist_id); }
    if (tag) { where.push("(',' || tags || ',') LIKE @tag"); p.tag = `%,${String(tag).toLowerCase()},%`; }
    if (status === "favorites") where.push("favorite = 1");
    else if (status === "withchords") where.push("chord_count > 0");
    else if (status === "nochords") where.push("chord_count = 0");
    else if (status === "audio") where.push("audio_path IS NOT NULL");
    return db
      .prepare(`SELECT ${LIST_COLS} FROM songs ${where.length ? "WHERE " + where.join(" AND ") : ""} ORDER BY ${SORTS[sort] || SORTS.recent}`)
      .all(p)
      .map(rowOut);
  },

  getSong: (id) => {
    const s = db.prepare("SELECT * FROM songs WHERE id = ?").get(id);
    need(s, "Morceau introuvable.");
    const playlists = db
      .prepare("SELECT p.id, p.name FROM playlists p JOIN playlist_songs ps ON ps.playlist_id = p.id WHERE ps.song_id = ? ORDER BY fold(p.name)")
      .all(id);
    return { ...s, favorite: !!s.favorite, chords: Chart.extractChords(s.chart), playlists };
  },

  addSong: (data) => {
    const c = cleanSong(data);
    return db
      .prepare(
        `INSERT INTO songs (title, artist, album, year, genre, song_key, capo, tuning, bpm, difficulty, chart, chord_count, notes,
           tags, cover, audio_path, preview_url, duration_ms, source_id, youtube_id, lrc)
         VALUES (@title, @artist, @album, @year, @genre, @song_key, @capo, @tuning, @bpm, @difficulty, @chart, @chord_count, @notes,
           @tags, @cover, @audio_path, @preview_url, @duration_ms, @source_id, @youtube_id, @lrc)`
      )
      .run(c).lastInsertRowid;
  },

  updateSong: (id, data) => {
    const cur = db.prepare("SELECT cover, preview_url, duration_ms, source_id, youtube_id, lrc FROM songs WHERE id = ?").get(id);
    need(cur, "Morceau introuvable.");
    // La pochette, l'extrait et la durée viennent de la recherche : on les conserve si l'éditeur ne les renvoie pas
    const c = cleanSong({ cover: cur.cover, preview_url: cur.preview_url, duration_ms: cur.duration_ms, source_id: cur.source_id, youtube_id: cur.youtube_id, lrc: cur.lrc, ...data });
    return db
      .prepare(
        `UPDATE songs SET title=@title, artist=@artist, album=@album, year=@year, genre=@genre, song_key=@song_key, capo=@capo,
           tuning=@tuning, bpm=@bpm, difficulty=@difficulty, chart=@chart, chord_count=@chord_count, notes=@notes, tags=@tags,
           cover=@cover, audio_path=@audio_path, preview_url=@preview_url, duration_ms=@duration_ms, youtube_id=@youtube_id, lrc=@lrc WHERE id=@id`
      )
      .run({ ...c, id }).changes;
  },

  deleteSong: (id) => db.prepare("DELETE FROM songs WHERE id = ?").run(id).changes,

  setFavorite: (id, on) => db.prepare("UPDATE songs SET favorite = ? WHERE id = ?").run(on ? 1 : 0, id).changes,

  setTranspose: (id, n) => db.prepare("UPDATE songs SET transpose = ? WHERE id = ?").run(Math.max(-11, Math.min(11, parseInt(n, 10) || 0)), id).changes,

  recordPlay: (id) => db.prepare("UPDATE songs SET plays = plays + 1, last_played = ? WHERE id = ?").run(localDate(), id).changes,

  // Pour repérer, dans les résultats de recherche, les morceaux déjà présents
  libraryIndex: () => db.prepare("SELECT id, title, artist, source_id FROM songs").all(),

  listTags: () => {
    const counts = new Map();
    for (const r of db.prepare("SELECT tags FROM songs WHERE tags != ''").all()) for (const t of r.tags.split(",")) counts.set(t, (counts.get(t) || 0) + 1);
    return [...counts.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  },

  dashboard: () => {
    const t = db
      .prepare(
        `SELECT COUNT(*) AS songs, COUNT(DISTINCT lower(NULLIF(artist, ''))) AS artists, COALESCE(SUM(chord_count > 0), 0) AS with_chords,
                COALESCE(SUM(favorite), 0) AS favorites, COALESCE(SUM(plays), 0) AS plays, COALESCE(SUM(audio_path IS NOT NULL), 0) AS with_audio
         FROM songs`
      )
      .get();
    const list = (where, order, n) => db.prepare(`SELECT ${LIST_COLS} FROM songs ${where} ORDER BY ${order} LIMIT ${n}`).all().map(rowOut);
    return {
      ...t,
      recentlyPlayed: list("WHERE last_played IS NOT NULL", SORTS.played, 6),
      favoriteSongs: list("WHERE favorite = 1", SORTS.title, 6),
      toComplete: list("WHERE chord_count = 0", SORTS.recent, 6),
      mostPlayed: list("WHERE plays > 0", SORTS.plays, 5),
      recentlyAdded: list("", SORTS.recent, 6),
    };
  },

  // Paroles synchronisées (format LRC) d'un morceau ; chaîne vide pour les retirer
  setLrc: ({ id, lrc }) => {
    const ok = lrc && Lrc.parse(lrc).lines.length;
    need(!lrc || ok, "Ces paroles ne contiennent pas d'horodatage.");
    return db.prepare("UPDATE songs SET lrc = ? WHERE id = ?").run(ok ? String(lrc).slice(0, 80000) : null, id).changes;
  },

  // Vidéo YouTube du morceau : lien collé ou identifiant (null pour retirer)
  setYoutube: ({ id, video }) => {
    const vid = video ? Youtube.extractId(video) : null;
    need(!video || vid, "Ce lien n'est pas une adresse de vidéo YouTube.");
    return db.prepare("UPDATE songs SET youtube_id = ? WHERE id = ?").run(vid, id).changes;
  },

  /* ----- Association avec les fichiers audio de l'utilisateur ----- */
  songsWithoutAudio: () => db.prepare("SELECT id, title, artist FROM songs WHERE audio_path IS NULL").all(),

  setAudioPath: (id, p) => {
    need(AUDIO_EXT.test(String(p)), "Format audio non pris en charge.");
    return db.prepare("UPDATE songs SET audio_path = ? WHERE id = ?").run(String(p), id).changes;
  },

  /* ----- Playlists ----- */
  listPlaylists: ({ kind } = {}) => {
    const rows = db
      .prepare(
        `SELECT p.*, (SELECT COUNT(*) FROM playlist_songs ps WHERE ps.playlist_id = p.id) AS song_count,
                (SELECT COALESCE(SUM(s.duration_ms), 0) FROM playlist_songs ps JOIN songs s ON s.id = ps.song_id WHERE ps.playlist_id = p.id) AS total_ms
         FROM playlists p WHERE (@kind IS NULL OR p.kind = @kind) ORDER BY fold(p.name)`
      )
      .all({ kind: kind === "setlist" || kind === "playlist" ? kind : null });
    const covers = db.prepare(
      `SELECT s.cover FROM playlist_songs ps JOIN songs s ON s.id = ps.song_id
       WHERE ps.playlist_id = ? AND s.cover IS NOT NULL ORDER BY ps.position LIMIT 4`
    );
    return rows.map((r) => ({ ...r, covers: covers.all(r.id).map((c) => c.cover) }));
  },
  getPlaylist: (id) => {
    const playlist = db.prepare("SELECT * FROM playlists WHERE id = ?").get(id);
    need(playlist, "Playlist introuvable.");
    const songs = db
      .prepare(
        `SELECT ${LIST_COLS}, ps.position, ps.note AS entry_note, ps.transpose AS entry_transpose
         FROM songs JOIN playlist_songs ps ON ps.song_id = songs.id WHERE ps.playlist_id = ? ORDER BY ps.position`
      )
      .all(id)
      .map(rowOut);
    return { ...playlist, songs, total_ms: songs.reduce((t, x) => t + (x.duration_ms || 0), 0) };
  },

  // Note de scène et transposition propres à un morceau d'une setlist (transpose null = transposition habituelle du morceau)
  setEntry: ({ playlist_id, song_id, note, transpose }) => {
    const t = transpose === "" || transpose == null ? null : Math.max(-11, Math.min(11, parseInt(transpose, 10) || 0));
    return db
      .prepare("UPDATE playlist_songs SET note = ?, transpose = ? WHERE playlist_id = ? AND song_id = ?")
      .run(str(note, 300), t, playlist_id, song_id).changes;
  },

  createPlaylist: (name, kind) => {
    name = str(name, 60);
    need(name, "Le nom est obligatoire.");
    need(!db.prepare("SELECT 1 FROM playlists WHERE fold(name) = fold(?)").get(name), "Une playlist ou une setlist porte déjà ce nom.");
    return db.prepare("INSERT INTO playlists (name, kind) VALUES (?, ?)").run(name, kind === "setlist" ? "setlist" : "playlist").lastInsertRowid;
  },

  renamePlaylist: (id, name) => {
    name = str(name, 60);
    need(name, "Le nom est obligatoire.");
    need(!db.prepare("SELECT 1 FROM playlists WHERE fold(name) = fold(?) AND id != ?").get(name, id), "Une playlist ou une setlist porte déjà ce nom.");
    return db.prepare("UPDATE playlists SET name = ? WHERE id = ?").run(name, id).changes;
  },

  deletePlaylist: (id) => db.prepare("DELETE FROM playlists WHERE id = ?").run(id).changes,

  // Ajoute des morceaux en fin de playlist (ceux qui y sont déjà sont ignorés)
  addToPlaylist: ({ playlist_id, song_ids }) =>
    db.transaction(() => {
      need(db.prepare("SELECT 1 FROM playlists WHERE id = ?").get(playlist_id), "Playlist introuvable.");
      let pos = db.prepare("SELECT COALESCE(MAX(position), -1) AS m FROM playlist_songs WHERE playlist_id = ?").get(playlist_id).m;
      const ins = db.prepare("INSERT OR IGNORE INTO playlist_songs (playlist_id, song_id, position) SELECT ?, id, ? FROM songs WHERE id = ?");
      let added = 0;
      for (const sid of [...new Set((song_ids || []).map(Number))]) added += ins.run(playlist_id, ++pos, sid).changes;
      return added;
    })(),

  removeFromPlaylist: ({ playlist_id, song_id }) =>
    db.transaction(() => {
      const r = db.prepare("DELETE FROM playlist_songs WHERE playlist_id = ? AND song_id = ?").run(playlist_id, song_id).changes;
      renumber(playlist_id);
      return r;
    })(),

  // Monte (dir = -1) ou descend (dir = 1) un morceau dans la playlist
  moveInPlaylist: ({ playlist_id, song_id, dir }) =>
    db.transaction(() => {
      const ids = db.prepare("SELECT song_id FROM playlist_songs WHERE playlist_id = ? ORDER BY position").all(playlist_id).map((r) => r.song_id);
      const i = ids.indexOf(song_id), j = i + (dir < 0 ? -1 : 1);
      if (i < 0 || j < 0 || j >= ids.length) return 0;
      [ids[i], ids[j]] = [ids[j], ids[i]];
      const upd = db.prepare("UPDATE playlist_songs SET position = ? WHERE playlist_id = ? AND song_id = ?");
      ids.forEach((sid, k) => upd.run(k, playlist_id, sid));
      return 1;
    })(),

  // Fixe d'un coup les playlists d'un morceau (cases cochées dans la fenêtre « Playlists »)
  setSongPlaylists: ({ song_id, playlist_ids }) =>
    db.transaction(() => {
      const want = new Set((playlist_ids || []).map(Number));
      const have = db.prepare("SELECT playlist_id FROM playlist_songs WHERE song_id = ?").all(song_id).map((r) => r.playlist_id);
      for (const pid of have) if (!want.has(pid)) { db.prepare("DELETE FROM playlist_songs WHERE playlist_id = ? AND song_id = ?").run(pid, song_id); renumber(pid); }
      for (const pid of want) if (!have.includes(pid)) api.addToPlaylist({ playlist_id: pid, song_ids: [song_id] });
    })(),

  songPlaylistIds: (song_id) => db.prepare("SELECT playlist_id FROM playlist_songs WHERE song_id = ?").all(song_id).map((r) => r.playlist_id),

  // Fichiers de pochettes référencés (ménage des fichiers orphelins)
  coverFiles: () => db.prepare("SELECT DISTINCT cover FROM songs WHERE cover IS NOT NULL").all().map((r) => r.cover),
};

function backupTo(file) {
  return db.backup(file);
}

module.exports = { init, close, backupTo, api, COVER_RE, AUDIO_EXT };
