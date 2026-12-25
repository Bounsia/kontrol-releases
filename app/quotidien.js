"use strict";
// Kontrol by Bounsia — les petites choses de tous les jours, les mêmes sur le
// téléphone et le PC : lueur de fin de minuteur, lumières à éteindre plus
// tard, jeux masqués, volumes d'avant, macro essayée à blanc.
// Chargé après extras.js, qui donne ici ce que chaque carte vient de lire.
window.kontrolQuotidien = (() => {
  const phone = Boolean(document.getElementById("board"));
  const small = phone ? "pill ghost small" : "btn ghost small";
  const link = phone ? "link-btn" : "link";
  /** Un bouton ; `work` peut échouer, `press` le dit. */
  const button = (id, className, work) => {
    const b = el("button", { id, type: "button", className });
    b.addEventListener("click", () => press(b, work));
    return b;
  };
  const say = (node, text) => node.textContent !== text && (node.textContent = text);
  const show = (node, on) => node.hidden !== !on && (node.hidden = !on);

  // ---------- minuteur : la fin se voit avec les lumières ----------
  function timer(s) {
    const setup = $("timer-setup");
    if (!setup || s.glow === undefined) return;
    let row = $("timer-glow-row");
    if (!row) {
      const box = el("input", { type: "checkbox", id: "timer-glow" });
      box.addEventListener("change", async () => {
        try {
          await refreshTimer(await callModule("timer", "set_glow", { on: box.checked }));
        } catch (e) {
          box.checked = !box.checked;
          handleError(e);
        }
      });
      row = el("label", { id: "timer-glow-row", className: "check-row q-check" }, box, el("span", {}, el("strong", { textContent: t("timer.glow") }), el("small", { textContent: t("timer.glow_hint") })));
      setup.after(row);
      setup.querySelector("[data-timer]").parentElement.before(el("p", { id: "timer-usual", className: "mini-label", textContent: t("timer.usual") }));
    }
    $("timer-glow").checked = s.glow;
    // Sans le module Lumières, il n'y a rien à faire briller.
    show(row, s.lights || s.glow);
    show($("timer-usual"), s.favorites.length > 0);
  }

  // ---------- lumières : éteindre dans 10 minutes ----------
  let offAt = 0;
  const clockLeft = () => Math.max(0, Math.ceil((offAt - Date.now()) / 1000));
  function lights(s) {
    const box = $("rgb-controls");
    if (!box || !s.ready || !s.later) return;
    let row = $("rgb-later");
    if (!row) {
      const again = async () => refreshRgb();
      const plan = button("rgb-off-in", phone ? "pill ghost wide" : "btn ghost", () => callModule("rgb", "off_in", { minutes: 10 }).then(again));
      const stop = button("rgb-off-stop", small, () => callModule("rgb", "off_in_cancel").then(() => toast(t("rgb.later_cancelled"))).then(again));
      const back = button("rgb-restore", phone ? "pill wide" : "btn", () => callModule("rgb", "restore").then(() => toast(t("rgb.restored"))).then(again));
      plan.textContent = t("rgb.off_in");
      stop.textContent = t("confirm.cancel");
      back.textContent = t("rgb.restore");
      row = el("div", { id: "rgb-later", className: "q-later" }, plan, el("p", { id: "rgb-off-wait", className: "q-wait", role: "status" }, el("span", { id: "rgb-off-left" }), stop), back);
      $("rgb-off").parentElement.after(row);
    }
    offAt = s.later.off_in == null ? 0 : Date.now() + s.later.off_in * 1000;
    window.kontrolTask?.("lights", offAt);
    show($("rgb-off-in"), !offAt && !s.later.can_restore);
    show($("rgb-off-wait"), offAt > 0);
    show($("rgb-restore"), s.later.can_restore);
    tick();
  }
  function tick() {
    if (!offAt || !$("rgb-off-left")) return;
    say($("rgb-off-left"), t("rgb.off_left", { time: duration(clockLeft()) }));
  }
  setInterval(() => {
    if (!offAt || document.hidden) return;
    tick();
    // C'est l'heure : on relit une fois, un peu après.
    if (Date.now() < offAt + 1500) return;
    offAt = 0;
    window.kontrolTask?.("lights", 0);
    if (modules.has("rgb")) refreshRgb().catch(quiet);
  }, 1000);

  // ---------- jeux masqués ----------
  let hiding = false;
  const hideGame = (id, on) => callModule("steam", "hide", { id, on }).then(refreshSteam);
  /** La liste vient d'être dessinée : `shown`, les jeux dans le même ordre. */
  function games(all, shown) {
    const list = $("steam-list");
    if (!list || !all.hidden) return;
    if (!$("steam-hide")) {
      const toggle = el("button", { id: "steam-hide", type: "button", className: link });
      toggle.addEventListener("click", () => {
        hiding = !hiding;
        toggle.setAttribute("aria-pressed", String(hiding));
        refreshSteam().catch(handleError);
      });
      const box = el("details", { id: "steam-hidden", className: phone ? "week-box" : "mb-options" }, el("summary"), el("p", { className: "detail", textContent: t("steam.hidden_hint") }), el("ul", { className: "q-hidden" }));
      $("steam-more").after(toggle, box);
    }
    if (!all.games.length) hiding = false;
    $("steam-hide").textContent = t(hiding ? "steam.hide_done" : "steam.hide");
    $("steam-hide").setAttribute("aria-pressed", String(hiding));
    show($("steam-hide"), all.games.length > 0);
    list.classList.toggle("hiding", hiding);
    if (hiding) {
      shown.forEach((g, i) => {
        // Le même bouton, mais il masque : il ne doit surtout pas lancer le jeu.
        const b = list.children[i].cloneNode(true);
        b.lastElementChild.textContent = t("steam.hide_one");
        b.setAttribute("aria-label", t("steam.hide_named", { name: g.name }));
        b.addEventListener("click", () =>
          press(b, async () => {
            await hideGame(gameId(g), true);
            undoable(t("steam.hidden_now", { name: g.name }), () => hideGame(gameId(g), false));
          }),
        );
        list.children[i].replaceWith(b);
      });
    }
    const box = $("steam-hidden");
    show(box, all.hidden.length > 0);
    box.querySelector("summary").textContent = t("steam.hidden", { n: all.hidden.length });
    box.querySelector("ul").replaceChildren(
      ...all.hidden.map((g) => {
        const back = el("button", { type: "button", className: small, textContent: t("steam.unhide") });
        back.setAttribute("aria-label", t("steam.unhide_named", { name: g.name }));
        back.addEventListener("click", () => press(back, () => hideGame(gameId(g), false)));
        return el("li", {}, el("span", { textContent: g.name }), back);
      }),
    );
  }

  // ---------- volumes d'avant ----------
  /** Le bouton, dans la table de mixage ou les profils de son. */
  function volumes(module, before, ready, again) {
    const id = `${module}-restore`;
    let b = $(id);
    if (!b) {
      if (!ready) return;
      b = button(id, `${phone ? "pill ghost wide" : "btn ghost small"} q-back`, async () => {
        await callModule(module, "restore");
        toast(t("mixer.restored"));
        await again();
      });
      b.textContent = t("mixer.restore");
      before.before(b);
    }
    show(b, ready);
  }

  // ---------- macros : essai à blanc ----------
  // Le nom d'une étape, le même que dans l'éditeur du PC.
  const NAMES = {
    "launcher.run": "launcher", "shortcuts.press": "shortcut", "mixer.set_volume": "volume", "mixer.set_mute": "app_mute", "mixer.set_output": "output", "sound-profiles.apply": "sound_profile",
    "game-mode.run": "game_mode", "keep-awake.on": "awake_on", "keep-awake.off": "awake_off", "displays.set": "displays", "stream.set_scene": "scene", "stream.toggle_record": "record",
    "stream.mark_moment": "moment", "stream.save_clip": "clip", "stream.set_muted": "stream_sound", "stream.set_visible": "stream_item", "media.play_pause": "play_pause", "media.next": "next",
    "media.mute": "mute_pc", "mic.set_mute": "mic", "timer.start": "timer", "steam.launch": "steam", "screen.off": "screen_off", "power.lock": "lock", "power.sleep": "sleep",
    "clipboard.open_link": "link", "message.show": "message", "rgb.color": "rgb_color", "rgb.off": "rgb_off", "rgb.release": "rgb_release",
  };
  const seconds = (ms) => (ms / 1000).toLocaleString(document.documentElement.lang);
  function stepName(x) {
    if (x.wait_ms != null) return t("macros.step_wait", { n: seconds(x.wait_ms) });
    const key = NAMES[`${x.module}.${x.action}`];
    return key ? t(`macros.k.${key}`) : t(x.name_key ?? "macros.unknown_step");
  }
  /** `detail(i)` : sur le PC, le réglage de l'étape. */
  function dryList(r, detail = () => null) {
    return el(
      "ol",
      { className: "q-steps" },
      ...r.steps.map((x, i) => {
        const more = detail(i);
        const li = el("li", {}, el("span", { textContent: stepName(x) }));
        if (more) li.append(el("span", { className: "q-detail" }, " : ", more));
        if (x.state !== "ok") li.append(el("small", { className: "warn-line", textContent: t(x.state === "off" ? "macros.dry.off" : "macros.dry.refused") }));
        return li;
      }),
    );
  }
  const dryBody = (r, detail) => el("div", {}, el("p", { className: "ok-line", textContent: t("macros.dry.nothing") }), dryList(r, detail), ...(r.wait_ms ? [el("p", { className: "detail", textContent: t("macros.dry.waits", { n: seconds(r.wait_ms) }) })] : []));

  let dry = false;
  function macros(s) {
    const list = $("macros-list");
    if (!list) return;
    if (!$("macros-dry")) {
      const b = el("button", { id: "macros-dry", type: "button", className: link, textContent: t("macros.dry") });
      b.addEventListener("click", () => {
        dry = !dry;
        paintDry();
      });
      $("macros-run").before(b, el("p", { id: "macros-dry-hint", className: "detail", role: "status", textContent: t("macros.dry.pick"), hidden: true }));
    }
    show($("macros-dry"), s.macros.length > 0 && !s.running);
    if (!s.macros.length || s.running) dry = false;
    paintDry();
  }
  function paintDry() {
    $("macros-dry").setAttribute("aria-pressed", String(dry));
    $("macros-dry").textContent = t(dry ? "confirm.cancel" : "macros.dry");
    show($("macros-dry-hint"), dry);
    $("macros-list").classList.toggle("dry", dry);
  }
  /** Un appui sur une macro : vrai si c'était pour l'essayer à blanc. */
  async function dryRun(m) {
    if (!dry) return false;
    const r = await callModule("macros", "get_dry_run", { id: m.id });
    dry = false;
    paintDry();
    Commun.ask({ title: t("macros.dry.title", { label: m.label }), content: dryBody(r), yes: t("macros.run_now") }).then((yes) => yes && runMacro(m).catch(handleError));
    return true;
  }

  return { timer, lights, games, volumes, macros, dryRun, stepName, dryBody, small };
})();
