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
})(window.Vega);
