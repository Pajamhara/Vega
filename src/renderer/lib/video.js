// Lecteur vidéo YouTube intégré (lecteur officiel dans un cadre). On le pilote par messages, comme le fait l'API officielle :
// vitesse, pause, et position de lecture pour faire défiler la tablature en suivant la vidéo.
(function (A) {
  const FROM = /^https:\/\/www\.youtube(-nocookie)?\.com$/;
  const ERRORS = {
    2: "L'adresse de la vidéo n'est pas valide.",
    5: "Le lecteur n'a pas réussi à lire cette vidéo.",
    100: "Cette vidéo est introuvable ou privée.",
    101: "Le propriétaire de cette vidéo interdit sa lecture hors de YouTube.",
    150: "Le propriétaire de cette vidéo interdit sa lecture hors de YouTube.",
    153: "YouTube a refusé le lecteur intégré pour cette vidéo.",
  };
  let frame = null, st = null, wantedRate = 1, errorCb = null;

  const post = (msg) => { if (frame && frame.contentWindow) frame.contentWindow.postMessage(JSON.stringify(msg), "*"); };
  const command = (func, args = []) => post({ event: "command", func, args, id: 1, channel: "widget" });

  function setState(s) {
    if (!st || st.state === s) return;
    st.state = s;
    if (s === 1) {
      if (A.player && A.player.pauseAudio) A.player.pauseAudio();      // une seule source sonore à la fois
      if (wantedRate !== 1 && st.rate !== wantedRate) command("setPlaybackRate", [wantedRate]);
    }
  }

  window.addEventListener("message", (e) => {
    if (!frame || !st || e.source !== frame.contentWindow || !FROM.test(e.origin)) return;
    let d;
    try { d = typeof e.data === "string" ? JSON.parse(e.data) : e.data; } catch { return; }
    if (!d) return;
    if ((d.event === "infoDelivery" || d.event === "initialDelivery") && d.info) {
      if (typeof d.info.currentTime === "number") st.time = d.info.currentTime;
      if (typeof d.info.duration === "number" && d.info.duration > 0) st.duration = d.info.duration;
      if (typeof d.info.playbackRate === "number") st.rate = d.info.playbackRate;
      if (typeof d.info.playerState === "number") setState(d.info.playerState);
    } else if (d.event === "onStateChange") setState(Number(d.info));
    else if (d.event === "onError" && errorCb) errorCb(Number(d.info), ERRORS[Number(d.info)] || "La vidéo n'a pas pu être lue.");
  });

  A.video = {
    // Insère le lecteur dans `box` (remplace son contenu)
    mount(box, { id, songId, autoplay = true, rate = 1, onError }) {
      A.video.destroy();
      wantedRate = rate; errorCb = onError || null;
      st = { id: songId, time: 0, duration: 0, state: -1, rate: 1 };
      frame = document.createElement("iframe");
      frame.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}?enablejsapi=1&rel=0&modestbranding=1&playsinline=1&autoplay=${autoplay ? 1 : 0}`;
      frame.title = "Vidéo YouTube";
      frame.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen";
      frame.allowFullscreen = true;
      frame.referrerPolicy = "strict-origin-when-cross-origin";
      frame.addEventListener("load", () => {                            // s'abonne aux informations du lecteur
        post({ event: "listening", id: 1, channel: "widget" });
        for (const ev of ["onStateChange", "onError"]) post({ event: "command", func: "addEventListener", args: [ev], id: 1, channel: "widget" });
      });
      box.innerHTML = "";
      box.appendChild(frame);
    },
    setRate(r) { wantedRate = r; command("setPlaybackRate", [r]); },
    seek(t) { if (st) st.time = t; command("seekTo", [t, true]); },
    pause() { if (st && st.state === 1) command("pauseVideo"); },
    active: () => !!frame,
    progress: () => (st ? { id: st.id, time: st.time, duration: st.duration, playing: st.state === 1 } : null),
    destroy() { if (frame) frame.remove(); frame = null; st = null; errorCb = null; },
  };

  // Position de lecture de la musique de ce morceau : l'audio s'il joue, sinon la vidéo
  A.mediaProgress = (songId) => {
    const a = A.player && A.player.progress(), v = A.video.progress();
    const aOk = a && a.id === songId && a.duration > 0, vOk = v && v.id === songId && v.duration > 0;
    if (aOk && a.playing) return { ...a, source: "audio" };
    if (vOk && v.playing) return { ...v, source: "video" };
    return aOk ? { ...a, source: "audio" } : vOk ? { ...v, source: "video" } : null;
  };
  // Se place à l'instant t (secondes) dans la source qui joue ce morceau
  A.mediaSeek = (songId, t) => {
    const p = A.mediaProgress(songId);
    if (!p) return false;
    if (p.source === "video") A.video.seek(t); else A.player.seek(t);
    return true;
  };
})(window.Vega);
