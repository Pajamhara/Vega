// Lecteur audio global (reste actif quand on change de page) et métronome
(function (A) {
  const audio = new Audio();
  audio.preload = "metadata";
  let current = null; // { id, title, artist, kind: "file" | "preview" }
  let queue = null;   // lecture d'une playlist : { ids: [...], index }
  let loopA = null, loopB = null, raf = null, built = false;

  const fmt = (t) => (Number.isFinite(t) ? `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}` : "0:00");
  const SPEEDS = [0.5, 0.6, 0.7, 0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.5];
  const $ = (s) => A.$(s, A.$("#player"));

  function build() {
    if (built) return;
    built = true;
    A.$("#player").innerHTML = `
      <div><div class="pl-title" id="pl-title"></div><div class="pl-sub" id="pl-sub"></div></div>
      <div class="pl-main">
        <button class="icon-btn" id="pl-prev" aria-label="Morceau précédent" hidden>⏮</button>
        <button class="pl-play" id="pl-play" aria-label="Lecture / pause">▶</button>
        <button class="icon-btn" id="pl-next" aria-label="Morceau suivant" hidden>⏭</button>
        <span class="pl-time" id="pl-cur">0:00</span>
        <input type="range" id="pl-seek" min="0" max="1000" value="0" step="1" aria-label="Position" />
        <span class="pl-time" id="pl-dur">0:00</span>
      </div>
      <div class="pl-opts">
        <label class="ctl"><span class="lbl">Vitesse</span><select id="pl-speed" aria-label="Vitesse de lecture">${SPEEDS.map((s) => `<option value="${s}" ${s === 1 ? "selected" : ""}>${s} ×</option>`).join("")}</select></label>
        <button class="btn small" id="pl-a" title="Début de la boucle">A</button>
        <button class="btn small" id="pl-b" title="Fin de la boucle">B</button>
        <button class="btn small on" id="pl-clr" hidden title="Supprimer la boucle">Boucle ✕</button>
        <input type="range" id="pl-vol" min="0" max="1" step="0.05" value="1" aria-label="Volume" />
        <button class="icon-btn" id="pl-close" aria-label="Fermer le lecteur">✕</button>
      </div>`;
    $("#pl-play").onclick = () => A.player.toggle();
    $("#pl-prev").onclick = () => A.player.prev();
    $("#pl-next").onclick = () => A.player.next();
    $("#pl-seek").oninput = (e) => { if (audio.duration) audio.currentTime = (e.target.value / 1000) * audio.duration; };
    $("#pl-speed").onchange = (e) => { audio.playbackRate = Number(e.target.value); };
    $("#pl-vol").oninput = (e) => { audio.volume = Number(e.target.value); };
    $("#pl-a").onclick = () => { loopA = audio.currentTime; if (loopB != null && loopB <= loopA) loopB = null; syncLoop(); };
    $("#pl-b").onclick = () => { loopB = audio.currentTime; if (loopA == null || loopA >= loopB) loopA = Math.max(0, loopB - 5); syncLoop(); };
    $("#pl-clr").onclick = () => { loopA = loopB = null; syncLoop(); };
    $("#pl-close").onclick = () => A.player.stop();
  }

  function syncLoop() {
    const clr = $("#pl-clr");
    clr.hidden = loopA == null && loopB == null;
    clr.textContent = `Boucle ${fmt(loopA ?? 0)}–${loopB != null ? fmt(loopB) : "…"} ✕`;
    $("#pl-a").classList.toggle("on", loopA != null);
    $("#pl-b").classList.toggle("on", loopB != null);
  }

  function tick() {
    if (loopA != null && loopB != null && audio.currentTime >= loopB) audio.currentTime = loopA;
    if (audio.duration) {
      $("#pl-seek").value = String(Math.round((audio.currentTime / audio.duration) * 1000));
      $("#pl-cur").textContent = fmt(audio.currentTime);
    }
    raf = audio.paused ? null : requestAnimationFrame(tick);
  }

  audio.addEventListener("loadedmetadata", () => current && ($("#pl-dur").textContent = fmt(audio.duration)));
  audio.addEventListener("play", () => { if (current) $("#pl-play").textContent = "⏸"; if (!raf) raf = requestAnimationFrame(tick); });
  audio.addEventListener("pause", () => { if (current) $("#pl-play").textContent = "▶"; });
  audio.addEventListener("ended", () => {
    if (!current) return;
    $("#pl-play").textContent = "▶";
    if (queue && queue.index < queue.ids.length - 1) A.player.next(); // enchaîne sur le morceau suivant de la playlist
  });
  audio.addEventListener("error", () => { if (current) A.toast("Impossible de lire ce fichier audio."); });

  // Barre d'espace = lecture / pause (sauf pendant la saisie de texte)
  document.addEventListener("keydown", (e) => {
    const t = e.target;
    if (e.key !== " " || !current || (t && t.closest && t.closest("input, textarea, select, button, [contenteditable]"))) return;
    e.preventDefault();
    A.player.toggle();
  });

  const showQueue = () => { if (!built) return; const multi = !!queue && queue.ids.length > 1; $("#pl-prev").hidden = !multi; $("#pl-next").hidden = !multi; };

  async function start(url, info, keepQueue) {
    build();
    if (A.video) A.video.pause(); // une seule source sonore à la fois
    if (!keepQueue) queue = null;
    showQueue();
    audio.src = url;
    audio.playbackRate = Number($("#pl-speed").value);
    audio.volume = Number($("#pl-vol").value);
    loopA = loopB = null;
    current = info;
    A.$("#player").hidden = false;
    document.body.classList.add("has-player");
    $("#pl-title").textContent = info.title;
    $("#pl-sub").textContent = (info.kind === "preview" ? `${info.artist || ""} · extrait de 30 s` : info.artist || "") + (queue ? ` · ${queue.index + 1}/${queue.ids.length}` : "");
    $("#pl-dur").textContent = "0:00"; $("#pl-cur").textContent = "0:00"; $("#pl-seek").value = "0";
    syncLoop();
    try { await audio.play(); } catch { /* lecture refusée ou fichier illisible : l'événement « error » prévient */ }
    if (info.id) A.api("recordPlay", info.id);
  }

  A.player = {
    current: () => current,
    // Joue le fichier audio du morceau, ou à défaut son extrait de 30 s
    async loadSong(song, keepQueue = false) {
      let url = null, kind = "file";
      if (song.audio_path) url = await A.api("audioUrl", song.audio_path);
      if (!url && song.preview_url) { url = song.preview_url; kind = "preview"; }
      if (!url) throw new Error(song.audio_path ? "Le fichier audio est introuvable : il a peut-être été déplacé ou supprimé." : "Ce morceau n'a pas de fichier audio.");
      await start(url, { id: song.id, title: song.title, artist: song.artist, kind }, keepQueue);
      return kind;
    },
    async loadPreview(r) { await start(r.preview, { id: null, title: r.title, artist: r.artist, kind: "preview" }); },
    // Joue une liste de morceaux (playlist) : les morceaux sans audio ni extrait sont sautés
    async playQueue(ids, startIndex = 0) {
      queue = { ids: [...ids], index: startIndex };
      let i = startIndex;
      while (i < queue.ids.length) {
        queue.index = i;
        try { await A.player.loadSong(await A.api("getSong", queue.ids[i]), true); return true; } catch { i++; }
      }
      queue = null; showQueue();
      return false;
    },
    next() { if (queue && queue.index < queue.ids.length - 1) return A.player.playQueue(queue.ids, queue.index + 1); },
    prev() {
      if (!queue) return;
      if (audio.currentTime > 3 || queue.index === 0) { audio.currentTime = 0; return; } // 1er appui : début du morceau
      return A.player.playQueue(queue.ids, queue.index - 1);
    },
    // Position de lecture (utilisée pour faire défiler la tablature en suivant la musique)
    progress: () => (current ? { id: current.id, time: audio.currentTime, duration: audio.duration, playing: !audio.paused } : null),
    toggle() { if (!current) return; if (audio.paused) audio.play().catch(() => {}); else audio.pause(); },
    stop() {
      audio.pause(); audio.removeAttribute("src"); audio.load();
      current = null; queue = null;
      A.$("#player").hidden = true;
      document.body.classList.remove("has-player");
    },
    isPlaying: () => !!current && !audio.paused,
    pauseAudio() { if (!audio.paused) audio.pause(); },
    seek(t) { if (current && Number.isFinite(t)) audio.currentTime = Math.max(0, t); },
  };

  /* ----- Métronome ----- */
  let ctx = null, timer = null, nextTime = 0, beat = 0;
  function click(t, accent) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.value = accent ? 1500 : 1000;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.35, t + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
    o.connect(g); g.connect(ctx.destination);
    o.start(t); o.stop(t + 0.07);
  }
  A.metronome = {
    running: () => timer != null,
    start(bpm, onBeat) {
      A.metronome.stop();
      ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
      nextTime = ctx.currentTime + 0.05; beat = 0;
      timer = setInterval(() => {
        while (nextTime < ctx.currentTime + 0.12) {
          click(nextTime, beat % 4 === 0);
          const b = beat % 4;
          setTimeout(() => onBeat && onBeat(b), Math.max(0, (nextTime - ctx.currentTime) * 1000));
          nextTime += 60 / bpm; beat++;
        }
      }, 25);
    },
    stop() { clearInterval(timer); timer = null; },
  };
})(window.Vega);
