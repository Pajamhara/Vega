// Fiche d'un morceau : tablature (style Ultimate Guitar), transposition, capo, défilement, métronome, diagrammes d'accords
(function (A) {
  const VC = () => window.VegaChart;
  const prefs = new Map(); // réglages d'affichage de chaque morceau pendant la session
  let cleanup = null;
  A.songCleanup = () => { if (cleanup) cleanup(); cleanup = null; if (A.video) A.video.destroy(); };

  A.views.song = {
    async render(root) {
      A.songCleanup();
      const id = A.state.songId;
      const song = await A.api("getSong", id);
      const v = prefs.get(id) || { transpose: song.transpose, capo: song.capo, size: 15, speed: 4, chords: true };
      prefs.set(id, v);
      let mode = null, pos = 0, raf = null, last = 0, saveTimer = null; // mode : null | "speed" | "follow"
      const bpm0 = song.bpm || 90;

      const sub = [song.album, song.year].filter(Boolean).join(" · ");
      const speeds = [0.5, 0.75, 1, 1.25, 1.5];
      const videoCard = song.youtube_id ? `<section class="card" id="video-card">
        <div class="card-head"><h2>Vidéo</h2><div class="head-actions">
          <label class="ctl"><span class="lbl">Vitesse</span><select id="vspeed" aria-label="Vitesse de la vidéo">${speeds.map((x) => `<option value="${x}" ${x === 1 ? "selected" : ""}>${x} ×</option>`).join("")}</select></label>
          <button class="btn small" id="vchange">Changer</button><button class="btn small" id="vwindow" title="Ouvrir dans une fenêtre de Vega">Fenêtre</button><button class="btn small danger" id="vremove">Retirer</button></div></div>
        <div class="video-wrap" id="video-wrap"><div class="video-box" id="video-box"><img src="https://i.ytimg.com/vi/${A.esc(song.youtube_id)}/hqdefault.jpg" alt="" /><button class="playbtn" id="vplay" aria-label="Lancer la vidéo">▶</button></div>
          <button class="mini-back" id="mini-back" hidden>⤴ Revenir à la vidéo</button></div>
        <div class="warn" id="video-msg" hidden></div></section>` : "";
      const lrcCard = song.lrc ? `<section class="card" id="lrc-card"><div class="card-head"><h2>Paroles synchronisées</h2><span class="muted" id="lrc-state">Lance la lecture : la ligne en cours s'illumine. Clique sur une ligne pour t'y rendre.</span></div><div class="lrc" id="lrc"></div></section>` : "";
      const playLabel = song.audio_path ? "▶ Écouter" : song.preview_url ? "▶ Extrait de 30 s" : "";
      root.innerHTML = `
        <button class="btn small back" id="back">← Bibliothèque</button>
        <div class="song-head">
          <div class="cover">${song.cover ? `<img data-cover="${A.esc(song.cover)}" alt="" />` : `<div class="ph" style="background:hsl(${A.hue(song.artist || song.title)} 28% 24%)">♪</div>`}</div>
          <div style="flex:1;min-width:0">
            <h1>${A.esc(song.title)}</h1>
            <div class="sub" style="font-size:15px">${A.esc(song.artist || "Artiste inconnu")}${sub ? ` <span class="muted">· ${A.esc(sub)}</span>` : ""}</div>
            <div class="chips">
              ${song.song_key ? `<span class="mini acc">Tonalité ${A.esc(song.song_key)}</span>` : ""}
              ${song.capo ? `<span class="mini">Capo case ${song.capo}</span>` : ""}
              ${song.tuning && song.tuning !== "EADGBE" ? `<span class="mini">Accordage ${A.esc(song.tuning)}</span>` : ""}
              ${song.bpm ? `<span class="mini">${song.bpm} BPM</span>` : ""}
              ${song.difficulty ? `<span class="mini">${A.LEVELS[song.difficulty]}</span>` : ""}
              ${song.tags ? song.tags.split(",").map((t) => `<span class="mini">#${A.esc(t)}</span>`).join("") : ""}
              ${song.playlists.map((p) => `<button class="pl-chip" data-pl="${p.id}">🎵 ${A.esc(p.name)}</button>`).join("")}
            </div>
            <div class="head-actions" style="margin-top:12px">
              ${playLabel ? `<button class="btn primary" id="play">${playLabel}</button>` : `<button class="btn" id="attach">♪ Associer un fichier audio</button>`}
              <button class="btn ${song.favorite ? "on" : ""}" id="fav">${song.favorite ? "★ Favori" : "☆ Favori"}</button>
              <button class="btn" id="playlist">🎵 Playlists</button>
              <button class="btn" id="video-open" title="Voir la vidéo du morceau dans Vega">▶ Vidéo YouTube</button>
              <button class="btn" id="concert" title="Tablature en très grand, plein écran" ${song.chart ? "" : "disabled"}>🎤 Mode concert</button>
              ${song.lrc ? "" : `<button class="btn" id="get-lrc" title="Récupérer les paroles horodatées pour les suivre en musique">⏱ Paroles synchronisées</button>`}
              <button class="btn" id="sp" title="Ouvrir la recherche sur Spotify dans ton navigateur">Spotify ↗</button>
              <button class="btn" id="edit">Modifier</button>
              <button class="btn" id="export" ${song.chart ? "" : "disabled"}>Exporter</button>
              <button class="btn danger" id="del">Supprimer</button>
            </div>
            ${song.audio_path ? "" : `<div class="hint" style="margin-top:8px">Pas encore de fichier audio ? Associe tout ton dossier de musique d'un coup depuis la Bibliothèque (« 🎵 Associer ma musique »).</div>`}
          </div>
        </div>
        ${videoCard}
        ${lrcCard}
        ${song.chart ? `
        <div class="songbar" role="toolbar" aria-label="Réglages de la tablature">
          <div class="ctl"><span class="lbl">Transposer</span><button class="btn small" id="tr-down" aria-label="Un demi-ton plus bas">−</button><span class="val" id="tr-val"></span><button class="btn small" id="tr-up" aria-label="Un demi-ton plus haut">+</button><button class="btn small" id="tr0" title="Revenir à l'original">↺</button></div>
          <label class="ctl"><span class="lbl">Capo</span><select id="capo">${Array.from({ length: 10 }, (_, i) => `<option value="${i}" ${v.capo === i ? "selected" : ""}>${i === 0 ? "Sans" : "Case " + i}</option>`).join("")}</select></label>
          <div class="ctl"><span class="lbl">Taille</span><button class="btn small" id="sz-down" aria-label="Réduire le texte">A−</button><button class="btn small" id="sz-up" aria-label="Agrandir le texte">A+</button></div>
          <div class="ctl"><button class="btn small" id="scroll">▶ Défilement</button><input type="range" id="speed" min="1" max="10" value="${v.speed}" aria-label="Vitesse de défilement" /><button class="btn small" id="follow" title="La tablature avance au rythme de la musique ou de la vidéo en cours de lecture">🎧 Suivre la musique</button></div>
          <div class="ctl"><button class="btn small" id="metro">♩ Métronome</button><input type="number" id="bpm" min="20" max="300" value="${bpm0}" aria-label="Tempo en BPM" /><span id="beats">${[0, 1, 2, 3].map((i) => `<span class="beat" data-b="${i}"></span>`).join(" ")}</span></div>
          <button class="btn small ${v.chords ? "on" : ""}" id="chords-toggle">🎸 Accords</button>
        </div>
        <section class="card" id="chart-card"><div class="chart" id="chart"></div></section>
        <section class="card" id="chords-card" ${v.chords ? "" : "hidden"}><div class="card-head"><h2>Accords du morceau</h2><span class="muted" id="chords-note"></span></div><div class="chord-grid" id="chord-grid"></div></section>`
        : `<section class="card">${A.emptyState("Ce morceau n'a pas encore de tablature. Colle-la depuis un texte copié, importe un fichier, ou récupère les paroles pour y placer les accords toi-même.", "✏️ Ajouter la tablature", "add-chart")}
            <div style="text-align:center;margin-top:-8px"><button class="btn" id="lyrics-only">📝 Chercher les paroles</button> <button class="btn" id="import-chart">📂 Importer un fichier</button></div></section>`}
        ${song.notes ? `<section class="card"><div class="card-head"><h2>Notes</h2></div><p style="white-space:pre-wrap;margin:0">${A.esc(song.notes)}</p></section>` : ""}`;

      A.hydrateCovers(root);
      const $ = (s) => A.$(s, root);
      const stops = []; // actions à exécuter en quittant la fiche (minuteurs, observateurs…)
      cleanup = () => stops.forEach((fn) => fn());

      /* ----- Actions générales ----- */
      $("#back").onclick = () => A.go("library");
      $("#edit").onclick = () => A.openSongForm({ song });
      $("#playlist").onclick = () => A.openPlaylistPicker(id);
      root.querySelectorAll("[data-pl]").forEach((b) => (b.onclick = () => { A.state.playlistId = Number(b.dataset.pl); A.state.view = "playlists"; A.refresh(); }));
      const listen = (service) => () => A.api("openListen", { service, title: song.title, artist: song.artist }).catch((e) => A.toast(A.errMsg(e)));
      const openWin = () => A.api("openVideoWindow", song.youtube_id).catch((e) => A.toast(A.errMsg(e)));
      const startVideo = () => {
        const msg = $("#video-msg"); msg.hidden = true;
        A.video.mount($("#video-box"), {
          id: song.youtube_id, songId: id, autoplay: true, rate: Number($("#vspeed").value),
          onError: (code, text) => { msg.hidden = false; msg.innerHTML = `<span>${A.esc(text)}</span><button class="btn small" id="vwin2">Ouvrir dans une fenêtre Vega</button>`; $("#vwin2").onclick = openWin; },
        });
      };
      $("#concert").onclick = () => A.concert.open({ entries: [{ id }], index: 0 });
      const getLrc = $("#get-lrc");
      if (getLrc) getLrc.onclick = async () => {
        getLrc.disabled = true; getLrc.textContent = "Recherche…";
        try {
          const r = await A.api("findLyrics", { title: song.title, artist: song.artist, duration_ms: song.duration_ms });
          if (r.found && r.synced) { await A.api("setLrc", { id, lrc: r.synced }); A.toast("Paroles synchronisées ajoutées"); A.refresh(); return; }
          A.toast(r.found ? "Ce morceau n'a pas de paroles synchronisées dans la base." : "Aucune parole trouvée pour ce morceau.");
        } catch (e) { A.toast(A.errMsg(e)); }
        getLrc.disabled = false; getLrc.textContent = "⏱ Paroles synchronisées";
      };

      // Paroles synchronisées : la ligne en cours (audio ou vidéo) est mise en valeur, un clic y envoie la lecture
      if (song.lrc) {
        const lines = window.VegaLrc.parse(song.lrc).lines, box = $("#lrc");
        box.innerHTML = lines.map((l, i) => `<div class="lrc-line" data-i="${i}">${A.esc(l.text) || "♪"}</div>`).join("");
        let cur = -1;
        const setActive = (i) => {
          const old = box.querySelector(".lrc-line.on"); if (old) old.classList.remove("on");
          cur = i;
          const el = i >= 0 ? box.children[i] : null;
          if (el) { el.classList.add("on"); box.scrollTop = el.offsetTop - box.clientHeight / 2 + el.clientHeight / 2; }
        };
        box.addEventListener("click", (e) => {
          const el = e.target.closest(".lrc-line"); if (!el) return;
          if (!A.mediaSeek(id, lines[Number(el.dataset.i)].t)) A.toast("Lance d'abord la lecture (▶ Écouter ou la vidéo).");
        });
        const tick = setInterval(() => {
          const p = A.mediaProgress(id);
          if (!p) return;
          const i = window.VegaLrc.activeIndex(lines, p.time);
          if (i !== cur) setActive(i);
        }, 200);
        stops.push(() => clearInterval(tick));
      }

      // Mini-lecteur : quand la vidéo sort de l'écran pendant la lecture, elle flotte en bas à droite
      if (song.youtube_id && "IntersectionObserver" in window) {
        const wrap = $("#video-wrap"), vbox = $("#video-box"), back = $("#mini-back");
        const io = new IntersectionObserver((entries) => {
          const mini = !entries[0].isIntersecting && A.video.active();
          vbox.classList.toggle("mini", mini);
          back.hidden = !mini;
        }, { threshold: 0.1 });
        io.observe(wrap);
        back.onclick = () => wrap.scrollIntoView({ behavior: "smooth", block: "center" });
        stops.push(() => io.disconnect());
      }

      $("#video-open").onclick = () => {
        if (!song.youtube_id) return A.openVideoFinder(song);
        $("#video-card").scrollIntoView({ behavior: "smooth", block: "center" });
        if (!A.video.active()) startVideo();
      };
      if (song.youtube_id) {
        $("#vplay").onclick = startVideo;
        $("#vspeed").onchange = (e) => A.video.setRate(Number(e.target.value));
        $("#vchange").onclick = () => A.openVideoFinder(song);
        $("#vwindow").onclick = openWin;
        $("#vremove").onclick = async () => { await A.api("setYoutube", { id, video: null }); A.toast("Vidéo retirée du morceau"); A.refresh(); };
      }
      $("#sp").onclick = listen("spotify");
      $("#fav").onclick = async () => { await A.api("setFavorite", id, !song.favorite); A.refresh(); };
      $("#del").onclick = async () => {
        if (await A.confirm(`Supprimer « ${song.title} » de ta bibliothèque, avec sa tablature ? Le fichier audio n'est pas touché.`)) {
          await A.api("deleteSong", id); A.toast("Morceau supprimé"); A.go("library");
        }
      };
      $("#export").onclick = async () => { if (await A.api("exportSong", id)) A.toast("Tablature exportée"); };
      const play = $("#play");
      if (play) play.onclick = async () => {
        try { const kind = await A.player.loadSong(song); if (kind === "preview") A.toast("Extrait de 30 s : associe un fichier audio pour le morceau entier"); }
        catch (e) { A.toast(A.errMsg(e)); }
      };
      const attach = $("#attach");
      if (attach) attach.onclick = async () => { const p = await A.api("pickAudio"); if (p) { await A.api("updateSong", id, { ...song, audio_path: p }); A.toast("Fichier audio associé"); A.refresh(); } };

      /* ----- Pas de tablature ----- */
      if (!song.chart) {
        $("#add-chart").onclick = () => A.openSongForm({ song });
        $("#import-chart").onclick = async () => {
          try { const r = await A.api("importChartFile"); if (r) { await A.api("updateSong", id, { ...song, chart: r.text }); A.toast("Tablature importée"); A.refresh(); } } catch (e) { A.toast(A.errMsg(e)); }
        };
        $("#lyrics-only").onclick = async (e) => {
          e.target.disabled = true; e.target.textContent = "Recherche…";
          try {
            const r = await A.api("findLyrics", { title: song.title, artist: song.artist, duration_ms: song.duration_ms });
            if (!r.found) { A.toast("Aucune parole trouvée pour ce morceau."); e.target.disabled = false; e.target.textContent = "📝 Chercher les paroles"; return; }
            await A.api("updateSong", id, { ...song, chart: "[Paroles]\n" + r.lyrics });
            A.toast("Paroles ajoutées : modifie le morceau pour placer les accords");
            A.refresh();
          } catch (err) { A.toast(A.errMsg(err)); e.target.disabled = false; e.target.textContent = "📝 Chercher les paroles"; }
        };
        return;
      }

      /* ----- Tablature ----- */
      const chartEl = $("#chart");
      const shift = () => v.transpose + song.capo - v.capo; // décalage réel des accords affichés
      const paint = () => {
        const sh = shift();
        chartEl.style.fontSize = v.size + "px";
        chartEl.innerHTML = VC().toHtml(song.chart, { semitones: sh });
        $("#tr-val").textContent = v.transpose > 0 ? "+" + v.transpose : String(v.transpose);
        const text = VC().transposeText(song.chart, sh);
        const list = VC().extractChords(text);
        $("#chord-grid").innerHTML = list.map((c) => {
          const shape = VC().chordShape(c.name);
          return `<div class="cd">${shape ? VC().chordSvg(c.name, shape) : `<div style="height:102px;display:grid;place-items:center"><b>${A.esc(c.name)}</b></div>`}${shape && shape.simplified ? `<div class="note">forme simplifiée</div>` : ""}</div>`;
        }).join("") || `<span class="muted">Aucun accord détecté.</span>`;
        $("#chords-note").textContent = `${list.length} accord(s)${v.capo ? " · capo case " + v.capo : ""}`;
      };
      const saveTranspose = () => { clearTimeout(saveTimer); saveTimer = setTimeout(() => A.api("setTranspose", id, v.transpose), 300); };
      paint();

      $("#tr-down").onclick = () => { v.transpose = Math.max(-11, v.transpose - 1); paint(); saveTranspose(); };
      $("#tr-up").onclick = () => { v.transpose = Math.min(11, v.transpose + 1); paint(); saveTranspose(); };
      $("#tr0").onclick = () => { v.transpose = 0; v.capo = song.capo; $("#capo").value = String(song.capo > 9 ? 9 : song.capo); paint(); saveTranspose(); };
      $("#capo").onchange = (e) => { v.capo = Number(e.target.value); paint(); };
      $("#sz-down").onclick = () => { v.size = Math.max(11, v.size - 1); paint(); };
      $("#sz-up").onclick = () => { v.size = Math.min(30, v.size + 1); paint(); };
      $("#chords-toggle").onclick = (e) => { v.chords = !v.chords; $("#chords-card").hidden = !v.chords; e.target.classList.toggle("on", v.chords); };

      // Infobulle : diagramme de l'accord survolé
      chartEl.addEventListener("mouseover", (e) => {
        const c = e.target.closest(".chord");
        if (!c) return;
        const shape = VC().chordShape(c.dataset.chord);
        if (shape) A.tooltip.show(`<div class="tt-chord">${VC().chordSvg(c.dataset.chord, shape)}${shape.simplified ? '<div class="sub">forme simplifiée</div>' : ""}</div>`, e);
      });
      chartEl.addEventListener("mousemove", (e) => e.target.closest(".chord") && A.tooltip.move(e));
      chartEl.addEventListener("mouseout", (e) => e.target.closest(".chord") && A.tooltip.hide());

      // Défilement automatique. La position exacte est gardée en mémoire : le navigateur arrondit scrollTop à
      // l'entier, donc ajouter 0,5 px par image ne ferait jamais avancer la page.
      const scroller = A.$("main");
      const btnScroll = $("#scroll"), btnFollow = $("#follow");
      const stopLoop = () => { mode = null; cancelAnimationFrame(raf); raf = null; };
      const refreshButtons = () => {
        btnScroll.textContent = mode === "speed" ? "⏸ Défilement" : "▶ Défilement";
        btnScroll.classList.toggle("on", mode === "speed");
        btnFollow.classList.toggle("on", mode === "follow");
      };
      const loop = (t) => {
        if (!mode) return;
        const dt = last ? Math.min(0.1, (t - last) / 1000) : 0; last = t;
        if (Math.abs(scroller.scrollTop - pos) > 2) {                   // la page a été déplacée à la main
          if (mode === "follow") { stopLoop(); refreshButtons(); A.toast("Suivi de l'audio désactivé"); return; }
          pos = scroller.scrollTop;
        }
        if (mode === "speed") pos += (6 + v.speed * 6) * dt;           // pixels par seconde
        else {
          const p = A.mediaProgress(id);
          if (p && p.duration > 0) {
            const top = $("#chart-card").getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop - 90;
            const start = Math.max(0, top), end = Math.max(start, scroller.scrollHeight - scroller.clientHeight);
            pos = start + (p.time / p.duration) * (end - start);        // avancement de la page = avancement du morceau
          }
        }
        scroller.scrollTop = pos;
        if (mode === "speed" && scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 1) { stopLoop(); refreshButtons(); return; } // bas de page
        raf = requestAnimationFrame(loop);
      };
      const begin = (m) => { stopLoop(); mode = m; last = 0; pos = scroller.scrollTop; refreshButtons(); raf = requestAnimationFrame(loop); };
      btnScroll.onclick = () => { if (mode === "speed") { stopLoop(); refreshButtons(); } else begin("speed"); };
      btnFollow.onclick = () => {
        if (mode === "follow") { stopLoop(); refreshButtons(); return; }
        if (!A.mediaProgress(id)) return A.toast("Lance d'abord la lecture (▶ Écouter ou la vidéo), puis active le suivi.");
        begin("follow");
      };
      $("#speed").oninput = (e) => { v.speed = Number(e.target.value); };

      // Métronome
      const beats = root.querySelectorAll(".beat");
      const startMetro = () => {
        const bpm = Math.max(20, Math.min(300, parseInt($("#bpm").value, 10) || 90));
        A.metronome.start(bpm, (b) => beats.forEach((el, i) => el.classList.toggle("on", i === b)));
        $("#metro").classList.add("on");
      };
      const stopMetro = () => { A.metronome.stop(); $("#metro").classList.remove("on"); beats.forEach((el) => el.classList.remove("on")); };
      $("#metro").onclick = () => (A.metronome.running() ? stopMetro() : startMetro());
      $("#bpm").onchange = () => A.metronome.running() && startMetro();

      stops.push(() => { stopLoop(); A.metronome.stop(); clearTimeout(saveTimer); });
    },
  };
})(window.Vega);
