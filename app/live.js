"use strict";
// Kontrol by Bounsia — la régie du live. LE MÊME FICHIER sert au téléphone
// (apps/phone/live.js : l'écran Live) et au PC (apps/desktop/ui/live.js :
// la page Live et la mini-fenêtre). Un test vérifie que les deux copies
// sont identiques.
// Les noms des scènes, des sons et des éléments viennent du logiciel de
// stream : ils sont toujours posés en texte (textContent), jamais lus comme
// du balisage. Un autre test y veille.
// Outils pris à l'hôte : $, t, callModule, press, toast, handleError et
// modules. Facultatifs : window.confirmHere(kind) (PC), window.openGuide(id)
// et window.closeLive() (téléphone). Le téléphone lit Live.onAir() pour ne
// pas se verrouiller pendant le live.
// Trois mises en page : "phone" (l'écran Live), "page" (la page Live du PC)
// et "mini" (la mini-fenêtre, sans « Couper le live »).
// Règle n°1 : tant que la régie n'est pas montée, rien ne tourne ; montée,
// elle ne lit le PC que pendant que la page est regardée.

const Live = (() => {
  const POLL_MS = 2000;
  // « Couper le live » dans ces états, « Lancer le live » sinon.
  const ON_AIR = ["starting", "live", "reconnecting"];
  // À l'antenne pour de bon : la santé a un sens, un moment fort se note.
  const AIRING = ["live", "reconnecting"];
  const SOFTWARE = { streamlabs: "Streamlabs", obs: "OBS" };
  // Le détail du bandeau rouge, selon la raison donnée par le PC.
  const BAD_DETAIL = { "health.reconnecting": "health.reconnecting", "health.lost": "health.lost", "health.dropped": "health.dropped_bad" };
  // Les gestes qui permettent d'ouvrir le son : la souris dès l'appui, le doigt au clic.
  const WAKE = ["pointerdown", "click"];
  // La mini-fenêtre dit la santé en deux mots.
  const MINI_HEALTH = { "health.dropped": "live.mini.dropped", "health.cpu": "live.mini.cpu" };
  // « Préparer mon live » : un signe par état d'étape. Il ne se lit pas :
  // l'état est aussi dit en mots, pour les lecteurs d'écran.
  const PREP_SIGNS = { done: "✓", running: "…", failed: "✕", skipped: "–", pending: "·" };
  // Une note venue d'un autre module, redite avec les mots de la préparation.
  const PREP_NOTES = { "error.launcher.open_failed": "live_prep.note.open_failed" };
  // Icônes au trait (24 × 24), comme le reste de l'appli.
  const ICONS = {
    back: ["m15 18-6-6 6-6"],
    star: ["m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"],
    clip: ["M9 6a3 3 0 1 1-6 0a3 3 0 1 1 6 0", "M9 18a3 3 0 1 1-6 0a3 3 0 1 1 6 0", "M20 4 8.1 15.9M14.5 14.5 20 20M8.1 8.1 12 12"],
    mic: ["M9 6a3 3 0 0 1 6 0v5a3 3 0 0 1-6 0z", "M5 11a7 7 0 0 0 14 0M12 18v3"],
    sound: ["M11 5 6 9H3v6h3l5 4z", "M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"],
    eye: ["M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z", "M15 12a3 3 0 1 1-6 0a3 3 0 1 1 6 0"],
  };

  let root = null;
  let layout = "phone";
  let prefer = null; // mini-fenêtre : () => les identifiants des deux sons choisis
  let mounts = 0; // change à chaque montage : un appel parti avant n'écrit plus rien
  let ui = null; // les éléments de la régie
  let state = null; // la dernière lecture de stream/status
  let level = null; // le dernier niveau de santé connu : on ne bipe qu'au passage à « bad »
  let alertSound = false; // prefs.alert_sound, gardé quand le logiciel ne répond plus
  let liveClock = null;
  let recClock = null;
  let timer = null;
  let ticker = null;
  let reading = false;
  let again = false;
  let seq = 0; // change à chaque appui : une lecture partie avant ne compte pas
  let busy = 0;
  let audio = null;
  let moments = null; // page du PC : la liste des moments forts affichée
  let momentsCount = null; // et le nombre que le PC annonçait quand elle a été lue
  let prepState = null; // la dernière lecture de live-prep/status, tant que le live n'a pas commencé
  const shapes = new WeakMap(); // liste → les noms qu'elle montre
  const prepShapes = new WeakMap(); // liste « Préparer mon live » → la préparation qu'elle montre

  // ---------- outils ----------
  function el(tag, props = {}, ...children) {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...children);
    return node;
  }

  function icon(name) {
    const NS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    for (const d of ICONS[name]) {
      const path = document.createElementNS(NS, "path");
      path.setAttribute("d", d);
      svg.append(path);
    }
    return svg;
  }

  /** N'écrit que ce qui change : rien ne clignote, rien n'est relu à voix haute pour rien. */
  function setText(node, text) {
    if (node.textContent !== text) node.textContent = text;
  }

  const isTrue = (node, attr) => node.getAttribute(attr) === "true";
  const num = (n, digits = 0) => Number(n).toLocaleString(document.documentElement.lang, { maximumFractionDigits: digits });
  // Le téléphone range la clé du texte dans messageKey, le PC dans message_key.
  const keyOf = (e) => e?.messageKey ?? e?.message_key ?? "error.generic";
  // Pas prêt, ou prêt mais hors ligne : la préparation compte (sauf dans la mini-fenêtre).
  const wantsPrep = (s) => layout !== "mini" && modules.has("live-prep") && (s?.ready !== true || s.live === "offline");
  // Une préparation avance encore : ni prête, ni arrêtée faute de logiciel.
  const prepRunning = (p) => !!p?.run && !p.run.ready && !p.run.steps?.some((x) => x.id === "wait_software" && x.state === "failed");

  /** La couleur du bouton du live : gris hors ligne, rouge en direct, orange si la connexion faiblit. */
  function airTone(s) {
    if (s?.ready === false || !ON_AIR.includes(s?.live)) return "off";
    return s.live === "reconnecting" || ["warn", "bad"].includes(s.health?.level) ? "weak" : "live";
  }

  /** 5025 → « 1:23:45 », 2465 → « 0:41:05 » : toujours h:mm:ss. */
  function hms(secs) {
    const n = Math.max(0, Math.floor(Number(secs) || 0));
    const two = (v) => String(v).padStart(2, "0");
    return `${Math.floor(n / 3600)}:${two(Math.floor((n % 3600) / 60))}:${two(n % 60)}`;
  }

  /** Les moments forts, une ligne chacun, prêts à coller pour le montage :
   *  « 1:23:40 Moment fort (enregistrement 0:41:05) ». */
  function momentsText(list) {
    const line = (m) => {
      const what = t(m.kind === "clip" ? "live.clip_saved" : "live.moment");
      const rec = m.rec_secs == null ? "" : ` (${t("live.in_recording", { time: hms(m.rec_secs) })})`;
      return m.live_secs == null ? `${what}${rec}` : `${hms(m.live_secs)} ${what}${rec}`;
    };
    // Les temps repartent de zéro à chaque live : quand la liste en couvre
    // plusieurs, chacun commence par sa date. Un live se reconnaît à son
    // heure de début (à deux minutes près).
    const lives = [];
    for (const m of list ?? []) {
      const start = m.at - (m.live_secs ?? m.rec_secs ?? 0);
      const last = lives[lives.length - 1];
      if (last && Math.abs(start - last.start) <= 120) last.moments.push(m);
      else lives.push({ start, moments: [m] });
    }
    if (lives.length < 2) return (list ?? []).map(line).join("\n");
    const date = new Intl.DateTimeFormat(document.documentElement.lang, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
    return lives.map((l) => [t("live.page.copy_live", { date: date.format(l.start * 1000) }), ...l.moments.map(line)].join("\n")).join("\n\n");
  }

  /** Le texte d'une note d'étape ; une clé inconnue devient le message générique. */
  function prepNote(key) {
    const k = PREP_NOTES[key] ?? key;
    const text = t(k);
    return text === k ? t("error.generic") : text;
  }

  /** « Préparer mon live » dans `container` : une ligne par étape (son signe,
   *  son nom, sa note), puis les avertissements. Vide et caché tant
   *  qu'aucune préparation n'a été lancée. Ne redessine que ce qui a changé. */
  function renderPrep(container, snapshot) {
    if (!container) return;
    const run = snapshot?.run ?? null;
    const shape = JSON.stringify(run);
    if (prepShapes.get(container) === shape) return;
    prepShapes.set(container, shape);
    container.hidden = !run;
    if (!run) return container.replaceChildren();
    const steps = (run.steps ?? []).map((s) => {
      const sign = el("span", { className: "prep-sign", textContent: PREP_SIGNS[s.state] ?? PREP_SIGNS.pending });
      sign.setAttribute("aria-hidden", "true");
      const name = el("span", { className: "prep-name" }, el("span", { className: "sr-only", textContent: `${t(`live_prep.state.${s.state}`)} ` }), t(`live_prep.step.${s.id}`));
      const body = el("span", { className: "prep-text" }, name);
      if (s.note) body.append(el("span", { className: "prep-note", textContent: prepNote(s.note) }));
      const li = el("li", { className: "prep-step" }, sign, body);
      li.dataset.state = s.state;
      return li;
    });
    const parts = [el("ol", { className: "prep-list" }, ...steps)];
    const warnings = (run.warnings ?? []).map((w) => el("li", { textContent: t(w) }));
    if (warnings.length) parts.push(el("ul", { className: "prep-warnings" }, ...warnings));
    container.replaceChildren(...parts);
  }

  /** Le chrono avance tout seul entre deux lectures. Il ne se recale que s'il
   *  s'écarte de plus de 2 s : il ne recule pas d'une seconde à chaque lecture. */
  function anchor(old, secs, key) {
    if (secs == null) return null;
    const at = performance.now() - secs * 1000;
    return old && old.key === key && Math.abs(old.at - at) < 2000 ? old : { key, at };
  }
  const since = (clock) => (performance.now() - clock.at) / 1000;

  /** Les deux sons de la mini-fenêtre : ceux choisis dans les réglages, puis
   *  le micro, puis le premier autre son. */
  function pickTwo(list, ids) {
    const out = [];
    const add = (x) => {
      if (x && out.length < 2 && !out.includes(x)) out.push(x);
    };
    for (const id of ids) add(list.find((x) => x.id === id));
    add(list.find((x) => x.mic && !out.includes(x)));
    add(list.find((x) => !x.mic && !out.includes(x)));
    for (const x of list) add(x);
    return out;
  }

  // ---------- les morceaux communs ----------
  function alarmBox(withDetail) {
    const alarmText = withDetail ? el("span") : null;
    const alarm = el("div", { className: "lv-alarm", hidden: true }, el("strong", { textContent: t("health.bad") }));
    if (alarmText) alarm.append(alarmText);
    alarm.setAttribute("role", "alert");
    return { alarm, alarmText };
  }

  function heroParts() {
    const air = el("p", { className: "lv-air" });
    air.setAttribute("aria-live", "polite");
    const clock = el("p", { className: "lv-clock", hidden: true });
    clock.setAttribute("role", "timer");
    const healthText = el("span");
    const health = el("p", { className: "lv-health", hidden: true }, el("span", { className: "lv-dot" }), healthText);
    const note = el("p", { className: "lv-note", hidden: true });
    return { air, clock, health, healthText, note };
  }

  function button(className, onClick, ...children) {
    const b = el("button", { type: "button", className }, ...children);
    b.addEventListener("click", () => onClick(b));
    return b;
  }

  const toggleButton = (className) => Object.assign(button(className, toggleLive), { hidden: true });
  const prepButton = (className) => Object.assign(button(className, runPrep), { hidden: true, textContent: t("live.prep") });
  const momentButton = (className) => button(className, markMoment, icon("star"), el("span", { textContent: t("live.moment") }));
  const clipButton = (className) => button(className, saveClip, icon("clip"), el("span", { textContent: t("live.clip") }));

  function group(className, labelKey) {
    const box = el("div", { className });
    box.setAttribute("role", "group");
    box.setAttribute("aria-label", t(labelKey));
    return box;
  }

  // ---------- l'écran Live du téléphone ----------
  function buildPhone() {
    const bar = el("div", { className: "lv-bar" });
    if (typeof window.closeLive === "function") {
      const back = button("icon-btn lv-back", () => window.closeLive(), icon("back"));
      back.setAttribute("aria-label", t("live.back"));
      bar.append(back);
    }
    const toggle = toggleButton("pill small lv-toggle");
    bar.append(el("h2", { className: "lv-title", textContent: t("live.title") }), toggle);

    const { alarm, alarmText } = alarmBox(true);
    const h = heroParts();
    const hero = el("div", { className: "lv-hero" }, h.air, h.clock, h.health, h.note);
    const hide = el("div", { className: "stream-hide", hidden: true });
    const drops = el("div", { className: "lv-drops", hidden: true });
    const prep = prepButton("pill wide lv-prep");
    const prepSteps = el("div", { className: "lv-prep-steps", hidden: true });

    const scenesTitle = el("h3", { className: "section-title", textContent: t("live.scenes") });
    const scenes = group("lv-scenes", "live.scenes");
    const soundTitle = el("h3", { className: "section-title", textContent: t("live.sound_screen") });
    const sounds = group("lv-toggles", "live.sounds");
    const items = group("lv-toggles", "live.items");
    const body = el("div", { className: "lv-body" }, alarm, hero, hide, drops, prep, prepSteps, scenesTitle, scenes, soundTitle, sounds, items);

    const clip = clipButton("lv-side lv-clip");
    const moment = momentButton("lv-shutter");
    const recLabel = el("span", { textContent: t("live.rec") });
    const rec = button("lv-side lv-rec", toggleRec, el("span", { className: "lv-recdot" }), recLabel);
    // Un nom fixe, l'état dans aria-pressed : le lecteur d'écran dit « Enregistrer, activé ».
    rec.setAttribute("aria-label", t("stream.rec_start"));
    const dock = el("div", { className: "lv-dock", hidden: true }, clip, moment, rec);

    return {
      node: el("div", { className: "lv lv-phone" }, bar, body, dock),
      parts: { toggle, alarm, alarmText, hero, ...h, hide, drops, prep, prepSteps, scenes, sounds, items, soundTitle, dock, clip, moment, rec, recLabel, scenesWrap: [scenesTitle, scenes], soundsWrap: [sounds], itemsWrap: [items] },
    };
  }

  // ---------- la page Live du PC ----------
  function card(titleKey, ...children) {
    return el("section", { className: "card" }, el("h2", { textContent: t(titleKey) }), ...children);
  }

  function buildPage() {
    const { alarm, alarmText } = alarmBox(true);
    const h = heroParts();
    // Le bloc d'état : EN LIVE et le chrono, la santé en détail, puis les deux gros boutons.
    const stats = el("dl", { className: "lv-stats", hidden: true });
    const stat = (key) => {
      const value = el("dd", { textContent: "—" });
      stats.append(el("div", {}, el("dt", { textContent: t(key) }), value));
      return value;
    };
    const kbps = stat("live.page.bitrate");
    const dropped = stat("live.page.dropped");
    const cpu = stat("live.page.cpu");
    const recTime = stat("live.page.recording");
    const toggle = toggleButton("btn lv-toggle");
    const rec = Object.assign(button("btn ghost lv-rec", toggleRec), { hidden: true });
    const hide = el("div", { className: "stream-hide", hidden: true });
    const drops = el("div", { className: "lv-drops", hidden: true });
    const prep = prepButton("btn lv-prep");
    const prepSteps = el("div", { className: "lv-prep-steps", hidden: true });
    const hero = el(
      "section",
      { className: "card lv-hero", id: "lv-hero" },
      el("div", { className: "lv-time" }, h.air, h.clock),
      el("div", { className: "lv-state" }, h.health, stats),
      el("div", { className: "lv-actions" }, toggle, rec),
      h.note,
      hide,
      drops,
      prep,
      prepSteps,
    );

    const scenes = group("lv-scenes", "live.scenes");
    const scenesCard = Object.assign(card("live.scenes", scenes), { id: "lv-scenes-card" });
    const sounds = group("lv-mixer", "live.sounds");
    const soundCard = Object.assign(card("live.page.sound", sounds), { id: "lv-sound-card" });
    const items = group("lv-switches", "live.items");
    const itemsCard = Object.assign(card("live.items", items), { id: "lv-items-card" });

    const moment = Object.assign(momentButton("btn small lv-moment"), { hidden: true });
    const clip = Object.assign(clipButton("btn ghost small lv-clip"), { hidden: true });
    const list = el("ol", { className: "lv-moments", hidden: true });
    const empty = el("p", { className: "detail lv-empty", hidden: true, textContent: t("live.page.no_moments") });
    const copy = Object.assign(button("btn ghost small", copyMoments), { disabled: true, textContent: t("live.page.copy") });
    const clear = Object.assign(button("btn ghost small", clearMoments), { disabled: true, textContent: t("live.page.clear") });
    const momentsCard = el(
      "section",
      { className: "card lv-moments-card", id: "lv-moments-card" },
      el("div", { className: "lv-card-head" }, el("h2", { textContent: t("live.page.moments") }), el("div", { className: "lv-moment-btns" }, clip, moment)),
      list,
      empty,
      el("div", { className: "row" }, copy, clear),
      el("p", { className: "detail small", textContent: t("live.page.kept") }),
    );

    return {
      node: el("div", { className: "lv lv-page" }, alarm, el("div", { className: "lv-grid" }, hero, scenesCard, soundCard, itemsCard, momentsCard)),
      parts: {
        toggle, alarm, alarmText, hero, ...h, hide, drops, prep, prepSteps, scenes, sounds, items, clip, moment, rec, recTime,
        stats, kbps, dropped, cpu, list, empty, copy, clear,
        scenesWrap: [scenesCard], soundsWrap: [soundCard], itemsWrap: [itemsCard],
      },
    };
  }

  // ---------- la mini-fenêtre du PC ----------
  function buildMini() {
    const { alarm } = alarmBox(false);
    const h = heroParts();
    const hero = el("div", { className: "lv-hero" }, el("div", { className: "lv-time" }, h.air, h.clock), h.health);
    const scenes = group("lv-scenes", "live.scenes");
    const sounds = group("lv-toggles", "live.sounds");
    const moment = Object.assign(momentButton("btn lv-moment"), { hidden: true });
    return {
      node: el("div", { className: "lv lv-mini" }, alarm, hero, h.note, scenes, el("div", { className: "lv-row" }, sounds, moment)),
      parts: { alarm, alarmText: null, hero, ...h, scenes, sounds, moment, scenesWrap: [scenes], soundsWrap: [sounds], itemsWrap: [] },
    };
  }

  function build() {
    const { node, parts } = layout === "page" ? buildPage() : layout === "mini" ? buildMini() : buildPhone();
    root.replaceChildren(node);
    ui = parts;
  }

  // ---------- les listes ----------
  // ---------- les scènes en petites images ----------
  let shots = {};
  let shotStamp = 0;
  let shotShown = 0; // changé une fois les images arrivées
  /** Relit les images seulement quand le PC en a de nouvelles. */
  async function readShots(stamp = 0) {
    if (stamp === shotStamp) return false;
    shotStamp = stamp;
    shots = stamp ? ((await callModule("stream", "scene_shots").catch(() => ((shotStamp = 0), {}))).shots ?? {}) : {};
    shotShown++;
    return true;
  }
  /** Le nom, et l'image de la scène si on en a une. Le nom vient du logiciel : posé en texte. */
  function paintScene(b, x) {
    const src = layout === "mini" && ui ? "" : (shots[x.id] ?? "");
    if (b.dataset.shot === String(shotShown) && b.dataset.name === x.name) return;
    b.dataset.shot = String(shotShown);
    b.dataset.name = x.name;
    b.classList.toggle("has-shot", Boolean(src));
    b.replaceChildren(...(src ? [el("img", { src, alt: "" })] : []), el("span", { textContent: x.name }));
  }

  function sceneTile(x) {
    const b = button("lv-scene", pickScene);
    paintScene(b, x);
    b.dataset.id = x.id;
    // La mini-fenêtre coupe les noms longs : le nom entier au survol.
    if (layout === "mini") b.title = x.name;
    return b;
  }

  function switchButton(x, iconName, onClick) {
    const name = el("span", { className: "lv-name", textContent: x.name });
    // Sur la page du PC, un interrupteur comme ceux des réglages ; ailleurs, une icône.
    const look = layout === "page" ? [name, el("span", { className: "lv-sw" })] : [el("span", { className: "lv-ic" }, icon(iconName)), name];
    const b = button("lv-tg", onClick, ...look);
    b.setAttribute("role", "switch");
    b.dataset.id = x.id;
    if (layout === "mini") b.title = x.name;
    return b;
  }
  const soundSwitch = (x) => switchButton(x, x.mic ? "mic" : "sound", flipSound);
  // Double sortie de Streamlabs (Twitch + TikTok) : chaque source existe
  // pour l'écran horizontal et pour l'écran vertical.
  const itemSwitch = (x) => switchButton(x.vertical ? { ...x, name: t("live.item_vertical", { name: x.name }) } : x, "eye", flipItem);

  /** Une ligne de la table de mixage : le nom, le volume, couper. */
  function mixerRow(x) {
    const volume = el("input", { type: "range", min: "0", max: "100", step: "1", className: "lv-volume" });
    volume.setAttribute("aria-label", t("live.page.volume", { name: x.name }));
    // Tenu à la souris : les lectures du PC ne le font pas sauter.
    volume.addEventListener("pointerdown", () => {
      volume.dataset.held = "true";
      window.addEventListener("pointerup", () => setTimeout(() => delete volume.dataset.held), { once: true });
    });
    volume.addEventListener("change", () => setVolume(volume));
    const mute = button("lv-mute", flipMute, icon(x.mic ? "mic" : "sound"));
    mute.setAttribute("aria-label", t("live.page.mute", { name: x.name }));
    const row = el("div", { className: "lv-mix" }, el("span", { className: "lv-name", textContent: x.name }), volume, mute);
    row.dataset.id = x.id;
    return row;
  }

  function updateMixerRow(row, x) {
    const [, volume, mute] = row.children;
    if (!volume.dataset.held) volume.value = String(Math.round((x.volume ?? 0) * 100));
    volume.setAttribute("aria-valuetext", t("live.page.percent", { n: volume.value }));
    mute.setAttribute("aria-pressed", String(!!x.muted));
    row.classList.toggle("is-muted", !!x.muted);
  }

  /** Une liste n'est refaite que si ses noms ont changé, et jamais pendant
   *  qu'un de ses boutons a le focus ; l'état de chaque bouton suit chaque lecture. */
  function syncList(box, list, shapeOf, make, update) {
    const shape = JSON.stringify(list.map(shapeOf));
    if (shapes.get(box) !== shape && !box.contains(document.activeElement)) {
      box.replaceChildren(...list.map(make));
      shapes.set(box, shape);
    }
    const byId = new Map(list.map((x) => [x.id, x]));
    for (const node of box.children) {
      const x = byId.get(node.dataset.id);
      if (x) update(node, x);
    }
  }

  // ---------- le rendu ----------
  function render() {
    if (!ui || !state) return;
    const s = state;
    const ready = s.ready === true;
    const onAir = ready && ON_AIR.includes(s.live);

    if (ui.toggle) {
      ui.toggle.hidden = !ready;
      setText(ui.toggle, t(onAir ? "stream.stop" : "stream.start"));
      ui.toggle.classList.toggle("is-stop", onAir);
      ui.toggle.dataset.air = airTone(s);
    }

    const bad = s.health?.level === "bad";
    ui.alarm.hidden = !bad;
    if (bad && ui.alarmText) setText(ui.alarmText, t(BAD_DETAIL[s.health.reason_key] ?? "health.lost"));

    renderHero(s, ready, onAir);
    // Pas dans la mini-fenêtre : ces deux morceaux n'y sont pas.
    if (ui.hide) KontrolCacher.paint(ui.hide, s, act);
    if (ui.drops) KontrolPertes.paint(ui.drops, s);
    const prep = wantsPrep(s) ? prepState : null;
    if (ui.prep) {
      // Pas prêt : « Préparer mon live » en grand ; prêt mais hors ligne : plus
      // discret. Pendant une préparation, la liste parle d'elle-même (comme la carte).
      ui.prep.hidden = !(modules.has("live-prep") && (!ready || s.live === "offline")) || prepRunning(prep);
      ui.prep.classList.toggle("ghost", ready);
    }
    // La même liste que la carte « Préparer mon live », dès qu'une préparation existe.
    if (ui.prepSteps) renderPrep(ui.prepSteps, prep);
    renderLists(s, ready);
    renderActions(s, ready);
    if (layout === "page") renderStats(s, ready);
    tick();
  }

  function healthText(h) {
    if (layout === "mini") return t(h.level === "ok" ? "live.mini.ok" : (MINI_HEALTH[h.reason_key] ?? "live.mini.dropped"));
    const parts = [t(h.level === "ok" ? "health.ok" : h.level === "bad" ? "health.bad" : (h.reason_key ?? "health.dropped"))];
    // La page du PC détaille les chiffres juste à côté, dans des cases.
    if (layout === "page") return parts[0];
    if (h.bitrate_kbps != null) parts.push(t("live.kbps", { n: num(h.bitrate_kbps) }));
    parts.push(t("live.dropped", { n: num(h.dropped_pct ?? 0, 1) }));
    if (h.reason_key === "health.cpu") parts.push(t("live.cpu", { n: num(h.cpu) }));
    return parts.join(" · ");
  }

  function renderHero(s, ready, onAir) {
    ui.hero.classList.toggle("on-air", onAir);
    ui.hero.classList.toggle("is-ready", ready);
    ui.air.hidden = !ready;
    ui.air.classList.toggle("is-live", ready && s.live === "live");
    if (ready) setText(ui.air, t(s.live === "live" ? "live.on_air" : `stream.state_${s.live ?? "offline"}`));
    ui.clock.hidden = !liveClock;
    const h = s.health;
    const airing = ready && AIRING.includes(s.live) && !!h;
    // Dans la mini-fenêtre, le bandeau rouge dit déjà que ça décroche.
    ui.health.hidden = !airing || (layout === "mini" && h.level === "bad");
    if (airing) {
      ui.health.dataset.level = h.level;
      setText(ui.healthText, healthText(h));
    }
    const noteKey = !ready ? (s.message_key ?? "error.stream.unreachable") : s.live === "offline" ? "live.ready_offline" : null;
    ui.note.hidden = !noteKey;
    if (noteKey) setText(ui.note, t(noteKey, { software: SOFTWARE[s.software] ?? s.software ?? "" }));
  }

  /** La page du PC : débit, images perdues, processeur et enregistrement. */
  function renderStats(s, ready) {
    ui.stats.hidden = !ready;
    if (!ready) return;
    const h = s.health ?? {};
    const airing = AIRING.includes(s.live);
    setText(ui.kbps, airing && h.bitrate_kbps != null ? t("live.kbps", { n: num(h.bitrate_kbps) }) : "—");
    setText(ui.dropped, airing ? t("live.page.percent", { n: num(h.dropped_pct ?? 0, 1) }) : "—");
    setText(ui.cpu, h.cpu != null ? t("live.page.percent", { n: num(h.cpu) }) : "—");
    // La case en cause se voit : celle que la santé désigne.
    const flagged = h.level !== "ok" ? h.reason_key : null;
    ui.dropped.parentNode.classList.toggle("is-warn", airing && flagged === "health.dropped");
    ui.cpu.parentNode.classList.toggle("is-warn", flagged === "health.cpu");
    if (s.recording !== true) setText(ui.recTime, "—");
  }

  function renderLists(s, ready) {
    const scenes = ready ? (s.scenes ?? []) : [];
    const all = ready ? (s.sounds ?? []) : [];
    const sounds = layout === "mini" ? pickTwo(all, prefer?.() ?? []) : all;
    const items = ready && ui.items ? (s.items ?? []) : [];
    for (const node of ui.scenesWrap) node.hidden = !scenes.length;
    for (const node of ui.soundsWrap) node.hidden = !sounds.length;
    for (const node of ui.itemsWrap) node.hidden = !items.length;
    if (ui.soundTitle) ui.soundTitle.hidden = !sounds.length && !items.length;
    if (!ready) return;
    syncList(ui.scenes, scenes, (x) => [x.id, x.name], sceneTile, (b, x) => (paintScene(b, x), b.setAttribute("aria-pressed", String(x.id === s.scene))));
    if (layout !== "mini") readShots(s.shots).then((fresh) => fresh && ui && renderLists(s, ready));
    if (layout === "page") syncList(ui.sounds, sounds, (x) => [x.id, x.name, !!x.mic], mixerRow, updateMixerRow);
    else syncList(ui.sounds, sounds, (x) => [x.id, x.name, !!x.mic], soundSwitch, (b, x) => b.setAttribute("aria-checked", String(!x.muted)));
    if (ui.items) syncList(ui.items, items, (x) => [x.id, x.name, !!x.vertical], itemSwitch, (b, x) => b.setAttribute("aria-checked", String(!!x.visible)));
  }

  function renderActions(s, ready) {
    if (ui.dock) ui.dock.hidden = !ready;
    // Pas prêt : rien sur quoi agir. La page garde ses moments forts, sans les boutons.
    for (const b of [ui.clip, ui.moment, layout === "page" ? ui.rec : null]) if (b && !ui.dock) b.hidden = !ready;
    if (!ready) return;
    // Grisés mais toujours touchables : l'appui dit pourquoi ça ne marche pas.
    if (ui.clip) ui.clip.setAttribute("aria-disabled", String(s.clip === "off"));
    ui.moment.setAttribute("aria-disabled", String(!(AIRING.includes(s.live) || s.recording === true)));
    if (!ui.rec) return;
    if (layout === "page") {
      setText(ui.rec, t(s.recording === true ? "stream.rec_stop" : "stream.rec_start"));
      return;
    }
    ui.rec.setAttribute("aria-pressed", String(s.recording === true));
    if (s.recording !== true) setText(ui.recLabel, t("live.rec"));
  }

  /** Chaque seconde : le chrono du live et celui de l'enregistrement. */
  function tick() {
    if (!ui || state?.ready !== true) return;
    if (liveClock) setText(ui.clock, hms(since(liveClock)));
    if (state.recording !== true) return;
    const rec = recClock ? hms(since(recClock)) : null;
    if (ui.recLabel) setText(ui.recLabel, rec ?? t("live.rec"));
    if (ui.recTime) setText(ui.recTime, rec ?? "—");
  }

  function apply(next) {
    state = next;
    const ready = next.ready === true;
    liveClock = ready ? anchor(liveClock, next.live_secs, next.live_since) : null;
    recClock = ready && next.recording === true ? anchor(recClock, next.rec_secs, "rec") : null;
    if (next.prefs) alertSound = next.prefs.alert_sound === true;
    if (alertSound) wakeAudio();
    const now = next.health?.level;
    if (now) {
      if (now === "bad" && level && level !== "bad" && alertSound) beep();
      level = now;
    }
    render();
    // Page du PC : la liste des moments forts est relue quand leur nombre change.
    if (layout === "page" && ready && typeof next.moments === "number" && next.moments !== momentsCount) loadMoments();
  }

  // ---------- les moments forts (page du PC) ----------
  async function loadMoments() {
    const v = mounts;
    let list;
    try {
      list = (await callModule("stream", "moments"))?.moments ?? [];
    } catch (e) {
      handleError(e, { quiet: true });
      return;
    }
    if (v !== mounts) return;
    moments = list;
    momentsCount = state?.ready === true ? state.moments : list.length;
    // Le plus récent en haut ; la copie, elle, suit l'ordre du live.
    const when = new Intl.DateTimeFormat(document.documentElement.lang, { weekday: "short", hour: "2-digit", minute: "2-digit" });
    ui.list.replaceChildren(
      ...[...list].reverse().map((m) => {
        const what = t(m.kind === "clip" ? "live.clip_saved" : "live.moment");
        const rec = m.rec_secs == null ? "" : ` · ${t("live.in_recording", { time: hms(m.rec_secs) })}`;
        return el(
          "li",
          {},
          el("b", { textContent: m.live_secs == null ? "—" : hms(m.live_secs) }),
          el("span", { textContent: `${what}${rec}` }),
          el("span", { className: "lv-at", textContent: when.format(new Date(m.at * 1000)) }),
        );
      }),
    );
    ui.list.hidden = !list.length;
    ui.empty.hidden = list.length > 0;
    ui.copy.disabled = ui.clear.disabled = !list.length;
  }

  async function copyMoments() {
    if (!moments?.length) return;
    try {
      await navigator.clipboard.writeText(momentsText(moments));
      toast(t("live.page.copied"));
    } catch {
      toast(t("live.page.copy_failed"), { error: true });
    }
  }

  function clearMoments(button) {
    act(button, async () => {
      if (typeof window.confirmHere === "function" && !(await window.confirmHere("clear_moments"))) return;
      await callModule("stream", "clear_moments");
      await loadMoments();
    });
  }

  // ---------- le son d'alerte ----------
  /** Le navigateur n'ouvre le son qu'après un geste : au premier appui (ou
   *  clic, celui que l'iPhone compte), ou tout de suite si la page en a déjà
   *  reçu un (l'appui qui a ouvert la régie). */
  function wakeAudio() {
    if (audio) {
      if (audio.state !== "running") Promise.resolve(audio.resume?.()).catch(() => {});
      return;
    }
    const Ctx = window.AudioContext ?? window.webkitAudioContext;
    if (!alertSound || !Ctx) return;
    try {
      audio = new Ctx();
      Promise.resolve(audio.resume?.()).catch(() => {});
    } catch {
      audio = null;
    }
  }

  /** Deux bips courts : le live décroche. */
  function beep() {
    if (!audio || audio.state === "closed") return;
    const start = audio.currentTime + 0.05;
    for (const at of [start, start + 0.3]) {
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.frequency.value = 880;
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(0.3, at + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.18);
      osc.connect(gain);
      gain.connect(audio.destination);
      osc.start(at);
      osc.stop(at + 0.2);
    }
  }

  // ---------- les appuis ----------
  /** Un appui : retour visuel tout de suite, l'appel, puis l'état réel relu. */
  async function act(target, work) {
    const v = mounts;
    seq++;
    busy++;
    try {
      // Un curseur reste utilisable pendant l'appel : le désactiver lui ôterait le focus.
      if (target.type === "range") await work().catch((e) => handleError(e));
      else await press(target, work);
    } finally {
      if (v === mounts) {
        busy--;
        seq++;
        refresh();
      }
    }
  }

  function toggleLive(button) {
    // Le bouton dit ce qu'il veut ; le PC relit l'état avant d'agir et ne
    // coupe jamais un live qu'on voulait lancer (ni l'inverse).
    const want = ON_AIR.includes(state?.live) ? "stop" : "start";
    act(button, async () => {
      if (typeof window.confirmHere === "function" && !(await window.confirmHere(`toggle_stream.${want}`))) return;
      // Sur le téléphone, le PC demande Face ID (callModule s'en charge).
      const r = await callModule("stream", "toggle_stream", { want });
      if (r?.done === false) return toast(t("live.toggle_unchanged"));
      if (state?.ready) {
        state.live = want === "stop" ? "ending" : "starting";
        render();
      }
    });
  }

  function toggleRec(button) {
    act(button, async () => {
      await callModule("stream", "toggle_record");
      if (state?.ready) {
        state.recording = state.recording !== true;
        recClock = state.recording ? anchor(null, 0, "rec") : null;
        render();
      }
    });
  }

  function pickScene(button) {
    if (isTrue(button, "aria-pressed")) return;
    act(button, async () => {
      for (const b of button.parentNode.children) b.setAttribute("aria-pressed", String(b === button));
      await callModule("stream", "set_scene", { id: button.dataset.id });
    });
  }

  function flipSound(button) {
    const on = isTrue(button, "aria-checked");
    act(button, async () => {
      button.setAttribute("aria-checked", String(!on));
      await callModule("stream", "set_muted", { id: button.dataset.id, muted: on });
    });
  }

  function flipMute(button) {
    const row = button.closest(".lv-mix");
    const muted = isTrue(button, "aria-pressed");
    act(button, async () => {
      button.setAttribute("aria-pressed", String(!muted));
      row.classList.toggle("is-muted", !muted);
      await callModule("stream", "set_muted", { id: row.dataset.id, muted: !muted });
    });
  }

  function setVolume(input) {
    const id = input.closest(".lv-mix").dataset.id;
    act(input, () => callModule("stream", "set_volume", { id, volume: Number(input.value) / 100 }));
  }

  function flipItem(button) {
    const on = isTrue(button, "aria-checked");
    act(button, async () => {
      button.setAttribute("aria-checked", String(!on));
      await callModule("stream", "set_visible", { id: button.dataset.id, visible: !on });
    });
  }

  function saveClip(button) {
    if (isTrue(button, "aria-disabled")) return clipHelp();
    act(button, async () => {
      try {
        const r = await callModule("stream", "save_clip");
        toast(t(r?.saved ? "live.clip_saved" : "live.clip_starting"));
      } catch (e) {
        if (e?.code !== "stream.clip_off") throw e;
        clipHelp();
      }
    });
  }

  /** Le clip n'est pas activé : le message, et la fiche qui dit où l'activer. */
  function clipHelp() {
    const guide = typeof window.openGuide === "function" ? { label: t("live.clip_help"), run: () => window.openGuide("clip") } : null;
    toast(t("error.stream.clip_off"), { error: true, action: guide, duration: 8000 });
  }

  function markMoment(button) {
    if (isTrue(button, "aria-disabled")) return toast(t("error.stream.no_moment"), { error: true });
    act(button, async () => {
      const r = await callModule("stream", "mark_moment");
      // null : un moment existait déjà à cette seconde (double appui).
      const m = r?.moment;
      const secs = m ? (m.live_secs ?? m.rec_secs) : liveClock ? since(liveClock) : recClock ? since(recClock) : 0;
      toast(t("live.moment_noted", { time: hms(secs) }));
    });
  }

  function runPrep(button) {
    act(button, async () => {
      // La réponse dit déjà où en est la préparation : la liste s'affiche tout de suite.
      prepState = await callModule("live-prep", "run");
      toast(t("live.prep_started"));
      render();
    });
  }

  // ---------- la lecture, toutes les 2 s ----------
  async function refresh() {
    if (!root) return;
    if (reading) {
      again = true;
      return;
    }
    reading = true;
    clearTimeout(timer);
    timer = null;
    const v = mounts;
    const before = seq;
    let next;
    try {
      next = await callModule("stream", "status");
    } catch (e) {
      // Session fermée, PC injoignable… : l'hôte s'en charge (il peut fermer l'écran).
      handleError(e, { quiet: true });
      next = { ready: false, message_key: keyOf(e) };
    }
    // Tant que le live n'a pas commencé, la préparation lancée se suit ici aussi.
    const prepNext = wantsPrep(next) ? await callModule("live-prep", "status").catch(() => null) : null;
    if (v !== mounts) return;
    reading = false;
    // Une lecture partie avant un appui ne montre pas encore ce qu'il a changé.
    const stale = before !== seq || busy > 0;
    if (!stale) {
      prepState = prepNext;
      apply(next);
    }
    if (again || (stale && !busy)) {
      again = false;
      refresh();
    } else {
      schedule();
    }
  }

  function schedule() {
    clearTimeout(timer);
    timer = root && document.visibilityState === "visible" ? setTimeout(refresh, POLL_MS) : null;
  }

  function startTicker() {
    clearInterval(ticker);
    ticker = setInterval(tick, 1000);
  }

  function stopTicker() {
    clearInterval(ticker);
    ticker = null;
  }

  function onVisibility() {
    if (document.visibilityState === "visible") {
      startTicker();
      refresh();
    } else {
      clearTimeout(timer);
      timer = null;
      stopTicker();
    }
  }

  /** Dessine la régie dans `node`, puis lit le PC toutes les 2 s tant que la page est regardée.
   *  `sounds` (mini-fenêtre) : une fonction qui donne les identifiants des deux sons choisis. */
  function mount(node, { layout: kind = "phone", sounds = null } = {}) {
    unmount();
    root = node;
    layout = kind;
    prefer = typeof sounds === "function" ? sounds : null;
    build();
    document.addEventListener("visibilitychange", onVisibility);
    // Tout appui dans la fenêtre réveille le son d'alerte (la barre de la mini-fenêtre comprise).
    for (const type of WAKE) document.addEventListener(type, wakeAudio);
    if (document.visibilityState === "visible") startTicker();
    refresh();
    if (layout === "page") loadMoments();
  }

  /** Arrête tout : minuteurs, écouteurs et son. */
  function unmount() {
    mounts++;
    clearTimeout(timer);
    timer = null;
    stopTicker();
    document.removeEventListener("visibilitychange", onVisibility);
    for (const type of WAKE) document.removeEventListener(type, wakeAudio);
    root?.replaceChildren();
    if (audio) Promise.resolve(audio.close?.()).catch(() => {});
    root = ui = state = level = liveClock = recClock = audio = prefer = moments = momentsCount = prepState = null;
    alertSound = reading = again = false;
    busy = 0;
  }

  /** Pour l'hôte (téléphone) : la dernière lecture montre un live ou un
   *  enregistrement en cours. */
  function onAir() {
    return Boolean(root) && state?.ready === true && (ON_AIR.includes(state.live) || state.recording === true);
  }

  return { mount, unmount, refresh, renderPrep, hms, momentsText, onAir, airTone, paintScene, readShots };
})();
