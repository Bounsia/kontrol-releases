"use strict";
// Kontrol by Bounsia — « Tout recevoir » : un seul Face ID pour les fichiers
// affichés, et eux seuls (le PC vérifie). Ils arrivent l'un après l'autre :
// le téléphone demande un appui pour enregistrer chacun.
window.kontrolAll = (() => {
  let shown = []; // la liste affichée en ce moment
  let run = null; // en cours : { batch, left, n }

  /** Les fichiers qui attendent, sous le premier, avec leur bouton. */
  function show(all = []) {
    if (run) return;
    shown = all;
    const many = all.length > 1;
    $("files-all").hidden = $("files-all-go").hidden = !many;
    $("files-all-stop").hidden = true;
    $("files-all-go").textContent = many ? t("files.all", { n: all.length }) : "";
    $("files-all-list").replaceChildren(...(many ? all : []).map((o) => el("li", { textContent: `${o.name} · ${sizeText(o.size)}` })));
  }
  /** Arrêté, verrouillé ou fini : ce qui reste est de nouveau proposé seul. */
  function forget() {
    run = null;
    show([]);
  }
  async function next() {
    const mine = run;
    if (!mine) return;
    const offer = mine.left.shift();
    if (!offer) return forget();
    currentOffer = offer;
    $("files-offer-name").textContent = `${offer.name} · ${sizeText(offer.size)}`;
    $("files-offer-thumb").replaceChildren(filePicture(offer.name).node);
    $("files-offer-save").hidden = true;
    $("files-offer").hidden = false;
    await receiveOffer(mine.batch);
    if (run !== mine) return;
    // Un fichier qui n'arrive pas arrête tout : rien n'est sauté sans le dire.
    if (!received) return forget();
    $("files-offer-save").textContent = t("files.all_save", { i: mine.n - mine.left.length, n: mine.n, name: offer.name });
  }
  async function start() {
    const asked = shown;
    const { batch, offers } = await callModule("files", "receive_all", { ids: asked.map((o) => o.id), name: String(asked.length) });
    run = { batch, left: [...offers], n: offers.length };
    $("files-all-go").hidden = $("files-offer-more").hidden = true;
    $("files-all-list").replaceChildren();
    $("files-all-stop").hidden = false;
    await next();
  }
  document.addEventListener("DOMContentLoaded", () => {
    $("files-all-go").addEventListener("click", (e) => press(e.currentTarget, start));
    $("files-all-stop").addEventListener("click", () => {
      forget();
      clearOffer();
      refreshOffer().catch(() => {});
    });
  });
  return { show, forget, next, busy: () => Boolean(run), batch: () => run?.batch };
})();
