"use strict";
// Kontrol by Bounsia — « Cette nuit » : Windows attend un redémarrage, et on
// peut le lui faire faire à 4 h, une seule fois, d'un appui. Même carte sur le
// PC et le téléphone ; la décision (et le refus si un jeu, un live ou un
// téléchargement est en cours) se prend sur le PC (modules/power/src/tonight.rs).
// Au téléphone, Face ID ou l'empreinte est demandé par le PC (callModule).
(() => {
  const LATER = "kontrol.tonight.later"; // « Pas maintenant » : jusqu'à quand
  const DAY = 24 * 3600_000;
  const phone = Boolean(document.getElementById("board"));
  let state = null;
  let readAt = 0;
  let gap = 0; // l'horloge du PC, comparée à celle d'ici

  const hour = (at) => new Date(at * 1000).toLocaleTimeString(document.documentElement.lang, { hour: "2-digit", minute: "2-digit" });
  const now = () => Date.now() / 1000 + gap;

  function button(key, kind, work) {
    const b = el("button", { type: "button", className: phone ? `pill small${kind ? " ghost" : ""}` : `btn small${kind ? " ghost" : ""}`, textContent: t(key) });
    b.addEventListener("click", () => press(b, async () => (await work(), paint())));
    return b;
  }
  const call = async (action, args) => take(await callModule("power", action, args));

  function take(s) {
    // Un PC plus ancien ne connaît pas cette action : rien à montrer.
    state = s && "offer" in s ? s : null;
    readAt = Date.now();
    if (state) gap = state.now - Date.now() / 1000;
  }

  async function plan(at) {
    if (!phone && !(await Commun.ask({ title: t("confirm.tonight_set.title_named", { name: hour(at) }), body: t("confirm.tonight_set.body"), yes: t("tonight.yes") }))) return;
    try {
      await call("tonight_set", { at, name: hour(at) });
    } catch (e) {
      if (e.code === "faceid.cancelled") return;
      throw e;
    }
    toast(t("tonight.planned", { time: hour(at) }));
  }

  function result({ what, why, at }) {
    if (what !== "busy") return t(`tonight.${what}`, { time: hour(at) });
    const key = ["game", "here"].includes(why) ? `tonight.why.${why}` : `autoshutdown.busy.${why}`;
    return t("tonight.busy", { time: hour(at), why: t(key) });
  }

  function paint() {
    const box = $("tonight");
    const show = (text, note, ...buttons) => {
      const key = [text, note, buttons.length].join("|");
      if (box.dataset.key !== key || box.hidden) {
        box.dataset.key = key;
        box.replaceChildren(el("p", { className: "tonight-text", textContent: text }), ...(note ? [el("p", { className: "detail", textContent: note })] : []), el("div", { className: "tonight-row" }, ...buttons));
      }
      box.hidden = false;
    };
    const s = state;
    if (s?.at) {
      const left = Math.ceil(s.at + 10 - now());
      const stop = button("tonight.cancel", false, async () => (await call("tonight_cancel"), toast(t("tonight.cancelled"))));
      if (s.fired) show(left > 0 ? t("tonight.now", { s: left }) : t("closing.wait"), "", stop);
      else show(t("tonight.plan", { time: hour(s.at) }), t("tonight.plan_note"), stop);
    } else if (s?.result) {
      show(result(s.result), "", button("tonight.seen", true, () => call("tonight_seen")));
    } else if (s?.offer && !(Number(localStorage.getItem(LATER)) > Date.now())) {
      show(t("tonight.offer"), t("tonight.note"),
        button("tonight.button", false, () => plan(s.offer)),
        button("tonight.later", true, () => localStorage.setItem(LATER, String(Date.now() + DAY))));
      box.querySelector("button").textContent = t("tonight.button", { time: hour(s.offer) });
    } else {
      box.hidden = true;
    }
  }

  const ready = () => modules.has("power") && (!phone || session);
  async function look() {
    if (!ready()) {
      state = null;
      return paint();
    }
    take(await callModule("power", "tonight"));
    paint();
  }
  window.kontrolTonight = look;

  // Une lecture par minute suffit ; toutes les deux secondes quand ça compte.
  setInterval(() => {
    if (document.hidden) return;
    if (!ready()) return state && look().catch(() => {});
    const close = state?.at && Math.abs(state.at - now()) < 90;
    if (Date.now() - readAt >= (close ? 2_000 : 60_000)) {
      readAt = Date.now();
      look().catch(() => {});
    } else if (state?.fired) paint();
  }, 1000);
  document.addEventListener("visibilitychange", () => !document.hidden && (readAt = 0));
})();
