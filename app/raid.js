"use strict";
// Kontrol by Bounsia — écrire dans son chat Twitch, lancer un raid, et
// partager un succès en image. Rien ne part sans un appui, et le raid
// demande Face ID ou l'empreinte.

// ---------- écrire dans son chat ----------
(() => {
  /** Les textes tout prêts du PC : un appui remplit la case, sans envoyer. */
  async function ready() {
    const box = $("say-texts");
    if (!modules.has("clipboard")) return box.replaceChildren();
    const { texts = [] } = await callModule("clipboard", "texts").catch(() => ({}));
    box.replaceChildren(
      ...texts.slice(0, 8).map((x) => {
        const b = el("button", { type: "button", className: "chip-btn", textContent: x.name });
        b.addEventListener("click", () => {
          $("say-text").value = x.text.replace(/\s+/g, " ").trim().slice(0, 500);
          $("say-text").focus();
        });
        return b;
      }),
    );
  }
  async function say() {
    const text = $("say-text").value.trim();
    if (!text) return $("say-text").focus();
    await callModule("twitch", "say", { text });
    // Vidée seulement quand Twitch confirme : un échec ne perd pas le texte.
    $("say-text").value = "";
    toast(t("say.sent"));
  }
  document.addEventListener("DOMContentLoaded", () => {
    $("say-form").addEventListener("submit", (e) => {
      e.preventDefault();
      press($("say-send"), say);
    });
    $("say-copy").addEventListener("click", (e) => press(e.currentTarget, async () => (await navigator.clipboard.writeText($("say-text").value), toast(t("clipboard.copied")))));
    $("say-box").addEventListener("toggle", () => $("say-box").open && ready());
  });
})();

// ---------- raid ----------
(() => {
  let target = null;
  let ends = 0;
  let timer = null;

  function paint() {
    const running = ends > Date.now();
    $("raid-setup").hidden = running;
    $("raid-stop").hidden = !running;
    $("raid-go").hidden = running || !target?.live;
    if (target?.live) $("raid-go").textContent = t("raid.go", { name: target.name });
    if (running) $("raid-msg").textContent = t("raid.running", { name: target.name, n: Math.ceil((ends - Date.now()) / 1000) });
  }
  function count() {
    clearInterval(timer);
    timer = setInterval(() => {
      if (ends && ends <= Date.now()) {
        clearInterval(timer);
        ends = 0;
        target = null;
        $("raid-msg").textContent = t("raid.done");
      }
      paint();
    }, 1000);
  }
  async function check() {
    const login = $("raid-login").value.trim();
    if (!login) return $("raid-login").focus();
    target = null;
    $("raid-msg").textContent = "";
    paint();
    target = await callModule("twitch", "raid_check", { login });
    $("raid-msg").textContent = t(target.live ? "raid.live" : "raid.offline", { name: target.name, game: target.game || "?", n: target.viewers ?? 0 });
    paint();
  }
  async function go() {
    if (!target || !(await confirmSheet("raid", { name: target.name }))) return;
    const r = await callModule("twitch", "raid", { login: target.login });
    ends = Date.now() + r.seconds * 1000;
    paint();
    count();
  }
  async function stop() {
    const { cancelled } = await callModule("twitch", "raid_cancel");
    clearInterval(timer);
    ends = 0;
    target = null;
    $("raid-msg").textContent = t(cancelled ? "raid.cancelled" : "raid.too_late");
    paint();
  }
  /** Depuis « Fin du live » : la carte Twitch, ouverte sur le raid. */
  window.kontrolRaid = () => {
    window.kontrolTabsGo?.("stream");
    $("raid-box").open = true;
    $("raid-box").scrollIntoView({ block: "center" });
    $("raid-login").focus();
  };
  document.addEventListener("DOMContentLoaded", () => {
    $("raid-form").addEventListener("submit", (e) => {
      e.preventDefault();
      press($("raid-check"), check);
    });
    // Un autre nom : ce qui a été vérifié ne vaut plus.
    $("raid-login").addEventListener("input", () => ((target = null), ($("raid-msg").textContent = ""), paint()));
    $("raid-go").addEventListener("click", (e) => press(e.currentTarget, go));
    $("raid-stop").addEventListener("click", (e) => press(e.currentTarget, stop));
  });
})();

// ---------- partager un succès ----------
/** L'image d'un succès : le requin, le nom et la date. Ni pseudo, ni PC. */
async function succesImage(name, date) {
  const c = document.createElement("canvas");
  c.width = c.height = 1080;
  const x = c.getContext("2d");
  x.fillStyle = "#101319";
  x.fillRect(0, 0, 1080, 1080);
  const glow = x.createRadialGradient(540, 400, 60, 540, 400, 620);
  glow.addColorStop(0, "#2f6bea66");
  glow.addColorStop(1, "#2f6bea00");
  x.fillStyle = glow;
  x.fillRect(0, 0, 1080, 1080);
  const img = new Image();
  img.src = "icons/icon-512.png";
  await img.decode();
  x.save();
  x.beginPath();
  x.roundRect(350, 190, 380, 380, 84);
  x.clip();
  x.drawImage(img, 350, 190, 380, 380);
  x.restore();
  x.textAlign = "center";
  const font = getComputedStyle(document.body).fontFamily;
  x.fillStyle = "#8fb2ff";
  x.font = `600 40px ${font}`;
  x.fillText(t("succes.share_head"), 540, 690);
  // Le nom sur deux lignes au plus, réduit s'il est long.
  x.fillStyle = "#ffffff";
  const words = name.split(" ");
  let size = 84;
  let lines = [];
  for (; size > 40; size -= 6) {
    x.font = `800 ${size}px ${font}`;
    lines = [""];
    for (const w of words) {
      const next = `${lines.at(-1)} ${w}`.trim();
      if (x.measureText(next).width <= 920) lines[lines.length - 1] = next;
      else lines.push(w);
    }
    if (lines.length <= 2 && lines.every((l) => x.measureText(l).width <= 920)) break;
  }
  lines.forEach((l, i) => x.fillText(l, 540, 790 + i * size * 1.15));
  x.fillStyle = "#9aa4b5";
  x.font = `500 34px ${font}`;
  x.fillText([date, "Kontrol by Bounsia"].filter(Boolean).join(" · "), 540, 1010);
  return new Promise((r) => c.toBlob(r, "image/png"));
}
window.kontrolShareSucces = async (name, date) => {
  const file = new File([await succesImage(name, date)], "kontrol-succes.png", { type: "image/png" });
  if (navigator.canShare?.({ files: [file] })) {
    // Menu fermé sans partager : ce n'est pas une erreur.
    return navigator.share({ files: [file] }).catch((e) => {
      if (e.name !== "AbortError") throw e;
    });
  }
  const url = URL.createObjectURL(file);
  el("a", { href: url, download: file.name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  toast(t("succes.share_saved"));
};
