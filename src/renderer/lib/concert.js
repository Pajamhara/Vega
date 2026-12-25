// Mode concert : tablature en très grand, plein écran, défilement automatique, enchaînement des morceaux d'une setlist
(function (A) {
  let root = null, S = null, raf = null, hideTimer = null, keyHandler = null;

  const clampN = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  async function load(i) {
    const e = S.entries[i];
    const song = await A.api("getSong", e.id);
    S.index = i; S.song = song; S.extra = 0;
    // Transposition de départ : celle de la setlist si elle existe, sinon celle enregistrée pour le morceau
    S.base = e.transpose != null ? e.transpose : song.transpose;
    S.note = e.note || "";
    paint(true);
  }

  const shift = () => S.base + S.extra;

  function paint(resetScroll) {
    const song = S.song, multi = S.entries.length > 1;
    const chart = A.$(".cc-chart", root);
    const key = song.song_key ? window.VegaChart.transposeChord(song.song_key, shift(), window.VegaChart.preferFlat(song.chart || "", shift())) : "";
    A.$(".cc-title", root).innerHTML = `<b>${A.esc(song.title)}</b> <span class="muted">${A.esc(song.artist || "")}</span>`;
    A.$(".cc-meta", root).innerHTML = [key && `Ton ${A.esc(key)}`, song.capo ? `Capo ${song.capo}` : "", song.bpm ? `${song.bpm} BPM` : "", shift() ? `Transposé ${shift() > 0 ? "+" : ""}${shift()}` : ""].filter(Boolean).map((x) => `<span class="mini">${x}</span>`).join(" ");
    const note = A.$(".cc-note", root);
    note.hidden = !S.note; note.textContent = S.note ? `📝 ${S.note}` : "";
    chart.style.fontSize = S.size + "px";
    chart.innerHTML = song.chart ? window.VegaChart.toHtml(song.chart, { semitones: shift() }) : `<div class="muted" style="padding:40px;font-family:inherit">Ce morceau n'a pas encore de tablature.</div>`;
    if (resetScroll) { chart.scrollTop = 0; S.pos = 0; }
    A.$("[data-count]", root).textContent = multi ? `${S.index + 1} / ${S.entries.length}` : "";
    A.$("[data-prev]", root).disabled = !multi || S.index === 0;
    A.$("[data-next]", root).disabled = !multi || S.index === S.entries.length - 1;
    A.$("[data-speed]", root).textContent = `Vitesse ${S.speed}`;
    A.$("[data-scroll]", root).textContent = S.scrolling ? "⏸ Défilement" : "▶ Défilement";
    A.$("[data-scroll]", root).classList.toggle("on", S.scrolling);
    A.$("[data-metro]", root).classList.toggle("on", A.metronome.running());
  }

  function loop(t) {
    if (!S || !S.scrolling) return;
    const chart = A.$(".cc-chart", root);
    const dt = S.last ? Math.min(0.1, (t - S.last) / 1000) : 0; S.last = t;
    if (Math.abs(chart.scrollTop - S.pos) > 2) S.pos = chart.scrollTop;          // page déplacée à la main
    S.pos += (6 + S.speed * 6) * (S.size / 26) * dt;                              // le texte étant plus grand, on défile plus vite
    chart.scrollTop = S.pos;
    if (chart.scrollTop + chart.clientHeight >= chart.scrollHeight - 1) { S.scrolling = false; paint(false); return; } // fin de la tablature
    raf = requestAnimationFrame(loop);
  }
  function setScrolling(on) {
    cancelAnimationFrame(raf);
    S.scrolling = on; S.last = 0;
    if (on) { S.pos = A.$(".cc-chart", root).scrollTop; raf = requestAnimationFrame(loop); }
    paint(false);
  }

  const go = async (d) => { const i = S.index + d; if (i >= 0 && i < S.entries.length) { setScrolling(false); await load(i); } };
  const change = (what, d) => {
    if (what === "size") S.size = clampN(S.size + d * 2, 14, 64);
    if (what === "speed") S.speed = clampN(S.speed + d, 1, 10);
    if (what === "transpose") S.extra = clampN(S.extra + d, -11 - S.base, 11 - S.base);
    paint(false);
  };

  function wake() {
    if (!root) return; // le mode concert vient d'être quitté
    root.classList.remove("idle");
    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => root && root.classList.add("idle"), 3500);
  }

  A.concert = {
    isOpen: () => !!root,
    // entries : [{ id, transpose?, note? }] ; index : morceau de départ
    async open({ entries, index = 0 }) {
      if (root || !entries || !entries.length) return;
      S = { entries, index, size: 26, speed: 4, scrolling: false, last: 0, pos: 0, base: 0, extra: 0, song: null, note: "", prevFull: false };
      root = document.createElement("div");
      root.id = "concert-mode";
      root.setAttribute("role", "dialog"); root.setAttribute("aria-label", "Mode concert");
      root.innerHTML = `
        <div class="cc-top">
          <button class="btn small" data-quit title="Quitter (Échap)">✕ Quitter</button>
          <div class="cc-title"></div><div class="cc-meta"></div><span class="cc-count muted" data-count></span>
        </div>
        <div class="cc-note" hidden></div>
        <div class="chart cc-chart" tabindex="-1"></div>
        <div class="cc-bar">
          <button class="btn" data-prev title="Morceau précédent (←)">⏮</button><button class="btn" data-next title="Morceau suivant (→)">⏭</button>
          <span class="sep"></span>
          <button class="btn" data-scroll title="Espace">▶ Défilement</button>
          <button class="btn" data-slower title="Plus lent (↓)">−</button><span class="muted" data-speed style="min-width:78px;text-align:center"></span><button class="btn" data-faster title="Plus rapide (↑)">+</button>
          <span class="sep"></span>
          <button class="btn" data-smaller title="Texte plus petit (−)">A−</button><button class="btn" data-bigger title="Texte plus grand (+)">A+</button>
          <span class="sep"></span>
          <button class="btn" data-tdown title="Transposer d'un demi-ton plus bas (T)">♭</button><span class="muted">Ton</span><button class="btn" data-tup title="Transposer d'un demi-ton plus haut (Maj+T)">♯</button>
          <button class="btn" data-metro title="Métronome (M)">♩</button>
        </div>`;
      document.body.appendChild(root);
      const on = (sel, fn) => (A.$(sel, root).onclick = fn);
      on("[data-quit]", () => A.concert.close());
      on("[data-prev]", () => go(-1)); on("[data-next]", () => go(1));
      on("[data-scroll]", () => setScrolling(!S.scrolling));
      on("[data-slower]", () => change("speed", -1)); on("[data-faster]", () => change("speed", 1));
      on("[data-smaller]", () => change("size", -1)); on("[data-bigger]", () => change("size", 1));
      on("[data-tdown]", () => change("transpose", -1)); on("[data-tup]", () => change("transpose", 1));
      on("[data-metro]", () => {
        if (A.metronome.running()) A.metronome.stop(); else A.metronome.start(Math.max(20, Math.min(300, S.song.bpm || 90)), () => {});
        paint(false);
      });
      // Raccourcis clavier (priorité sur le reste de l'application, notamment la barre d'espace du lecteur audio)
      keyHandler = (e) => {
        const k = e.key; let handled = true;
        if (k === "Escape") A.concert.close();
        else if (k === " ") setScrolling(!S.scrolling);
        else if (k === "ArrowRight" || k === "n") go(1);
        else if (k === "ArrowLeft" || k === "p") go(-1);
        else if (k === "ArrowUp") change("speed", 1);
        else if (k === "ArrowDown") change("speed", -1);
        else if (k === "+" || k === "=") change("size", 1);
        else if (k === "-") change("size", -1);
        else if (k === "t") change("transpose", -1);
        else if (k === "T") change("transpose", 1);
        else if (k === "m") A.$("[data-metro]", root).click();
        else if (k === "Home") { A.$(".cc-chart", root).scrollTop = 0; S.pos = 0; }
        else if (k === "PageDown") A.$(".cc-chart", root).scrollBy ? A.$(".cc-chart", root).scrollBy(0, A.$(".cc-chart", root).clientHeight * 0.9) : null;
        else if (k === "PageUp") A.$(".cc-chart", root).scrollBy ? A.$(".cc-chart", root).scrollBy(0, -A.$(".cc-chart", root).clientHeight * 0.9) : null;
        else handled = false;
        if (handled) { e.preventDefault(); e.stopImmediatePropagation(); wake(); }
      };
      document.addEventListener("keydown", keyHandler, true);
      root.addEventListener("mousemove", wake); root.addEventListener("click", wake);
      A.tooltip.hide();
      A.api("setFullscreen", true).catch(() => {});
      wake();
      await load(index);
    },

    close() {
      if (!root) return;
      cancelAnimationFrame(raf); clearTimeout(hideTimer);
      A.metronome.stop();
      document.removeEventListener("keydown", keyHandler, true);
      root.remove(); root = null; S = null;
      A.api("setFullscreen", false).catch(() => {});
    },
  };
})(window.Vega);
