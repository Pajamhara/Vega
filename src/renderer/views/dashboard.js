// Accueil : chiffres clés et accès rapides à ta bibliothèque
(function (A) {
  const grid = (rows) => `<div class="song-grid mini">${rows.map(A.songCard).join("")}</div>`;

  A.views.dashboard = {
    async render(root) {
      const d = await A.api("dashboard");
      const empty = d.songs === 0;
      root.innerHTML = `
        <div class="page-head"><h1>Accueil</h1>
          <div class="head-actions"><button class="btn" id="go-search">🔎 Rechercher en ligne</button><button class="btn primary" id="add">＋ Morceau</button></div></div>
        ${empty ? `<section class="card">${A.emptyState("Bienvenue dans Vega ! Cherche un morceau pour récupérer sa pochette et ses infos, puis ajoute ta tablature (colle-la ou importe un fichier) : accords au-dessus des paroles, transposition, capo, défilement automatique et lecteur audio.", "🔎 Rechercher mon premier morceau", "first")}</section>` : `
        <div class="kpis four">
          <div class="kpi"><div class="label">Morceaux</div><div class="value">${d.songs}</div><div class="sub">${d.artists} artiste${d.artists > 1 ? "s" : ""}</div></div>
          <div class="kpi money"><div class="label">Avec accords</div><div class="value">${d.with_chords}<span class="muted" style="font-size:16px"> / ${d.songs}</span></div><div class="sub">${d.songs - d.with_chords ? d.songs - d.with_chords + " à compléter" : "tout est prêt"}</div></div>
          <div class="kpi"><div class="label">Favoris</div><div class="value">${d.favorites}</div><div class="sub">${d.with_audio} avec fichier audio</div></div>
          <div class="kpi"><div class="label">Écoutes</div><div class="value">${d.plays}</div><div class="sub">&nbsp;</div></div>
        </div>
        ${d.recentlyPlayed.length ? `<section class="card"><div class="card-head"><h2>Joués récemment</h2></div>${grid(d.recentlyPlayed)}</section>` : ""}
        ${d.favoriteSongs.length ? `<section class="card"><div class="card-head"><h2>Favoris</h2></div>${grid(d.favoriteSongs)}</section>` : ""}
        ${d.toComplete.length ? `<section class="card"><div class="card-head"><h2>À compléter</h2><span class="muted">sans accords</span></div>${grid(d.toComplete)}</section>` : ""}
        ${!d.recentlyPlayed.length && d.recentlyAdded.length ? `<section class="card"><div class="card-head"><h2>Ajoutés récemment</h2></div>${grid(d.recentlyAdded)}</section>` : ""}`}`;

      A.$("#add", root).onclick = () => A.openSongForm();
      A.$("#go-search", root).onclick = () => A.go("search");
      const first = A.$("#first", root); if (first) first.onclick = () => A.go("search");
      A.hydrateCovers(root); A.bindSongCards(root);
    },
  };
})(window.Vega);
