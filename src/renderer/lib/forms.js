// Éditeur de morceau : métadonnées, fichier audio, tablature (collage, import de fichier, paroles)
(function (A) {
  const esc = A.esc;
  const val = (f, k) => (f.elements[k] ? f.elements[k].value : "");
  const SECTIONS = ["Intro", "Couplet", "Refrain", "Pont", "Solo", "Outro"];
  const TUNINGS = ["EADGBE", "DADGBE", "DADGAD", "DGDGBD", "DADF#AD", "D#G#C#F#A#D#"];

  A.openSongForm = ({ song = null, prefill = {} } = {}) => {
    const s = { ...prefill, ...(song || {}) };
    let audioPath = s.audio_path || null;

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
            <button type="button" class="btn small" id="get-lyrics">📝 Chercher les paroles</button>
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

        $m("#get-lyrics").onclick = async () => {
          const title = val(f, "title").trim();
          if (!title) return (err.textContent = "Saisis d'abord le titre (et l'artiste) du morceau.");
          const btn = $m("#get-lyrics"); btn.disabled = true; btn.textContent = "Recherche…"; err.textContent = "";
          try {
            const r = await A.api("findLyrics", { title, artist: val(f, "artist").trim(), duration_ms: s.duration_ms });
            if (!r.found) err.textContent = "Aucune parole trouvée pour ce morceau.";
            else {
              chart.value = (chart.value.trim() ? chart.value.replace(/\s+$/, "") + "\n\n" : "") + "[Paroles]\n" + r.lyrics;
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
            audio_path: audioPath, cover: s.cover || null, preview_url: s.preview_url || "", duration_ms: s.duration_ms || null, source_id: s.source_id || null,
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
})(window.Vega);
