"use strict";
// Kontrol by Bounsia — « Aujourd'hui » : ce que ce téléphone a fait sur le PC,
// à refaire d'un appui, et une seule suggestion quand on fait souvent la même
// chose à cette heure. Gardé sur ce téléphone, 14 jours, sans aucun texte : juste
// le bouton et l'heure. Refaire passe par le même chemin qu'un vrai appui :
// Face ID ou l'empreinte est redemandé si le PC l'exige.
(() => {
  const STORE = "kontrol.did";
  const OFF = "kontrol.suggest.off";
  const KEEP_MS = 14 * 86400_000;
  const NEAR_MS = 45 * 60_000;
  // Ce qui se refait sans risque, et le champ qui dit lequel.
  const REDO = {
    "launcher.run": "id", "macros.run": "id", "steam.launch": "appid",
    "power.lock": "", "power.sleep": "", "media.play_pause": "", "media.next": "", "media.mute": "", "panic.activate": "",
  };
  const load = () => {
    try {
      const v = JSON.parse(localStorage.getItem(STORE) || "[]");
      return Array.isArray(v) ? v.filter((x) => Date.now() - x.at < KEEP_MS && `${x.m}.${x.a}` in REDO) : [];
    } catch {
      return [];
    }
  };
  const keyOf = (x) => `${x.m}.${x.a}:${x.id ?? ""}`;
  function name(x) {
    if (x.id !== undefined) return window.kontrolNameOf?.(`${x.m}:${x.id}`) ?? "";
    return x.m === "power" ? t(`action.${x.a}`) : x.m === "panic" ? t("action.panic") : t(`media.${x.a}`);
  }
  const usable = (x) => modules.has(x.m) && Boolean(name(x));
  const redo = (x, button) => press(button, async () => {
    // Un jeu d'une autre boutique que Steam : son nom de liste, pas un numéro.
    const field = x.m === "steam" && typeof x.id === "string" ? "key" : REDO[`${x.m}.${x.a}`];
    await callModule(x.m, x.a, x.id === undefined ? {} : { [field]: x.id });
    toast(t("today.redone", { name: name(x) }));
  });

  function render() {
    const all = load();
    // Verrouillé : ni les noms ni les heures ne restent dans la page.
    const today = !session ? [] : all.filter((x) => new Date(x.at).toDateString() === new Date().toDateString() && usable(x)).reverse();
    $("x-today").hidden = !session || !today.length;
    $("today-list").replaceChildren(
      ...today.slice(0, 20).map((x) => {
        const b = el("button", { type: "button", className: "pill small ghost", textContent: t("today.redo") });
        b.setAttribute("aria-label", t("today.redo_name", { name: name(x) }));
        b.addEventListener("click", () => redo(x, b));
        const time = new Date(x.at).toLocaleTimeString(document.documentElement.lang, { hour: "2-digit", minute: "2-digit" });
        return el("li", { className: "today-row" }, el("span", { textContent: `${time} · ${name(x)}` }), b);
      }),
    );
    suggest(all);
  }

  /** Au moins trois jours différents à cette heure, et pas déjà fait depuis deux heures. */
  function suggest(all) {
    const now = Date.now();
    const minute = (at) => new Date(at).getHours() * 60 + new Date(at).getMinutes();
    const near = (at) => {
      const d = Math.abs(minute(at) - minute(now)) * 60_000;
      return Math.min(d, 86400_000 - d) <= NEAR_MS;
    };
    const days = new Map();
    for (const x of all) if (near(x.at) && usable(x)) days.set(keyOf(x), (days.get(keyOf(x)) ?? new Set()).add(new Date(x.at).toDateString()));
    const fresh = new Set(all.filter((x) => now - x.at < 2 * 3600_000).map(keyOf));
    const best = [...days].filter(([k, d]) => d.size >= 3 && !fresh.has(k)).sort((a, b) => b[1].size - a[1].size)[0]?.[0];
    const x = best && all.find((y) => keyOf(y) === best);
    const button = $("suggest");
    button.hidden = !session || !x || localStorage.getItem(OFF) === "1";
    if (button.hidden) return void (button.textContent = "");
    button.textContent = t("suggest.usual", { name: name(x) });
    button.onclick = () => redo(x, button);
  }

  window.kontrolDid = (m, a, args) => {
    const field = REDO[`${m}.${a}`];
    if (field === undefined) return;
    const x = { at: Date.now(), m, a, ...(field ? { id: args?.[field] ?? args?.key } : {}) };
    localStorage.setItem(STORE, JSON.stringify([...load(), x].slice(-300)));
    render();
  };
  window.kontrolToday = () => (render(), window.kontrolLayout?.countOff());
  $("suggest-on").checked = localStorage.getItem(OFF) !== "1";
  $("suggest-on").addEventListener("change", (e) => {
    if (e.target.checked) localStorage.removeItem(OFF);
    else localStorage.setItem(OFF, "1");
    render();
  });
  setInterval(() => document.visibilityState === "visible" && render(), 60_000);
})();
