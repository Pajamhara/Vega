// Playlists : classer ses morceaux, les réordonner et les jouer à la suite
(function (A) {
  const collage = (covers) => {
    const list = covers.slice(0, 4);
    if (!list.length) return `<div class="collage one"><div class="empty-ph">🎵</div></div>`;
    const cells = list.length >= 4 ? list : [list[0]];
    return `<div class="collage${cells.length === 1 ? " one" : ""}">${cells.map((c) => `<div class="c"><img data-cover="${A.esc(c)}" alt="" /></div>`).join("")}</div>`;
  };

  A.views.playlists = {
    async render(root) {
      if (A.state.playlistId) {
        try { return await detail(root, A.state.playlistId); } catch { A.state.playlistId = null; } // playlist supprimée : retour à la liste
      }
      const lists = await A.api("listPlaylists");
      root.innerHTML = `
        <div class="page-head"><h1>Playlists</h1><div class="head-actions"><button class="btn primary" id="new">＋ Playlist</button></div></div>
        ${lists.length ? `<div class="pl-grid">${lists.map((p) => `<button class="pl-card" data-id="${p.id}">${collage(p.covers)}
          <div class="meta"><div class="nm">${A.esc(p.name)}</div><div class="sub">${p.song_count} morceau${p.song_count > 1 ? "x" : ""}</div></div></button>`).join("")}</div>`
          : `<section class="card">${A.emptyState("Aucune playlist pour l'instant. Crée-en une (« À apprendre », « Soirée feu de camp »…) puis range-y tes morceaux.", "＋ Créer une playlist", "empty-new")}</section>`}`;
      const create = async () => {
        const name = await A.promptName({ title: "Nouvelle playlist", ok: "Créer" });
        if (!name) return;
        try { const id = await A.api("createPlaylist", name); A.state.playlistId = id; A.refresh(); } catch (e) { A.toast(A.errMsg(e)); }
      };
      A.$("#new", root).onclick = create;
      const e = A.$("#empty-new", root); if (e) e.onclick = create;
      root.querySelectorAll(".pl-card").forEach((c) => (c.onclick = () => { A.state.playlistId = Number(c.dataset.id); A.refresh(); }));
      A.hydrateCovers(root);
    },
  };

  async function detail(root, id) {
    const pl = await A.api("getPlaylist", id);
    root.innerHTML = `
      <button class="btn small back" id="back">← Playlists</button>
      <div class="page-head"><div><h1>${A.esc(pl.name)}</h1><div class="sub">${pl.songs.length} morceau${pl.songs.length > 1 ? "x" : ""}</div></div>
        <div class="head-actions">
          <button class="btn primary" id="play-all" ${pl.songs.length ? "" : "disabled"}>▶ Tout lire</button>
          <button class="btn" id="add">＋ Ajouter des morceaux</button>
          <button class="btn" id="rename">Renommer</button>
          <button class="btn danger" id="del">Supprimer</button>
        </div></div>
      <section class="card">${pl.songs.length ? pl.songs.map((s, i) => `
        <div class="pl-row" data-id="${s.id}">
          <span class="n">${i + 1}</span>
          <div class="th">${s.cover ? `<img data-cover="${A.esc(s.cover)}" alt="" />` : `<div class="ph">♪</div>`}</div>
          <div style="min-width:0"><button class="title" data-act="open">${A.esc(s.title)}</button>
            <div class="sub">${A.esc(s.artist || "Artiste inconnu")}${s.chord_count ? ` · 🎸 ${s.chord_count} accords` : ""}${s.has_audio ? " · ♪ audio" : s.has_preview ? " · extrait" : ""}</div></div>
          <div class="acts">
            <button class="icon-btn" data-act="play" title="Lire à partir d'ici" aria-label="Lire à partir d'ici">▶</button>
            <button class="icon-btn" data-act="up" title="Monter" aria-label="Monter" ${i === 0 ? "disabled" : ""}>↑</button>
            <button class="icon-btn" data-act="down" title="Descendre" aria-label="Descendre" ${i === pl.songs.length - 1 ? "disabled" : ""}>↓</button>
            <button class="icon-btn danger" data-act="remove" title="Retirer de la playlist" aria-label="Retirer de la playlist">✕</button>
          </div></div>`).join("") : A.emptyState("Cette playlist est vide.", "＋ Ajouter des morceaux", "empty-add")}</section>`;

    A.hydrateCovers(root);
    A.$("#back", root).onclick = () => { A.state.playlistId = null; A.refresh(); };
    const addBtn = () => A.openAddSongsModal(id);
    A.$("#add", root).onclick = addBtn;
    const ea = A.$("#empty-add", root); if (ea) ea.onclick = addBtn;
    const ids = pl.songs.map((s) => s.id);
    const playFrom = async (i) => { if (!(await A.player.playQueue(ids, i))) A.toast("Aucun de ces morceaux n'a de fichier audio ni d'extrait."); };
    A.$("#play-all", root).onclick = () => playFrom(0);
    A.$("#rename", root).onclick = async () => {
      const name = await A.promptName({ title: "Renommer la playlist", value: pl.name });
      if (!name || name === pl.name) return;
      try { await A.api("renamePlaylist", id, name); A.toast("Playlist renommée"); A.refresh(); } catch (e) { A.toast(A.errMsg(e)); }
    };
    A.$("#del", root).onclick = async () => {
      if (await A.confirm(`Supprimer la playlist « ${pl.name} » ? Les morceaux restent dans ta bibliothèque.`)) {
        await A.api("deletePlaylist", id); A.state.playlistId = null; A.toast("Playlist supprimée"); A.refresh();
      }
    };
    root.querySelectorAll(".pl-row").forEach((row, i) => {
      const sid = Number(row.dataset.id);
      const on = (act, fn) => { const b = row.querySelector(`[data-act=${act}]`); if (b) b.onclick = fn; };
      on("open", () => A.openSong(sid));
      on("play", () => playFrom(i));
      on("up", async () => { await A.api("moveInPlaylist", { playlist_id: id, song_id: sid, dir: -1 }); A.refresh(); });
      on("down", async () => { await A.api("moveInPlaylist", { playlist_id: id, song_id: sid, dir: 1 }); A.refresh(); });
      on("remove", async () => { await A.api("removeFromPlaylist", { playlist_id: id, song_id: sid }); A.toast("Retiré de la playlist"); A.refresh(); });
    });
  }
})(window.Vega);
