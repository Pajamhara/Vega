// Recherche en ligne : métadonnées, pochette et extrait de 30 s (iTunes), puis ajout à la bibliothèque
(function (A) {
  const norm = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[^a-z0-9]/g, "");

  A.views.search = {
    async render(root) {
      const st = A.state.search;
      root.innerHTML = `
        <div class="page-head"><h1>Rechercher</h1></div>
        <section class="card">
          <form id="form" class="toolbar" style="margin-bottom:6px" novalidate>
            <input type="search" id="q" placeholder="Titre, artiste… (ex. : Wonderwall Oasis)" value="${A.esc(st.q)}" />
            <button class="btn primary" style="flex:none">Rechercher</button>
          </form>
          <div class="hint" style="margin-bottom:12px">Vega récupère les infos du morceau (album, année, pochette) et un extrait de 30 secondes. Tu ajoutes ensuite ta tablature : colle-la, importe un fichier, ou cherche les paroles.</div>
          <div id="results"></div>
        </section>`;
      const out = A.$("#results", root), q = A.$("#q", root);
      q.focus();

      const paint = async () => {
        if (st.error) return (out.innerHTML = `<div class="warn">${A.esc(st.error)}</div>`);
        if (!st.results) return (out.innerHTML = `<div class="empty">Saisis un titre ou un artiste pour lancer la recherche.</div>`);
        if (!st.results.length) return (out.innerHTML = `<div class="empty">Aucun résultat pour « ${A.esc(st.q)} ».</div>`);
        const lib = await A.api("libraryIndex");
        const known = (r) => lib.find((l) => l.source_id === r.id || (norm(l.title) === norm(r.title) && norm(l.artist) === norm(r.artist)));
        out.innerHTML = st.results.map((r, i) => {
          const have = known(r);
          return `<div class="result" data-i="${i}">
            ${r.artwork ? `<img class="art" src="${A.esc(r.artwork.replace("600x600bb", "120x120bb"))}" alt="" />` : `<div class="art" style="display:grid;place-items:center">♪</div>`}
            <div style="min-width:0"><div class="item-name">${A.esc(r.title)}<small>${A.esc(r.artist)}</small></div>
              <div class="sub">${A.esc([r.album, r.year, A.fmtDuration(r.duration)].filter(Boolean).join(" · "))}</div></div>
            <div class="acts">
              ${r.preview ? `<button class="btn small" data-act="preview">▶ Extrait</button>` : ""}
              ${have ? `<span class="badge good">Dans ta bibliothèque</span><button class="btn small" data-act="open">Ouvrir</button>` : `<button class="btn small primary" data-act="add">＋ Ajouter</button>`}
            </div></div>`;
        }).join("");
        out.querySelectorAll(".result").forEach((row) => {
          const r = st.results[Number(row.dataset.i)];
          const on = (act, fn) => { const b = row.querySelector(`[data-act=${act}]`); if (b) b.onclick = fn; };
          on("preview", async () => { try { await A.player.loadPreview(r); } catch (e) { A.toast(A.errMsg(e)); } });
          on("open", () => A.openSong(known(r).id));
          on("add", async (e) => {
            e.target.disabled = true; e.target.textContent = "Ajout…";
            try { const id = await A.api("addFromSearch", r); A.toast("Ajouté à ta bibliothèque"); A.openSong(id); }
            catch (err) { A.toast(A.errMsg(err)); e.target.disabled = false; e.target.textContent = "＋ Ajouter"; }
          });
        });
      };

      A.$("#form", root).onsubmit = async (e) => {
        e.preventDefault();
        st.q = q.value.trim();
        if (st.q.length < 2) return;
        out.innerHTML = `<div class="empty">Recherche en cours…</div>`;
        st.error = "";
        try { st.results = await A.api("searchOnline", { q: st.q }); }
        catch (err) { st.error = A.errMsg(err); st.results = null; }
        paint();
      };
      paint();
    },
  };
})(window.Vega);
