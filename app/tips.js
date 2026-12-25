// Astuces du requin : une petite carte qui fait découvrir Kontrol, une par
// jour, avec un lien vers sa fiche du Codex. Éteinte au départ, réglage gardé
// sur l'appareil. Jamais en jeu ni en live. Le même fichier sur le PC et le
// téléphone ; sur le PC, l'astuce suit aussi ce que la personne fait (compté
// sur le PC seulement), et dit pourquoi.

const KontrolTips = (() => {
  const KEY = "kontrol.tips";
  const SEEN = "kontrol.tips.at";
  const DAY = "kontrol.tips.day";
  // Chaque astuce renvoie à une fiche du Codex (codex.g.<id>).
  const TIPS = ["gear", "chat_games", "sounds", "megabox", "discreet", "clip", "hotkeys", "quiet_hours", "repair", "new_phone", "obs_link", "alerts_icon", "keyboard", "ios_shortcuts", "undo"];
  const read = (k) => {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  };
  const write = (k, v) => {
    try {
      if (v == null) localStorage.removeItem(k);
      else localStorage.setItem(k, v);
    } catch {
      // Stockage refusé : tant pis.
    }
  };
  let ui = null;
  let turn = 0;

  /** En live, d'après ce que l'écran sait déjà. */
  const onAir = () => {
    try {
      return typeof Live !== "undefined" && Live.onAir?.() === true;
    } catch {
      return false;
    }
  };

  /** « Tu ouvres souvent OBS » : le programme, ou le module de Kontrol. */
  const because = (tip) => (tip.program ? t("tips.why.program", { name: tip.program }) : t("tips.why.module", { name: t(`module.${tip.module.replaceAll("-", "_")}.name`) }));

  /** `step` : « Une autre » demandée à la main. Sinon, celle du jour. */
  async function show(step = 0) {
    if (!ui) return;
    const mine = ++turn;
    if (read(KEY) !== "1" || onAir() || ui.closed?.()) return void (ui.card.hidden = true);
    const habit = ui.habit && (await ui.habit.read().catch(() => null));
    if (mine !== turn) return;
    if (habit?.busy) return void (ui.card.hidden = true);
    ui.card.hidden = false;
    const tip = step ? null : habit?.tip;
    if (ui.why) {
      ui.why.hidden = !tip;
      ui.why.textContent = tip ? because(tip) : "";
    }
    if (tip) {
      ui.text.textContent = t(`tips.habit.${tip.id}`);
      ui.more.onclick = () => ui.habit.open(tip.more);
      return;
    }
    // Une nouvelle par jour, pas à chaque ouverture.
    const today = new Date().toDateString();
    const fresh = read(DAY) !== today;
    write(DAY, today);
    const at = (Number(read(SEEN)) || 0) + (step || (fresh ? 1 : 0));
    const i = ((at % TIPS.length) + TIPS.length) % TIPS.length;
    write(SEEN, String(i));
    ui.text.textContent = t(`tips.${TIPS[i]}`);
    ui.more.onclick = () => window.openGuide?.(TIPS[i]);
  }

  function set(on) {
    write(KEY, on ? "1" : null);
    if (ui.toggle) ui.toggle.checked = on;
    return Promise.resolve(ui.habit?.set(on)).catch(() => {}).then(() => show());
  }

  return {
    /** `o` : { card, text, more, next, toggle (la case du réglage), stop,
     *  closed (vrai : appli verrouillée, rien ne se montre), why, habit: { read, set, open } (PC seulement) }. */
    start(o) {
      ui = o;
      o.next.addEventListener("click", () => show(1));
      // Coupées d'un appui ; un second pour les remettre.
      o.stop?.addEventListener("click", () => {
        set(false);
        toast(t("tips.stopped"), { action: { label: t("undo.label"), run: () => set(true) } });
      });
      if (o.toggle) {
        o.toggle.checked = read(KEY) === "1";
        o.toggle.addEventListener("change", () => set(o.toggle.checked));
      }
      // Déjà allumées avant cette version : le PC l'apprend.
      if (read(KEY) === "1") Promise.resolve(o.habit?.set(true)).catch(() => {}).then(() => show());
      else show();
      // Un jeu ou un live qui commence cache la carte ; elle revient après.
      setInterval(() => document.visibilityState === "visible" && read(KEY) === "1" && keep(), 60_000);
    },
    refresh: () => show(),
  };

  /** Relit seulement s'il faut la cacher, sans changer l'astuce affichée. */
  async function keep() {
    const busy = onAir() || ui.closed?.() || (ui.habit && (await ui.habit.read().catch(() => null))?.busy === true);
    if (busy) ui.card.hidden = true;
    else if (ui.card.hidden) show();
  }
})();
