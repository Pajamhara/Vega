// Playlists (classer ses morceaux) et setlists (préparer un concert : ordre, notes de scène, transposition, durée)
(function (A) {
  const LABELS = {
    playlist: { page: "Playlists", one: "playlist", back: "← Playlists", create: "＋ Playlist", newTitle: "Nouvelle playlist", view: "playlists",
      empty: "Aucune playlist pour l'instant. Crée-en une (« À apprendre », « Soirée feu de camp »…) puis range-y tes morceaux." },
    setlist: { page: "Setlists", one: "setlist", back: "← Setlists", create: "＋ Setlist", newTitle: "Nouvelle setlist", view: "setlists",
      empty: "Aucune setlist pour l'instant. Une setlist est la liste ordonnée des morceaux d'un concert ou d'une répétition, avec une note et une transposition pour chacun, la durée totale et le mode concert." },
  };

  const collage = (covers) => {
    const list = covers.slice(0, 4);
    if (!list.length) return `<div class="collage one"><div class="empty-ph">🎵</div></div>`;
    const cells = list.length >= 4 ? list : [list[0]];
    return `<div class="collage${cells.length === 1 ? " one" : ""}">${cells.map((c) => `<div class="c"><img data-cover="${A.esc(c)}" alt="" /></div>`).join("")}</div>`;
  };
  const total = (ms) => {
    if (!ms) return "";
    const min = Math.round(ms / 60000);
    return min >= 60 ? `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, "0")}` : `${min} min`;
  };
  const dur = (ms) => (ms ? A.fmtDuration(ms) : "");

  async function renderList(root, kind) {
    const L = LABELS[kind];
    if (A.state.playlistId) {
      try { return await detail(root, A.state.playlistId); } catch { A.state.playlistId = null; } // supprimée : retour à la liste
    }
    const lists = await A.api("listPlaylists", { kind });
    root.innerHTML = `
      <div class="page-head"><h1>${L.page}</h1><div class="head-actions"><button class="btn primary" id="new">${L.create}</button></div></div>
      ${lists.length ? `<div class="pl-grid">${lists.map((p) => `<button class="pl-card" data-id="${p.id}">${collage(p.covers)}
        <div class="meta"><div class="nm">${A.esc(p.name)}</div><div class="sub">${p.song_count} morceau${p.song_count > 1 ? "x" : ""}${p.total_ms ? " · " + total(p.total_ms) : ""}</div></div></button>`).join("")}</div>`
        : `<section class="card">${A.emptyState(L.empty, `＋ Créer une ${L.one}`, "empty-new")}</section>`}`;
    const create = async () => {
      const name = await A.promptName({ title: L.newTitle, ok: "Créer" });
      if (!name) return;
      try { const id = await A.api("createPlaylist", name, kind); A.state.playlistId = id; A.refresh(); } catch (e) { A.toast(A.errMsg(e)); }
    };
    A.$("#new", root).onclick = create;
    const e = A.$("#empty-new", root); if (e) e.onclick = create;
    root.querySelectorAll(".pl-card").forEach((c) => (c.onclick = () => { A.state.playlistId = Number(c.dataset.id); A.refresh(); }));
    A.hydrateCovers(root);
  }

  A.views.playlists = { render: (root) => renderList(root, "playlist") };
  A.views.setlists = { render: (root) => renderList(root, "setlist") };

  async function detail(root, id) {
    const pl = await A.api("getPlaylist", id);
    const isSet = pl.kind === "setlist", L = LABELS[pl.kind];
    root.innerHTML = `
      <button class="btn small back" id="back">${L.back}</button>
      <div class="page-head"><div><h1>${A.esc(pl.name)}</h1><div class="sub">${pl.songs.length} morceau${pl.songs.length > 1 ? "x" : ""}${pl.total_ms ? " · durée totale " + total(pl.total_ms) : ""}</div></div>
        <div class="head-actions">
          <button class="btn primary" id="concert" ${pl.songs.length ? "" : "disabled"}>🎤 Mode concert</button>
          <button class="btn" id="play-all" ${pl.songs.length ? "" : "disabled"}>▶ Tout lire</button>
          <button class="btn" id="add">＋ Ajouter des morceaux</button>
          ${isSet ? `<button class="btn" id="export" ${pl.songs.length ? "" : "disabled"}>Exporter</button>` : ""}
          <button class="btn" id="rename">Renommer</button>
          <button class="btn danger" id="del">Supprimer</button>
        </div></div>
      <section class="card">${pl.songs.length ? pl.songs.map((s, i) => `
        <div class="pl-row ${isSet ? "set" : ""}" data-id="${s.id}">
          <span class="n">${i + 1}</span>
          <div class="th">${s.cover ? `<img data-cover="${A.esc(s.cover)}" alt="" />` : `<div class="ph">♪</div>`}</div>
          <div style="min-width:0"><button class="title" data-act="open">${A.esc(s.title)}</button>
            <div class="sub">${A.esc(s.artist || "Artiste inconnu")}${isSet ? [s.song_key && ` · ton ${A.esc(s.song_key)}`, s.capo ? ` · capo ${s.capo}` : "", s.bpm ? ` · ${s.bpm} BPM` : "", s.duration_ms ? ` · ${dur(s.duration_ms)}` : ""].filter(Boolean).join("") : `${s.chord_count ? ` · 🎸 ${s.chord_count} accords` : ""}${s.has_audio ? " · ♪ audio" : s.has_preview ? " · extrait" : ""}`}</div>
            ${isSet ? `<div class="entry"><input type="text" data-note maxlength="300" placeholder="Note de scène (ex. : capo 2, intro seul…)" value="${A.esc(s.entry_note)}" aria-label="Note de scène" />
              <select data-tr aria-label="Transposition dans cette setlist"><option value="">Transposition habituelle</option>${Array.from({ length: 23 }, (_, k) => k - 11).filter((n) => n !== 0).map((n) => `<option value="${n}" ${s.entry_transpose === n ? "selected" : ""}>${n > 0 ? "+" : ""}${n} demi-ton${Math.abs(n) > 1 ? "s" : ""}</option>`).join("")}<option value="0" ${s.entry_transpose === 0 ? "selected" : ""}>Ton d'origine (0)</option></select></div>` : ""}</div>
          <div class="acts">
            <button class="icon-btn" data-act="play" title="Lire à partir d'ici" aria-label="Lire à partir d'ici">▶</button>
            <button class="icon-btn" data-act="up" title="Monter" aria-label="Monter" ${i === 0 ? "disabled" : ""}>↑</button>
            <button class="icon-btn" data-act="down" title="Descendre" aria-label="Descendre" ${i === pl.songs.length - 1 ? "disabled" : ""}>↓</button>
            <button class="icon-btn danger" data-act="remove" title="Retirer" aria-label="Retirer">✕</button>
          </div></div>`).join("") : A.emptyState(`Cette ${L.one} est vide.`, "＋ Ajouter des morceaux", "empty-add")}</section>`;

    A.hydrateCovers(root);
    A.$("#back", root).onclick = () => { A.state.playlistId = null; A.state.view = L.view; A.refresh(); };
    const addBtn = () => A.openAddSongsModal(id);
    A.$("#add", root).onclick = addBtn;
    const ea = A.$("#empty-add", root); if (ea) ea.onclick = addBtn;
    const ids = pl.songs.map((s) => s.id);
    const playFrom = async (i) => { if (!(await A.player.playQueue(ids, i))) A.toast("Aucun de ces morceaux n'a de fichier audio ni d'extrait."); };
    A.$("#play-all", root).onclick = () => playFrom(0);
    // Mode concert : chaque morceau reprend la note et la transposition propres à cette liste
    A.$("#concert", root).onclick = async () => {
      const fresh = await A.api("getPlaylist", id); // relu à l'instant : les notes modifiées à l'écran sont prises en compte
      A.concert.open({ entries: fresh.songs.map((s) => ({ id: s.id, transpose: s.entry_transpose, note: s.entry_note })), index: 0 });
    };
    const ex = A.$("#export", root); if (ex) ex.onclick = async () => { if (await A.api("exportSetlist", id)) A.toast("Setlist exportée"); };
    A.$("#rename", root).onclick = async () => {
      const name = await A.promptName({ title: `Renommer la ${L.one}`, value: pl.name });
      if (!name || name === pl.name) return;
      try { await A.api("renamePlaylist", id, name); A.toast("Renommée"); A.refresh(); } catch (e) { A.toast(A.errMsg(e)); }
    };
    A.$("#del", root).onclick = async () => {
      if (await A.confirm(`Supprimer la ${L.one} « ${pl.name} » ? Les morceaux restent dans ta bibliothèque.`)) {
        await A.api("deletePlaylist", id); A.state.playlistId = null; A.toast("Supprimée"); A.refresh();
      }
    };
    root.querySelectorAll(".pl-row").forEach((row, i) => {
      const sid = Number(row.dataset.id);
      const on = (act, fn) => { const b = row.querySelector(`[data-act=${act}]`); if (b) b.onclick = fn; };
      on("open", () => A.openSong(sid));
      on("play", () => playFrom(i));
      on("up", async () => { await A.api("moveInPlaylist", { playlist_id: id, song_id: sid, dir: -1 }); A.refresh(); });
      on("down", async () => { await A.api("moveInPlaylist", { playlist_id: id, song_id: sid, dir: 1 }); A.refresh(); });
      on("remove", async () => { await A.api("removeFromPlaylist", { playlist_id: id, song_id: sid }); A.toast("Retiré"); A.refresh(); });
      const note = A.$("[data-note]", row), tr = A.$("[data-tr]", row);
      if (note) {
        const save = async () => { await A.api("setEntry", { playlist_id: id, song_id: sid, note: note.value, transpose: tr.value }); A.toast("Enregistré"); };
        note.onchange = save; tr.onchange = save;
      }
    });
  }
})(window.Vega);
