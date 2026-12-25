// Méga Box sur le téléphone : la carte de l'onglet Stream, seulement si
// l'option est allumée sur le PC. L'affichage est dans megabox.js.

document.addEventListener("DOMContentLoaded", () => {
  const card = $("x-megabox");
  const view = {
    list: $("mbt-list"),
    empty: $("mbt-empty"),
    bottom: $("mbt-bottom"),
    pin: $("mbt-pin"),
    long: true, // un appui simple ne fait rien, l'appui long ouvre le menu
    mod: { say: (text, error) => toast(text, { error }), enabled: () => modules.has("twitch"), run: (action, args) => callModule("twitch", action, args) },
    size: {},
    read: (args) => callModule("megabox", "list", args),
    visible: () => document.visibilityState === "visible" && !card.hidden && card.getClientRects().length > 0,
    hidden(off) {
      $("mbt-off").hidden = !off;
      $("mbt-box").hidden = off;
    },
    state(s) {
      const { text, error } = MegaBoxView.status(s);
      $("mbt-state").textContent = text;
      $("mbt-state").classList.toggle("warn", error);
      $("mbt-repair").hidden = !error;
    },
  };
  $("mbt-more").addEventListener("click", () =>
    Commun.openMenu($("mbt-more"), [
      { label: t("megabox.size.bigger_label"), icon: "plus", run: () => view.zoom?.(1) },
      { label: t("megabox.size.smaller_label"), icon: "sound", run: () => view.zoom?.(-1) },
      { label: t("megabox.big.label"), icon: "star", more: MegaBoxView.bigSetting.choices.map((n) => ({ label: `${n === MegaBoxView.bigSetting.get() ? "✓ " : ""}${MegaBoxView.bigSetting.label(n)}`, run: () => MegaBoxView.bigSetting.set(n) })) },
    ], t("megabox.size.label")),
  );
  $("mbt-repair").addEventListener("click", async () => {
    $("mbt-repair").disabled = true;
    try {
      await callModule("megabox", "repair", {});
      await MegaBoxView.tick(view);
    } catch {
      // L'état affiché dit déjà ce qui ne va pas.
    } finally {
      $("mbt-repair").disabled = false;
    }
  });
  MegaBoxView.start(view, 2500);
  stringsReady.then(() => KontrolSounds.bind($("sounds-on"), $("sounds-listen"), $("sounds-pack")));
  KontrolSucces.start({ call: (action, args = {}) => callModule("succes", action, args), box: $("x-succes"), pc: false });
  KontrolSucces.hit("premier_contact");
  KontrolTips.start({ closed: () => !session, card: $("x-tips"), text: $("tips-text"), more: $("tips-more"), next: $("tips-next"), toggle: $("tips-on"), stop: $("tips-stop") });

  // Jeux du chat, menés depuis le téléphone (allumés sur le PC).
  const games = $("x-chatgames");
  ChatGames.start({
    box: $("cgt-body"),
    call: (action, args) => callModule("megabox", action, args),
    read: () => callModule("megabox", "list", { after: Number.MAX_SAFE_INTEGER }),
    visible: () => document.visibilityState === "visible" && !games.hidden && games.getClientRects().length > 0,
    state(s) {
      const on = s?.phone === true && s?.games_on === true;
      $("cgt-off").hidden = on;
      $("cgt-body").hidden = !on;
    },
  });
});
