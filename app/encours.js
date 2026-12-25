"use strict";
// Kontrol by Bounsia — « En cours », en haut de l'accueil : envoi ou réception
// d'un fichier, copie d'un clip, macro, minuteur, téléchargement Steam.
//
// Lu sur les cartes elles-mêmes : rien n'est demandé en boucle au PC, sauf
// pour suivre ce qui a été lancé depuis ce téléphone. Le minuteur, lui, se
// compte ici. Une ligne mène à sa carte ; rien en cours, rien d'affiché.
(() => {
  const FOLLOW_MS = 15_000;
  const STEAM_MS = 10 * 60_000; // après, l'avancée lue n'est plus vraie
  let timers = [];
  let timersMine = false;
  let timersAt = 0;
  let macro = null;
  let macroAt = 0;
  let clip = null;
  let clipMine = false;
  let clipAt = 0;
  let steam = [];
  let steamAt = 0;
  let lightsOff = 0; // l'heure où les lumières s'éteindront

  const left = (x) => Math.max(0, Math.ceil((x.end - Date.now()) / 1000));
  const width = (id) => parseFloat($(id).style.width) || 0;

  /** Les cartes donnent ici ce qu'elles viennent de lire. */
  window.kontrolTask = (kind, value) => {
    if (kind === "clip") {
      clip = value;
      clipAt = Date.now();
      if (!value) clipMine = false;
    }
    if (kind === "steam") {
      steam = (value ?? []).filter((g) => g.percent != null);
      steamAt = Date.now();
    }
    if (kind === "lights") lightsOff = value;
    if (kind === "timer") {
      timersAt = Date.now();
      timers = value.map((x) => ({ id: x.id ?? "seul", label: x.label, total: x.total_secs ?? 0, end: Date.now() + x.seconds_left * 1000 }));
      if (!timers.length) timersMine = false;
    }
  };
  window.kontrolMacroStatus = (s) => {
    macro = s.running;
    macroAt = Date.now();
  };

  function files() {
    // La liste est rangée du dernier au premier : l'envoi en cours est en bas.
    const rows = [...$("files-progress").querySelectorAll("li:not(.sent):not(.failed)")].reverse();
    if (!rows.length) return [];
    const fill = rows[0].querySelector(".bar > div").style.width;
    const more = rows.length > 1 ? ` · +${rows.length - 1}` : "";
    return [{ key: "send", card: "files", text: t("now.send", { name: rows[0].querySelector(".file-name > span:not(.file-thumb)").textContent }) + more, done: parseFloat(fill) || 0, percent: true }];
  }

  const LIST = [
    () => ($("stream-card").classList.contains("on-air") ? [{ key: "live", card: "x-stream", text: $("stream-state").textContent }] : []),
    () => ($("league-actions").hidden ? [] : [{ key: "league", card: "league", text: $("league-state").textContent }]),
    files,
    () => (receiving && currentOffer ? [{ key: "get", card: "files", text: t("now.receive", { name: currentOffer.name }), done: width("files-offer-fill"), percent: true }] : []),
    () => (clip ? [{ key: "clip", card: "x-clips", text: t(clip.state === "waiting" ? "now.clip_wait" : "now.clip"), done: clip.state === "waiting" ? undefined : null }] : []),
    () => (macro ? [{ key: "macro", card: "x-macros", text: t("macros.running", macro), done: macro.steps ? (100 * macro.step) / macro.steps : null }] : []),
    () => timers.filter((x) => left(x) > 0).map((x) => ({ key: `timer.${x.id}`, card: "x-timer", text: `${x.label || t("timer.title")} · ${duration(left(x))}`, done: x.total ? 100 - (100 * left(x)) / x.total : undefined })),
    () => (Date.now() - steamAt < STEAM_MS ? steam.map((g) => ({ key: `steam.${g.appid}`, card: "x-updates-pc", text: t("now.steam", { name: g.name, time: new Date(steamAt).toLocaleTimeString(document.documentElement.lang, { hour: "2-digit", minute: "2-digit" }) }), done: g.percent, percent: true })) : []),
    () => (lightsOff > Date.now() ? [{ key: "lights", card: "x-rgb", text: t("rgb.off_left", { time: duration(Math.ceil((lightsOff - Date.now()) / 1000)) }) }] : []),
    () => ($("awake-stop").hidden ? [] : [{ key: "awake", card: "x-keep-awake", text: $("awake-state").textContent }]),
  ];

  function go(card) {
    const node = $(card);
    window.kontrolTabsGo?.(node.dataset.tab);
    node.classList.remove("folded");
    if (card === "x-clips") $("clips-box").open = true;
    setTimeout(() => node.scrollIntoView({ block: "center" }), 50);
  }

  function row(x) {
    const b = el("button", { type: "button", className: "now-row" }, el("span", { className: "now-text" }), el("span", { className: "now-side" }), el("span", { className: "now-bar" }));
    b.addEventListener("click", () => go(x.card));
    return b;
  }
  // Rien ne change à l'écran si rien n'a changé : la ligne reste sous le doigt.
  const say = (node, text) => node.textContent !== text && (node.textContent = text);

  /** `quiet` : accueil en modification, ou mode simple. */
  window.kontrolNow = (quiet) => {
    const box = $("home-now");
    const list = quiet || !session ? [] : LIST.flatMap((read) => read()).filter((x) => x.text && !$(x.card).hidden);
    const keys = list.map((x) => x.key).join("|");
    if (box.dataset.keys !== keys) {
      box.dataset.keys = keys;
      const old = new Map([...box.children].map((n) => [n.dataset.key, n]));
      box.replaceChildren(...list.map((x) => old.get(x.key) ?? row(x)));
      list.forEach((x, i) => (box.children[i].dataset.key = x.key));
    }
    list.forEach((x, i) => {
      const [text, side, bar] = box.children[i].children;
      say(text, x.text);
      say(side, x.percent ? `${Math.round(x.done)} %` : "");
      // null : ça avance, sans dire où ça en est.
      const shape = x.done === undefined ? "none" : x.done === null ? "busy" : "part";
      if (bar.dataset.shape !== shape) bar.dataset.shape = shape;
      if (shape === "part") bar.style.setProperty("--done", `${Math.min(100, Math.round(x.done))}%`);
    });
    if (box.hidden !== !list.length) box.hidden = !list.length;
  };

  const readTimers = () => {
    timersAt = Date.now(); // même ratée, la prochaine attend son tour
    refreshTimer().catch(quiet);
  };
  setInterval(() => {
    if (!session || document.hidden || netDown) return;
    // Liaison coupée en route : la macro ou la copie est relue au retour.
    if (macro && Date.now() - macroAt > 5000) {
      macroAt = Date.now();
      refreshMacros().catch(quiet);
    }
    if (clip && Date.now() - clipAt > 20_000) {
      clipAt = Date.now();
      if (clipMine) window.kontrolClipsFollow?.();
      else clip = null; // pas lancée d'ici, et plus lue : on ne sait plus
    }
    if (!timers.length || cardOnPage("timer")) return;
    // Lancé d'ici : relu de temps en temps (le PC a pu l'arrêter ou l'allonger).
    // Arrivé au bout : relu une fois, pour savoir.
    if (Date.now() - timersAt > FOLLOW_MS && (timersMine || timers.some((x) => !left(x)))) readTimers();
  }, 1000);

  // Retour sur l'accueil : ce qu'on savait en cours est relu, une fois.
  let tab = "";
  new MutationObserver(() => {
    const now = document.body.dataset.tab ?? "";
    if (now === tab) return;
    tab = now;
    if (now === "home" && session && timers.length && modules.has("timer") && Date.now() - timersAt > 5000) readTimers();
  }).observe(document.body, { attributes: true, attributeFilter: ["data-tab"] });

  // Ce qui part de ce téléphone est suivi jusqu'au bout.
  const did = window.kontrolDid;
  window.kontrolDid = (module, action, args) => {
    did?.(module, action, args);
    if (module === "timer" && (action === "start" || action === "add")) timersMine = true;
    if (module === "stream" && action === "clip_make") {
      clipMine = true;
      window.kontrolClipsFollow?.();
    }
    // Depuis une tuile de l'accueil, personne d'autre ne la suivrait.
    if (module === "macros" && action === "run") setTimeout(() => session && !macro && refreshMacros().catch(quiet), 200);
  };
})();
