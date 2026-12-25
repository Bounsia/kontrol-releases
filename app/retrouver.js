"use strict";
// Kontrol by Bounsia — un nouveau téléphone retrouve l'accueil de l'ancien :
// le PC garde l'ordre des cartes, les favoris et le thème. Ni note, ni clé.
window.kontrolLook = (() => {
  // La même liste que le PC (look.rs), qui la vérifie aussi.
  const KEYS = ["shortcuts", "favs", "favs.folded", "tiles", "tabsorder", "order", "pins", "parts", "folded", "cardsoff", "board", "theme", "scheme", "cb", "tiny", "onehand", "eco", "swipe", "swipehide", "hold", "twofingers", "quiet", "sounds", "sounds.pack", "mixer.pins", "lang", "gears", "live.auto", "mb.size", "mb.big", "suggest.off", "board.auto", "board.follow", "home.games"];
  const MINE = "kontrol.look.mine"; // la question a eu sa réponse sur ce téléphone
  let sent = "";

  const mine = () => Object.fromEntries(KEYS.map((k) => [k, localStorage.getItem(`kontrol.${k}`)]).filter(([, v]) => v !== null));
  async function save() {
    if (!session || localStorage.getItem(MINE) !== "1") return;
    const now = JSON.stringify(mine());
    if (now === sent || now === "{}") return;
    await api("POST", "/api/look", mine());
    sent = now;
  }
  async function entered() {
    if (localStorage.getItem(MINE) === "1") return save();
    // Déjà un accueil à lui (mise à jour de Kontrol) : on le garde, sans rien demander.
    const used = ["shortcuts", "favs", "order", "tiles", "pins", "tabsorder"].some((k) => localStorage.getItem(`kontrol.${k}`) !== null);
    const { look } = used ? {} : await api("GET", "/api/look");
    if (!look) {
      localStorage.setItem(MINE, "1");
      return save();
    }
    $("look-yes").onclick = () => {
      for (const k of KEYS) if (typeof look[k] === "string") localStorage.setItem(`kontrol.${k}`, look[k]);
      localStorage.setItem(MINE, "1");
      location.reload();
    };
    $("look-no").onclick = () => {
      localStorage.setItem(MINE, "1");
      $("look-ask").close();
    };
    $("look-ask").showModal();
  }
  // Gardé en quittant l'appli : c'est là que les changements sont finis.
  document.addEventListener("visibilitychange", () => document.hidden && save().catch(() => {}));
  return { entered, save };
})();
