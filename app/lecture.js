"use strict";
// Kontrol by Bounsia — lire confortablement : la taille du texte du téléphone,
// le titre qui remonte en haut, par où passe la connexion, et l'aide lisible
// quand le PC ne répond pas.

// ---------- la taille du texte réglée dans le téléphone ----------
// Android la donne tout seul (balise « text-scale »). L'iPhone ne la donne qu'à
// travers sa police « -apple-system-body » : 17 points au réglage normal.
window.kontrolTextSize = (() => {
  const APPLE = 17;
  const root = document.documentElement;
  function read() {
    if (!window.CSS?.supports?.("font: -apple-system-body")) return null;
    const probe = document.createElement("span");
    probe.style.font = "-apple-system-body";
    probe.style.position = "absolute";
    document.body.append(probe);
    const px = parseFloat(getComputedStyle(probe).fontSize);
    probe.remove();
    return px > 0 ? px / APPLE : null;
  }
  /** `ratio` : 1 = le réglage normal. Jamais plus petit : sous 16 points,
   *  l'iPhone zoome dès qu'on touche un champ. */
  function apply(ratio = read()) {
    if (ratio !== null) {
      const px = `${16 * Math.min(2, Math.max(1, ratio))}px`;
      if (root.style.fontSize !== px) root.style.fontSize = px;
      document.body.classList.toggle("sized", ratio > 1);
    }
    // Au-delà, les colonnes et les lignes coupées n'ont plus la place.
    root.classList.toggle("big-text", parseFloat(getComputedStyle(root).fontSize) >= 20);
  }
  document.addEventListener("DOMContentLoaded", () => apply());
  // Changée dans les Réglages du téléphone pendant que Kontrol est ouvert.
  document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && apply());
  return apply;
})();

// ---------- toucher le titre : retour en haut ----------
(() => {
  const calm = () => window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches === true || document.documentElement.classList.contains("eco");
  const up = (box) => box.scrollTo({ top: 0, behavior: calm() ? "instant" : "smooth" });
  document.querySelector(".top-title").addEventListener("click", () => up(window));
  $("codex-title").addEventListener("click", () => up($("codex")));
})();

// ---------- par où passe la connexion ----------
/** « Par Tailscale. » puis la phrase donnée ; « je ne sais pas » si le navigateur ne le dit pas. */
window.kontrolVia = async (text) => {
  let way = "";
  if (window.kontrolHome?.on()) way = await window.kontrolHome.via().catch(() => "");
  else if (location.hostname.endsWith(".ts.net")) way = "tailscale";
  return `${t(`link.via_${way || "unknown"}`)} ${text}`;
};

// ---------- l'aide quand le PC ne répond pas ----------
(() => {
  for (const id of ["lock-help", "offline-help"]) $(id).addEventListener("click", () => openCodex());

  // « À la maison », la page vient du web : on garde ses fichiers dès la
  // première visite, pour qu'elle s'ouvre avec son aide sans internet. Rien
  // que les fichiers de l'appli : ce que dit le PC n'y passe jamais.
  if (!location.hostname.endsWith(".github.io") || !window.caches) return;
  addEventListener("load", () =>
    setTimeout(async () => {
      try {
        const cache = await caches.open("kontrol-page");
        const files = [location.origin + location.pathname, ...performance.getEntriesByType("resource").map((r) => r.name)];
        for (const url of new Set(files)) {
          const { origin, pathname } = new URL(url);
          if (origin !== location.origin || pathname.includes("/api/")) continue;
          if (!(await cache.match(url, { ignoreSearch: true }))) await cache.add(url);
        }
      } catch {}
    }, 3000),
  );
})();
