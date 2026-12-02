// Bibliothèque : tous les morceaux, avec recherche (titre, artiste, paroles, étiquettes) et filtres
(function (A) {
  const STATUS = [["", "Tous les morceaux"], ["favorites", "★ Favoris"], ["withchords", "Avec accords"], ["nochords", "Sans accords"], ["audio", "Avec fichier audio"]];
  const SORTS = { recent: "Ajoutés récemment", title: "Titre", artist: "Artiste", played: "Joués récemment", plays: "Les plus joués" };

  A.views.library = {
    async render(root) {
      const f = A.state.library;
      const [tags, playlists] = await Promise.all([A.api("listTags"), A.api("listPlaylists")]);
      root.innerHTML = `
        <div class="page-head"><h1>Bibliothèque</h1>
          <div class="head-actions"><button class="btn" id="link-music" title="Choisis ton dossier de musique : Vega relie chaque morceau à son fichier">🎵 Associer ma musique</button><button class="btn" id="go-search">🔎 Rechercher en ligne</button><button class="btn primary" id="add">＋ Morceau</button></div></div>
        <section class="card">
          <div class="toolbar">
            <input type="search" id="q" placeholder="Rechercher : titre, artiste, album, paroles, étiquette…" value="${A.esc(f.q)}" />
            <select id="playlist"><option value="">Toutes les playlists</option>${playlists.map((p) => `<option value="${p.id}" ${String(f.playlist_id) === String(p.id) ? "selected" : ""}>🎵 ${A.esc(p.name)} (${p.song_count})</option>`).join("")}</select>
            <select id="tag"><option value="">Toutes les étiquettes</option>${tags.map((t) => `<option value="${A.esc(t.name)}" ${f.tag === t.name ? "selected" : ""}>#${A.esc(t.name)} (${t.count})</option>`).join("")}</select>
            <select id="status">${STATUS.map(([v, l]) => `<option value="${v}" ${f.status === v ? "selected" : ""}>${l}</option>`).join("")}</select>
            <select id="sort">${Object.entries(SORTS).map(([v, l]) => `<option value="${v}" ${f.sort === v ? "selected" : ""}>${l}</option>`).join("")}</select>
          </div>
          <div id="summary" class="muted" style="margin-bottom:12px"></div>
          <div id="results"></div>
        </section>`;

      A.$("#add", root).onclick = () => A.openSongForm();
      A.$("#go-search", root).onclick = () => A.go("search");
      A.$("#link-music", root).onclick = async (e) => {
        const btn = e.currentTarget; btn.disabled = true; A.toast("Analyse du dossier…");
        try {
          const r = await A.api("linkMusicFolder");
          if (r) await A.info("Association terminée", `<p><b>${r.linked}</b> morceau${r.linked > 1 ? "x" : ""} relié${r.linked > 1 ? "s" : ""} à ta musique.</p>
            <p class="muted">${r.scanned} fichier${r.scanned > 1 ? "s" : ""} audio analysé${r.scanned > 1 ? "s" : ""} dans <code>${A.esc(r.folder)}</code>${r.missing ? `<br>${r.missing} morceau${r.missing > 1 ? "x" : ""} sans correspondance (titre ou artiste différent du nom de fichier). Tu peux les associer un par un depuis leur fiche.` : ""}</p>`);
        } catch (err) { A.toast(A.errMsg(err)); }
        btn.disabled = false; A.refresh();
      };
      const out = A.$("#results", root), sum = A.$("#summary", root);
      const q = A.$("#q", root), pl = A.$("#playlist", root), tag = A.$("#tag", root), status = A.$("#status", root), sort = A.$("#sort", root);
      let timer, seq = 0;
      const run = async () => {
        const mine = ++seq;
        f.q = q.value; f.playlist_id = pl.value; f.tag = tag.value; f.status = status.value; f.sort = sort.value;
        const rows = await A.api("listSongs", { q: f.q, playlist_id: f.playlist_id || null, tag: f.tag, status: f.status, sort: f.sort });
        if (mine !== seq) return;
        if (!rows.length) {
          sum.textContent = "";
          const filtered = f.q || f.tag || f.status || f.playlist_id;
          out.innerHTML = A.emptyState(filtered ? "Aucun morceau ne correspond à ces critères." : "Ta bibliothèque est vide. Cherche un morceau en ligne pour récupérer sa pochette et ses infos, ou crée-le toi-même.", filtered ? "" : "🔎 Rechercher un morceau", "empty-search");
          const b = A.$("#empty-search", out); if (b) b.onclick = () => A.go("search");
          return;
        }
        sum.textContent = `${rows.length} morceau${rows.length > 1 ? "x" : ""}`;
        out.innerHTML = `<div class="song-grid">${rows.map(A.songCard).join("")}</div>`;
        A.hydrateCovers(out); A.bindSongCards(out);
      };
      q.oninput = () => { clearTimeout(timer); timer = setTimeout(run, 180); };
      [pl, tag, status, sort].forEach((el) => (el.onchange = run));
      run();
    },
  };
})(window.Vega);
