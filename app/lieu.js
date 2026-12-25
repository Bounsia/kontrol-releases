"use strict";
// Kontrol by Bounsia — « À la maison ou dehors », en haut de l'accueil : par où
// passe la connexion, et si Kontrol marchera dehors. Rien n'est demandé au PC :
// ses adresses arrivent déjà à l'ouverture (`home_at`). Une adresse Tailscale
// parmi elles, et le PC est prêt pour dehors ; aucune, et il ne l'est pas.
// Par Tailscale, on ne sait pas où est le téléphone : on ne le dit pas.
window.kontrolWhere = (() => {
  const CLOSED = "kontrol.where.closed"; // l'état dans lequel on l'a fermée
  const OUT = "kontrol.where.out"; // ce téléphone est déjà passé par Tailscale
  const card = $("x-where");
  let at; // les adresses du PC ; `undefined` : il ne les a pas dites
  let drawn = "";

  // 100.64.0.0/10 : les adresses de Tailscale.
  const tailscale = (a) => /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(String(a));

  async function way() {
    const known = (await window.kontrolHome?.via().catch(() => "")) ?? "";
    if (!known && !window.kontrolHome?.on()) return location.hostname.endsWith(".ts.net") ? "tailscale" : "";
    // Le navigateur ne le dit pas, mais le PC n'a pas Tailscale : c'est en direct.
    return known || (Array.isArray(at) && !at.some(tailscale) ? "home" : "");
  }

  /** Dehors : « ready » (déjà fait), « phone » (le PC est prêt, reste le
   *  téléphone), « no » (le PC dit que non), « unknown ». */
  function outside(by) {
    if (by === "tailscale") return "ready";
    if (!Array.isArray(at)) return "unknown";
    if (!at.some(tailscale)) return "no";
    return localStorage.getItem(OUT) === me?.deviceId ? "ready" : "phone";
  }

  async function paint() {
    const by = session ? await way() : "";
    const out = outside(by);
    if (session && by === "tailscale" && me?.deviceId) localStorage.setItem(OUT, me.deviceId);
    const show = session && by && !document.body.classList.contains("simple") && localStorage.getItem(CLOSED) !== out;
    if (card.hidden === Boolean(show)) card.hidden = !show;
    if (!show || drawn === `${by}/${out}/${lang()}`) return;
    drawn = `${by}/${out}/${lang()}`;
    card.classList.toggle("is-home", by === "home");
    card.classList.toggle("is-small", out === "ready");
    $("where-icon").setAttribute("href", by === "home" ? "#i-home" : "#i-live");
    $("where-title").textContent = t(`where.${by}`);
    $("where-sub").textContent = t(out === "ready" ? (by === "home" ? "where.home_ready" : "where.tailscale_sub") : "where.home_sub");
    $("where-out").hidden = out === "ready";
    if (out === "ready") return;
    $("where-out-text").textContent = t(`where.out_${out}`);
    $("where-go").textContent = t(out === "no" ? "where.prepare" : "where.how");
  }

  $("where-go").addEventListener("click", () => openCodex("codex.g.outside.title"));
  $("where-close").addEventListener("click", () => {
    localStorage.setItem(CLOSED, outside(drawn.split("/")[0]));
    card.hidden = true;
  });
  // Wi-Fi ou 4G : la liaison peut changer pendant que l'appli est ouverte.
  setInterval(() => session && document.visibilityState === "visible" && document.body.dataset.tab === "home" && paint(), 5000);

  return {
    paint,
    /** Le PC vient de dire ses adresses (`null` : liaison directe éteinte). */
    know(home_at) {
      at = home_at ?? undefined;
      return paint();
    },
  };
})();
