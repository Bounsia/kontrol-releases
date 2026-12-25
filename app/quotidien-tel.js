"use strict";
// Kontrol by Bounsia — le téléphone : « + 10 minutes » avant l'extinction, le
// nom court d'une sortie audio, les derniers jeux en haut de l'accueil.
// Chargé après quotidien.js, dont il reprend les outils.
(() => {
  // ---------- extinction repoussée ----------
  const LATER = 10;
  async function postpone(button) {
    await press(button, async () => {
      await callModule("autoshutdown", "postpone");
      $("autoshutdown-banner").hidden = true;
      toast(t("autoshutdown.postponed", { n: LATER }));
      // Le PC s'en occupe dans la seconde : on relit juste après.
      await new Promise((ok) => setTimeout(ok, 400));
      await refreshCountdown();
    });
  }
  $("autoshutdown-more").addEventListener("click", (e) => postpone(e.currentTarget));
  $("later-more").addEventListener("click", (e) => postpone(e.currentTarget));
  $("later-cancel").addEventListener("click", (e) =>
    press(e.currentTarget, async () => {
      await callModule("autoshutdown", "cancel");
      $("later-banner").hidden = true;
      toast(t("autoshutdown.phone_cancelled"));
    }),
  );
  window.kontrolLater = (a) => {
    // Un essai n'éteint rien : rien à repousser. Un PC plus ancien ne sait pas.
    $("autoshutdown-more").hidden = a.state !== "countdown" || a.dry_run || a.asked === undefined;
    const later = a.state === "later";
    if ($("later-banner").hidden !== !later) $("later-banner").hidden = !later;
    if (later) $("later-text").textContent = t("autoshutdown.later", { n: Math.max(1, Math.ceil(a.seconds_left / 60)) });
  };

  // ---------- nom court d'une sortie ----------
  let named = null;
  window.kontrolOutputName = (outputs) => {
    const now = outputs.find((o) => o.default);
    $("out-name-box").hidden = !now;
    if (!now || document.activeElement === $("out-name")) return;
    named = now.id;
    $("out-name").value = now.full ? now.name : "";
    $("out-name").placeholder = now.name;
    $("out-name-full").textContent = t("mixer.name_of", { name: now.full ?? now.name });
  };
  $("out-name-save").addEventListener("click", (e) =>
    press(e.currentTarget, async () => {
      if (!named) return;
      const name = $("out-name").value.trim();
      await callModule("mixer", "name_output", { id: named, name });
      $("out-name").blur();
      toast(t(name ? "mixer.named" : "mixer.unnamed", { name }));
      await renderMixer();
    }),
  );

  // ---------- derniers jeux joués, en haut de l'accueil ----------
  const KEY = "kontrol.home.games";
  const MAX = 4;
  let games = [];
  let drawn = "";
  const wanted = () => localStorage.getItem(KEY) === "1";
  /** Sans argument : l'accueil se redessine. */
  window.kontrolLastGames = (list) => {
    if (list) games = list;
    const box = $("home-games");
    const last = wanted() && session && modules.has("steam") && !document.body.classList.contains("simple") ? games.filter((g) => g.last_played).sort((a, b) => b.last_played - a.last_played).slice(0, MAX) : [];
    if (box.hidden !== !last.length) box.hidden = !last.length;
    const now = JSON.stringify(last.map((g) => [gameId(g), g.name]));
    if (now === drawn) return;
    drawn = now;
    box.replaceChildren(
      ...last.map((g) => {
        const b = el("button", { type: "button", className: "home-game" }, steamCover(g), el("span", { textContent: g.name }));
        b.setAttribute("aria-label", t("steam.play_named", { name: g.name }));
        b.addEventListener("click", () => press(b, () => launchGame(gameId(g), g.name)));
        return b;
      }),
    );
  };
  const toggle = $("home-games-on");
  toggle.checked = wanted();
  toggle.addEventListener("change", () => {
    if (toggle.checked) localStorage.setItem(KEY, "1");
    else localStorage.removeItem(KEY);
    window.kontrolLastGames();
  });
})();
