// Astuces du requin : une petite carte qui fait découvrir Kontrol, une
// astuce à la fois, avec un lien vers sa fiche du Codex. Éteinte au départ,
// réglage gardé sur l'appareil. Le même fichier sur le PC et le téléphone.

const KontrolTips = (() => {
  const KEY = "kontrol.tips";
  const SEEN = "kontrol.tips.at";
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

  function show(step = 0) {
    if (!ui) return;
    const on = read(KEY) === "1";
    ui.card.hidden = !on;
    if (!on) return;
    const at = (Number(read(SEEN)) || 0) + step;
    const i = ((at % TIPS.length) + TIPS.length) % TIPS.length;
    write(SEEN, String(i));
    ui.text.textContent = t(`tips.${TIPS[i]}`);
    ui.more.onclick = () => window.openGuide?.(TIPS[i]);
  }

  return {
    /** `o` : { card, text, more, next, toggle } (toggle : la case du réglage). */
    start(o) {
      ui = o;
      o.next.addEventListener("click", () => show(1));
      if (o.toggle) {
        o.toggle.checked = read(KEY) === "1";
        o.toggle.addEventListener("change", () => {
          write(KEY, o.toggle.checked ? "1" : null);
          show();
        });
      }
      // Une nouvelle astuce à chaque ouverture.
      show(1);
    },
    refresh: () => show(),
  };
})();
