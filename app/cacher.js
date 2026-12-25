"use strict";
// Kontrol by Bounsia — « Vite, on cache ! » : un appui coupe le micro de
// Windows et passe sur la scène choisie. LE MÊME FICHIER sert au téléphone et
// au PC, dans la carte Stream et dans la page Live. L'écran ne dit « caché »
// que ce que le PC vient de relire ; sinon il dit laquelle des deux a raté.

const KontrolCacher = (() => {
  const onPhone = () => Boolean($("tabbar"));
  const call = (action, args = {}) => callModule("stream", action, args);
  const LIKELY = /pause|brb|break|afk|be right back|reviens/i;
  const parts = new WeakMap();
  const say = (node, text) => node.textContent !== text && (node.textContent = text);

  function build(box) {
    const big = onPhone() ? "pill wide" : "btn";
    const button = (className, key, run) => {
      const b = el("button", { type: "button", className, textContent: t(key) });
      b.addEventListener("click", () => p.run(b, run));
      return b;
    };
    const p = { run: null, scene: null };
    p.pick = el("select");
    p.pick.addEventListener("change", () => {
      p.scene = p.pick.value || null;
      // Gardée sur le PC : la même sur tous les écrans.
      if (p.scene) call("hide_scene", { id: p.scene }).catch(handleError);
    });
    p.go = button(`${big} hide-go`, "hide.title", () => hide(p));
    p.setup = el("div", { className: "hide-setup" }, p.go, el("label", { className: "field" }, el("span", { textContent: t("hide.scene") }), p.pick), (p.mic = el("p", { className: "detail warn", textContent: t("hide.mic_off") })), el("p", { className: "detail", textContent: t("hide.hint") }));
    p.what = el("strong");
    p.why = el("p", { className: "hide-why" });
    p.state = el("div", { className: "hide-state" }, p.what, p.why);
    p.state.setAttribute("role", "status");
    p.back = button(big, "hide.back", back);
    p.retry = button(big, "hide.retry", () => hide(p));
    p.leave = button(`${big} ghost`, "hide.leave", () => call("hide_back", { forget: true }));
    p.on = el("div", { className: "hide-on" }, p.state, p.retry, p.back, p.leave);
    box.replaceChildren(p.setup, p.on);
    parts.set(box, p);
    return p;
  }

  const verdict = (scene, mic) => (scene ? (mic ? "hide.both" : "hide.mic_bad") : mic ? "hide.scene_bad" : "hide.none_ok");

  async function hide(p) {
    const r = await call("hide_now", { id: p.scene });
    if (r.hidden !== true) toast(t(verdict(r.scene_ok === true, r.mic_ok === true)), { error: true, duration: 8000 });
  }

  async function back() {
    const r = await call("hide_back");
    if (r.scene === "failed" || r.mic === "failed") {
      toast([r.scene === "failed" && t("hide.left_scene"), r.mic === "failed" && t("hide.left_mic")].filter(Boolean).join(" "), { error: true, duration: 8000 });
    } else if (r.scene === "unknown") toast(t("hide.done_unknown"), { error: true, duration: 8000 });
    else toast(t(r.mic === "kept" ? "hide.done_kept" : "hide.done"));
  }

  /** `run(bouton, travail)` : l'appui, à la façon de l'écran qui l'affiche. */
  function paint(box, s, run) {
    if (!box) return;
    const h = s?.hide ?? null;
    const scenes = s?.ready === true ? (s.scenes ?? []) : [];
    box.hidden = !h && !scenes.length;
    if (box.hidden) return;
    const p = parts.get(box) ?? build(box);
    p.run = run;
    if (scenes.length) {
      const shape = JSON.stringify(scenes.map((x) => [x.id, x.name]));
      if (p.shape !== shape) {
        p.pick.replaceChildren(new Option(t("hide.choose"), ""), ...scenes.map((x) => new Option(x.name, x.id)));
        p.shape = shape;
      }
      // La scène gardée ; aucune : une scène de pause si on en reconnaît une.
      const known = (id) => scenes.find((x) => x.id === id)?.id;
      if (document.activeElement !== p.pick) {
        p.scene = (s.hide_scene ? known(s.hide_scene) : known(p.scene) ?? scenes.find((x) => LIKELY.test(x.name))?.id) ?? null;
        p.pick.value = p.scene ?? "";
      }
    }
    p.setup.hidden = Boolean(h);
    p.on.hidden = !h;
    p.mic.hidden = s.hide_mic !== false;
    if (!h) return;
    const good = !h.leaving && h.scene_ok && h.mic_ok;
    p.state.classList.toggle("is-bad", !good);
    say(p.what, h.leaving ? [h.scene_left && t("hide.left_scene"), h.mic_left && t("hide.left_mic")].filter(Boolean).join(" ") : t(verdict(h.scene_ok, h.mic_ok)));
    say(p.why, [h.scene_error, h.mic_error].filter(Boolean).map((k) => t(k)).join(" "));
    p.why.hidden = !p.why.textContent;
    // Raté : « Réessayer » passe devant, « Revenir » se fait plus discret.
    p.retry.hidden = good || h.leaving;
    p.back.classList.toggle("ghost", !p.retry.hidden);
    p.leave.hidden = !h.leaving;
  }

  return { paint };
})();
