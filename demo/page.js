"use strict";
// Autour de la démo : le bandeau dans la bonne langue, et les textes de l'appli
// donnés au cadre, qui n'a pas le droit au réseau. Cette page ne touche jamais
// à la mémoire du navigateur : la vraie appli y garde la sienne.
(() => {
  const cadre = document.getElementById("cadre");
  const attente = document.getElementById("attente");
  let langue = (navigator.language || "en").toLowerCase().slice(0, 2);
  if (!DEMO_LANGUES.includes(langue)) langue = "en";

  function textes() {
    document.documentElement.lang = langue;
    document.title = `Kontrol · ${demoTexte("titre", langue)}`;
    for (const n of document.querySelectorAll("[data-demo]")) n.textContent = demoTexte(n.dataset.demo, langue);
    document.getElementById("telecharger").setAttribute("aria-label", demoTexte("telecharger_long", langue));
  }
  const rate = () => {
    attente.dataset.demo = "echec";
    attente.textContent = demoTexte("echec", langue);
    attente.hidden = false;
    cadre.hidden = true;
  };
  const trop = setTimeout(rate, 20_000);

  window.addEventListener("message", async (e) => {
    const l = e.data?.demoLangue;
    if (e.source !== cadre.contentWindow || !DEMO_LANGUES.includes(l)) return;
    let contenu = null;
    try {
      const r = await fetch(`langues/${l}.json`);
      if (r.ok) contenu = await r.text();
    } catch {}
    cadre.contentWindow.postMessage({ demoLangue: l, textes: contenu }, "*");
    clearTimeout(trop);
    if (!contenu) return rate();
    attente.hidden = true;
  });
  // La langue changée dans les réglages de l'appli : le bandeau suit.
  window.addEventListener("message", (e) => {
    if (e.source !== cadre.contentWindow || !DEMO_LANGUES.includes(e.data?.demoAffiche)) return;
    langue = e.data.demoAffiche;
    textes();
  });

  textes();
  cadre.src = "appli.html";
})();
