// Éditeur de morceau : métadonnées, fichier audio, tablature (collage, import de fichier, paroles)
(function (A) {
  const esc = A.esc;
  const val = (f, k) => (f.elements[k] ? f.elements[k].value : "");
  const SECTIONS = ["Intro", "Couplet", "Refrain", "Pont", "Solo", "Outro"];
  const TUNINGS = ["EADGBE", "DADGBE", "DADGAD", "DGDGBD", "DADF#AD", "D#G#C#F#A#D#"];

  A.openSongForm = ({ song = null, prefill = {} } = {}) => {
    const s = { ...prefill, ...(song || {}) };
    let audioPath = s.audio_path || null;
    let lrcText = s.lrc || ""; // paroles synchronisées (conservées telles quelles)

    A.openModal({
      title: song ? "Modifier le morceau" : "Nouveau morceau",
      wide: false,
      html: `<form novalidate>
        <div class="row">
          <label class="field"><span>Titre</span><input type="text" name="title" maxlength="150" value="${esc(s.title || "")}" /></label>
          <label class="field"><span>Artiste</span><input type="text" name="artist" maxlength="100" value="${esc(s.artist || "")}" /></label>
        </div>
        <div class="row">
          <label class="field"><span>Album</span><input type="text" name="album" maxlength="120" value="${esc(s.album || "")}" /></label>
          <label class="field" style="max-width:110px"><span>Année</span><input type="number" name="year" min="1000" max="2100" value="${s.year ?? ""}" /></label>
          <label class="field"><span>Genre</span><input type="text" name="genre" maxlength="40" value="${esc(s.genre || "")}" /></label>
        </div>
        <div class="row">
          <label class="field"><span>Tonalité</span><input type="text" name="song_key" maxlength="12" placeholder="Ex. : Am, G" value="${esc(s.song_key || "")}" /></label>
          <label class="field"><span>Capo (case)</span><select name="capo">${Array.from({ length: 13 }, (_, i) => `<option value="${i}" ${(s.capo || 0) === i ? "selected" : ""}>${i === 0 ? "Sans capo" : "Case " + i}</option>`).join("")}</select></label>
          <label class="field"><span>Accordage</span><input type="text" name="tuning" list="tunings" maxlength="20" value="${esc(s.tuning || "EADGBE")}" /><datalist id="tunings">${TUNINGS.map((t) => `<option value="${t}">`).join("")}</datalist></label>
        </div>
        <div class="row">
          <label class="field"><span>Tempo (BPM)</span><input type="number" name="bpm" min="20" max="300" value="${s.bpm ?? ""}" /></label>
          <label class="field"><span>Difficulté</span><select name="difficulty"><option value="">—</option>${[1, 2, 3].map((n) => `<option value="${n}" ${s.difficulty === n ? "selected" : ""}>${A.LEVELS[n]}</option>`).join("")}</select></label>
          <label class="field"><span>Étiquettes (séparées par des virgules)</span><input type="text" name="tags" maxlength="200" placeholder="rock, facile, soirée…" value="${esc(s.tags || "")}" /></label>
        </div>
        <div class="field"><span>Fichier audio (facultatif)</span>
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><button type="button" class="btn small" id="pick-audio">Choisir un fichier…</button>
            <span class="muted" id="audio-name"></span><button type="button" class="btn small" id="rm-audio" hidden>Retirer</button></div>
          <div class="hint">Un fichier que tu possèdes (mp3, m4a, flac, wav…). Il reste à son emplacement : Vega ne le copie pas.</div></div>
        <div class="field"><span>Tablature : accords au-dessus des paroles</span>
          <div class="edit-tools">
            <button type="button" class="btn small" id="import-file">📂 Importer un fichier</button>
            <button type="button" class="btn small" id="get-lyrics">📝 Chercher les paroles</button><span class="muted" id="lrc-flag"></span>
            <select id="ins-section" aria-label="Insérer une section"><option value="">Insérer une section…</option>${SECTIONS.map((x) => `<option>${x}</option>`).join("")}</select>
            <button type="button" class="btn small" id="toggle-preview">👁 Aperçu</button>
          </div>
          <textarea class="chart-edit" name="chart" spellcheck="false" placeholder="Colle ici une tablature : accords sur une ligne, paroles juste en dessous.&#10;&#10;[Couplet]&#10;Am        F&#10;Je marche seul&#10;&#10;Les formats Ultimate Guitar (balises [ch]) et ChordPro ([Am]Je marche) sont convertis automatiquement.">${esc(s.chart || "")}</textarea>
          <div class="preview-box chart" id="preview" hidden></div>
          <div class="hint">Paroles : base communautaire LRCLIB. Elles restent la propriété de leurs auteurs, pour un usage personnel.</div></div>
        <label class="field"><span>Notes</span><textarea name="notes" maxlength="2000" style="min-height:56px">${esc(s.notes || "")}</textarea></label>
        <div class="form-error" role="alert"></div>
        <div class="modal-foot"><button type="button" class="btn" data-cancel>Annuler</button><button class="btn primary">${song ? "Enregistrer" : "Ajouter"}</button></div>
      </form>`,
      onMount(modal, close) {
        const f = A.$("form", modal), err = A.$(".form-error", modal), chart = f.elements.chart;
        const $m = (sel) => A.$(sel, modal);
        A.$("[data-cancel]", modal).onclick = close;

        // ----- Fichier audio -----
        const syncAudio = () => {
          $m("#audio-name").textContent = audioPath ? audioPath.split(/[\\/]/).pop() : "Aucun";
          $m("#rm-audio").hidden = !audioPath;
        };
        $m("#pick-audio").onclick = async () => { const p = await A.api("pickAudio"); if (p) { audioPath = p; syncAudio(); } };
        $m("#rm-audio").onclick = () => { audioPath = null; syncAudio(); };
        syncAudio();

        // ----- Tablature -----
        const insertAtCursor = (text) => {
          const { selectionStart: a, selectionEnd: b } = chart;
          chart.value = chart.value.slice(0, a) + text + chart.value.slice(b);
          chart.selectionStart = chart.selectionEnd = a + text.length;
          chart.focus();
        };
        $m("#ins-section").onchange = (e) => { if (e.target.value) insertAtCursor(`${chart.selectionStart > 0 && !/\n$/.test(chart.value.slice(0, chart.selectionStart)) ? "\n" : ""}[${e.target.value}]\n`); e.target.value = ""; };
        const preview = $m("#preview");
        $m("#toggle-preview").onclick = () => {
          preview.hidden = !preview.hidden;
          if (!preview.hidden) preview.innerHTML = window.VegaChart.toHtml(window.VegaChart.normalize(chart.value).text) || `<span class="muted">Rien à afficher.</span>`;
        };
        chart.addEventListener("input", () => { if (!preview.hidden) preview.innerHTML = window.VegaChart.toHtml(window.VegaChart.normalize(chart.value).text); });

        $m("#import-file").onclick = async () => {
          try {
            const r = await A.api("importChartFile");
            if (!r) return;
            chart.value = r.text;
            if (!f.elements.title.value) {
              const m = /^(.+?)\s+-\s+(.+)$/.exec(r.name); // « Artiste - Titre »
              if (m && !f.elements.artist.value) { f.elements.artist.value = m[1]; f.elements.title.value = m[2]; } else f.elements.title.value = r.name;
            }
            err.textContent = "";
          } catch (e) { err.textContent = A.errMsg(e); }
        };

        const flag = () => ($m("#lrc-flag").textContent = lrcText ? "✓ paroles synchronisées" : "");
        flag();
        $m("#get-lyrics").onclick = async () => {
          const title = val(f, "title").trim();
          if (!title) return (err.textContent = "Saisis d'abord le titre (et l'artiste) du morceau.");
          const btn = $m("#get-lyrics"); btn.disabled = true; btn.textContent = "Recherche…"; err.textContent = "";
          try {
            const r = await A.api("findLyrics", { title, artist: val(f, "artist").trim(), duration_ms: s.duration_ms });
            if (!r.found) err.textContent = "Aucune parole trouvée pour ce morceau.";
            else {
              chart.value = (chart.value.trim() ? chart.value.replace(/\s+$/, "") + "\n\n" : "") + "[Paroles]\n" + r.lyrics;
              if (r.synced) { lrcText = r.synced; flag(); }
              A.toast("Paroles ajoutées : place maintenant les accords au-dessus");
            }
          } catch (e) { err.textContent = A.errMsg(e); }
          btn.disabled = false; btn.textContent = "📝 Chercher les paroles";
        };

        f.onsubmit = async (e) => {
          e.preventDefault();
          const data = {
            title: val(f, "title"), artist: val(f, "artist"), album: val(f, "album"), year: val(f, "year"), genre: val(f, "genre"),
            song_key: val(f, "song_key"), capo: val(f, "capo"), tuning: val(f, "tuning"), bpm: val(f, "bpm"),
            difficulty: val(f, "difficulty"), tags: val(f, "tags"), chart: val(f, "chart"), notes: val(f, "notes"),
            audio_path: audioPath, lrc: lrcText || null, cover: s.cover || null, preview_url: s.preview_url || "", duration_ms: s.duration_ms || null, source_id: s.source_id || null,
          };
          try {
            let id = song && song.id;
            if (song) await A.api("updateSong", song.id, data);
            else id = await A.api("addSong", data);
            close();
            A.toast(song ? "Morceau enregistré" : "Morceau ajouté");
            A.openSong(id);
          } catch (e2) { err.textContent = A.errMsg(e2); }
        };
      },
    });
  };

  /* ================= Playlists ================= */

  // Demande un nom (création ou renommage) ; renvoie le nom saisi, ou null si annulé
  A.promptName = ({ title, value = "", ok = "Enregistrer" }) =>
    new Promise((resolve) => {
      let done = false;
      const finish = (v) => { if (!done) { done = true; resolve(v); } };
      A.openModal({
        title,
        html: `<form novalidate><label class="field"><span>Nom de la playlist</span><input type="text" name="name" maxlength="60" value="${esc(value)}" /></label>
          <div class="form-error" role="alert"></div>
          <div class="modal-foot"><button type="button" class="btn" data-cancel>Annuler</button><button class="btn primary">${esc(ok)}</button></div></form>`,
        onClose: () => finish(null),
        onMount(modal, close) {
          const f = A.$("form", modal);
          A.$("[data-cancel]", modal).onclick = close;
          f.onsubmit = (e) => {
            e.preventDefault();
            const v = f.elements.name.value.trim();
            if (!v) return (A.$(".form-error", modal).textContent = "Saisis un nom.");
            finish(v); close();
          };
        },
      });
    });

  // Cocher les playlists qui contiennent un morceau (et en créer une au passage)
  A.openPlaylistPicker = async (songId) => {
    const [lists, current] = await Promise.all([A.api("listPlaylists"), A.api("songPlaylistIds", songId)]);
    A.openModal({
      title: "Ajouter à une playlist",
      html: `<form novalidate>
        ${lists.length ? `<div class="pick-list">${lists.map((p) => `<label class="pick"><input type="checkbox" name="pl" value="${p.id}" ${current.includes(p.id) ? "checked" : ""} /> <span>${esc(p.name)}</span> <span class="muted">${p.song_count} morceau${p.song_count > 1 ? "x" : ""}</span></label>`).join("")}</div>` : `<p class="muted">Tu n'as pas encore de playlist.</p>`}
        <label class="field" style="margin-top:12px"><span>Nouvelle playlist (facultatif)</span><input type="text" name="newname" maxlength="60" placeholder="Ex. : À apprendre, Soirée feu de camp…" /></label>
        <div class="form-error" role="alert"></div>
        <div class="modal-foot"><button type="button" class="btn" data-cancel>Annuler</button><button class="btn primary">Enregistrer</button></div></form>`,
      onMount(modal, close) {
        const f = A.$("form", modal);
        A.$("[data-cancel]", modal).onclick = close;
        f.onsubmit = async (e) => {
          e.preventDefault();
          try {
            const ids = [...f.querySelectorAll("[name=pl]:checked")].map((c) => Number(c.value));
            const name = f.elements.newname.value.trim();
            if (name) ids.push(await A.api("createPlaylist", name));
            await A.api("setSongPlaylists", { song_id: songId, playlist_ids: ids });
            close(); A.toast("Playlists mises à jour"); A.refresh();
          } catch (err) { A.$(".form-error", modal).textContent = A.errMsg(err); }
        };
      },
    });
  };

  // Ajouter plusieurs morceaux de la bibliothèque à une playlist
  A.openAddSongsModal = async (playlistId) => {
    const [pl, all] = await Promise.all([A.api("getPlaylist", playlistId), A.api("listSongs", { sort: "title" })]);
    const inList = new Set(pl.songs.map((s) => s.id));
    const rows = all.filter((s) => !inList.has(s.id));
    A.openModal({
      title: `Ajouter à « ${pl.name} »`,
      html: `<form novalidate>
        ${rows.length ? `<input type="search" id="filter" placeholder="Filtrer les morceaux…" style="margin-bottom:10px" />
          <div class="pick-list" id="songs">${rows.map((s) => `<label class="pick" data-t="${esc((s.title + " " + s.artist).toLowerCase())}"><input type="checkbox" name="song" value="${s.id}" /> <span>${esc(s.title)}</span> <span class="muted">${esc(s.artist)}</span></label>`).join("")}</div>`
          : `<p class="muted">Tous les morceaux de ta bibliothèque sont déjà dans cette playlist.</p>`}
        <div class="form-error" role="alert"></div>
        <div class="modal-foot"><button type="button" class="btn" data-cancel>Annuler</button>${rows.length ? `<button class="btn primary" id="ok">Ajouter</button>` : ""}</div></form>`,
      onMount(modal, close) {
        const f = A.$("form", modal);
        A.$("[data-cancel]", modal).onclick = close;
        const filter = A.$("#filter", modal);
        if (filter) filter.oninput = () => modal.querySelectorAll(".pick").forEach((l) => (l.hidden = !l.dataset.t.includes(filter.value.trim().toLowerCase())));
        f.onsubmit = async (e) => {
          e.preventDefault();
          const ids = [...f.querySelectorAll("[name=song]:checked")].map((c) => Number(c.value));
          if (!ids.length) return (A.$(".form-error", modal).textContent = "Coche au moins un morceau.");
          try { const n = await A.api("addToPlaylist", { playlist_id: playlistId, song_ids: ids }); close(); A.toast(`${n} morceau${n > 1 ? "x" : ""} ajouté${n > 1 ? "s" : ""}`); A.refresh(); }
          catch (err) { A.$(".form-error", modal).textContent = A.errMsg(err); }
        };
      },
    });
  };

  /* ================= Vidéo YouTube ================= */

  // Réglage de la recherche automatique : clé gratuite de l'API YouTube (elle reste dans l'application)
  A.openYoutubeKeyForm = (onDone) => {
    A.openModal({
      title: "Recherche automatique des vidéos",
      html: `<form novalidate>
        <p>Avec une <b>clé gratuite</b> de l'API YouTube, Vega trouve tout seul la vidéo de chaque morceau et te propose les résultats. Sans clé, tu peux coller le lien de la vidéo.</p>
        <ol class="steps">
          <li>Ouvre la <a href="https://console.cloud.google.com/apis/library/youtube.googleapis.com" target="_blank" rel="noopener">console Google Cloud</a> et crée un projet (gratuit).</li>
          <li>Active l'API <b>YouTube Data API v3</b>.</li>
          <li>Crée une <b>clé API</b> (menu « Identifiants ») et colle-la ci-dessous.</li>
        </ol>
        <label class="field"><span>Clé API YouTube</span><input type="password" name="key" autocomplete="off" spellcheck="false" placeholder="${A.state.config.hasYoutubeKey ? "Une clé est déjà enregistrée" : "AIza…"}" /></label>
        <div class="hint">Le quota gratuit permet environ 100 recherches par jour. La clé est enregistrée sur ton ordinateur uniquement.</div>
        <div class="form-error" role="alert"></div>
        <div class="modal-foot">
          ${A.state.config.hasYoutubeKey ? `<button type="button" class="btn danger" data-remove style="margin-right:auto">Supprimer la clé</button>` : ""}
          <button type="button" class="btn" data-cancel>Annuler</button><button class="btn primary">Enregistrer</button>
        </div></form>`,
      onMount(modal, close) {
        const f = A.$("form", modal), err = A.$(".form-error", modal);
        A.$("[data-cancel]", modal).onclick = close;
        const save = async (key) => {
          try {
            await A.api("setYoutubeKey", key);
            A.state.config = await A.api("getConfig");
            close();
            A.toast(key ? "Clé enregistrée" : "Clé supprimée");
            if (onDone) onDone();
          } catch (e) { err.textContent = A.errMsg(e); }
        };
        f.onsubmit = (e) => { e.preventDefault(); if (!f.elements.key.value.trim()) return (err.textContent = "Colle ta clé API."); save(f.elements.key.value); };
        const rm = A.$("[data-remove]", modal); if (rm) rm.onclick = () => save("");
      },
    });
  };

  // Choisir la vidéo d'un morceau : résultats de recherche (avec clé) ou lien collé
  A.openVideoFinder = (song) => {
    A.openModal({
      title: `Vidéo de « ${song.title} »`,
      wide: true,
      html: `<div id="auto" style="margin-bottom:14px"></div>
        <form novalidate>
          <label class="field"><span>Coller un lien YouTube</span><input type="text" name="link" placeholder="https://www.youtube.com/watch?v=…" /></label>
          <div class="hint">Astuce : « Chercher sur YouTube ↗ » ouvre la recherche dans ton navigateur. Copie l'adresse de la bonne vidéo, puis colle-la ici.</div>
          <div class="form-error" role="alert"></div>
          <div class="modal-foot"><button type="button" class="btn" id="ext" style="margin-right:auto">Chercher sur YouTube ↗</button>
            <button type="button" class="btn" data-cancel>Annuler</button><button class="btn primary">Utiliser ce lien</button></div>
        </form>`,
      onMount(modal, close) {
        const f = A.$("form", modal), err = A.$(".form-error", modal), auto = A.$("#auto", modal);
        A.$("[data-cancel]", modal).onclick = close;
        A.$("#ext", modal).onclick = () => A.api("openListen", { service: "youtube", title: song.title, artist: song.artist }).catch((e) => (err.textContent = A.errMsg(e)));
        const choose = async (video) => {
          try { await A.api("setYoutube", { id: song.id, video }); close(); A.toast("Vidéo associée au morceau"); A.refresh(); }
          catch (e) { err.textContent = A.errMsg(e); }
        };
        f.onsubmit = (e) => {
          e.preventDefault();
          const link = f.elements.link.value.trim();
          if (!link) return (err.textContent = "Colle l'adresse d'une vidéo YouTube.");
          if (!window.VegaYoutube.extractId(link)) return (err.textContent = "Ce lien n'est pas une adresse de vidéo YouTube.");
          choose(link);
        };

        const noKey = () => {
          auto.innerHTML = `<div class="subbox" style="margin:0"><b>Recherche automatique</b><div class="hint" style="margin:4px 0 10px">Avec une clé gratuite de l'API YouTube, Vega trouve la vidéo pour toi.</div><button type="button" class="btn small" id="cfg">Configurer</button></div>`;
          A.$("#cfg", modal).onclick = () => { close(); A.openYoutubeKeyForm(() => A.openVideoFinder(song)); };
        };
        if (!A.state.config.hasYoutubeKey) return noKey();
        auto.innerHTML = `<div class="muted">Recherche de la vidéo…</div>`;
        A.api("searchYoutube", { title: song.title, artist: song.artist }).then((rows) => {
          if (!modal.isConnected) return;
          if (!rows.length) { auto.innerHTML = `<div class="muted">Aucune vidéo lisible dans Vega n'a été trouvée : colle un lien ci-dessous.</div>`; return; }
          auto.innerHTML = `<div class="muted" style="margin-bottom:6px">Choisis la bonne vidéo :</div>` + rows.map((r, i) => `<div class="vid-result" data-i="${i}">
            ${r.thumb ? `<img src="${esc(r.thumb)}" alt="" />` : `<div class="th"></div>`}
            <div style="min-width:0"><div class="t">${esc(r.title)}</div><div class="sub">${esc(r.channel)}</div></div>
            <button type="button" class="btn small primary" data-pick>Choisir</button></div>`).join("") +
            `<div class="hint" style="margin-top:6px"><button type="button" class="pl-chip" id="cfg2">Réglages de la recherche</button></div>`;
          auto.querySelectorAll(".vid-result").forEach((row) => (A.$("[data-pick]", row).onclick = () => choose(rows[Number(row.dataset.i)].id)));
          A.$("#cfg2", modal).onclick = () => { close(); A.openYoutubeKeyForm(() => A.openVideoFinder(song)); };
        }).catch((e) => {
          if (!modal.isConnected) return;
          auto.innerHTML = `<div class="warn">${esc(A.errMsg(e))}</div><button type="button" class="btn small" id="cfg3">Réglages de la recherche</button>`;
          A.$("#cfg3", modal).onclick = () => { close(); A.openYoutubeKeyForm(() => A.openVideoFinder(song)); };
        });
      },
    });
  };
})(window.Vega);
