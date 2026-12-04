// Extraction de l'identifiant d'une vidéo YouTube à partir d'un lien collé (ou de l'identifiant lui-même)
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.VegaYoutube = factory();
})(typeof self !== "undefined" ? self : this, function () {
  const ID = /^[A-Za-z0-9_-]{11}$/;

  function extractId(input) {
    const s = String(input || "").trim();
    if (ID.test(s)) return s;
    let u;
    try { u = new URL(/^https?:\/\//i.test(s) ? s : "https://" + s); } catch { return null; }
    const host = u.hostname.replace(/^(www|m|music)\./i, "").toLowerCase();
    if (host === "youtu.be") {
      const id = u.pathname.slice(1).split("/")[0];
      return ID.test(id) ? id : null;
    }
    if (host === "youtube.com" || host === "youtube-nocookie.com") {
      const v = u.searchParams.get("v");
      if (v && ID.test(v)) return v;
      const m = /^\/(?:embed|shorts|live|v)\/([A-Za-z0-9_-]{11})(?:[/?]|$)/.exec(u.pathname);
      if (m) return m[1];
    }
    return null;
  }

  return { extractId, ID };
});
