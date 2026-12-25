"use strict";
// Kontrol by Bounsia — cartes des modules « en plus » (stream, mode jeu,
// Steam, micro, écrans, minuteur...). UN SEUL ORIGINAL (apps/commun) sert au
// téléphone et au tableau de bord du PC : copié à la compilation.
// Chargé après app.js, dont il reprend les outils : $, t, callModule,
// press, toast, handleError, modules, formatBytes. Une carte absente de la
// page (le PC n'a pas « Message sur le PC ») est simplement ignorée.
//
// Règle n°1 : une carte n'existe que si son module est allumé sur le PC,
// et rien n'est demandé au PC pour un module éteint.

// Cartes mises à jour au rythme de l'appli (écran du téléphone allumé).
const LIVE = {
  stream: refreshStream,
  "live-prep": refreshLivePrep,
  "force-quit": refreshForceQuit,
  mic: refreshMic,
  "now-playing": refreshNowPlaying,
  displays: refreshDisplays,
  network: refreshNetwork,
  gpu: refreshGpu,
  tasks: refreshTasks,
  "keep-awake": refreshAwake,
  timer: refreshTimer,
  macros: refreshMacros,
};
// Cartes lues une fois à l'ouverture (et sur « Actualiser »).
const ONCE = {
  "game-mode": refreshGameMode,
  steam: refreshSteam,
  "sound-profiles": refreshProfiles,
  "power-plan": refreshPowerPlan,
  profils: refreshProfils,
  disks: refreshDisks,
  dust: refreshDust,
  startup: refreshStartup,
  "pc-info": refreshPcInfo,
  "recycle-bin": refreshBin,
  "updates-pc": refreshUpdatesPc,
  spotify: refreshSpotify,
  rgb: refreshRgb,
  night: refreshNight,
  soundboard: refreshSoundboard,
};

const quiet = (e) => handleError(e, { quiet: true });

/** Branche un clic, si l'élément existe sur cette page. */
function on(id, fn) {
  $(id)?.addEventListener("click", fn);
}

/** Action destructive : le téléphone a déjà Face ID (demandé par le PC) ;
 *  le PC, lui, pose la question dans sa propre fenêtre (confirmHere). */
const confirmed = (kind, name) => (typeof window.confirmHere === "function" ? window.confirmHere(kind, name) : Promise.resolve(true));

// ---------- Bouton à maintenir ----------
// Les actions qui ne se rattrapent pas (éteindre, redémarrer, vider la
// corbeille) partent seulement après 1,2 seconde d'appui : le bouton se
// remplit, et le relâcher avant annule. Un simple appui explique quoi faire.
// La confirmation habituelle (Face ID, fenêtre du PC) vient ensuite.
const HOLD_MS = 1200;

/** `wanted` : faut-il maintenir ? Sinon un appui suffit (Face ID vient après). */
function holdButton(button, run, wanted = () => true) {
  if (!button || button.dataset.hold) return;
  button.dataset.hold = "1";
  button.classList.add("hold");
  const tip = document.createElement("span");
  tip.className = "hold-tip";
  tip.textContent = t("hold.tip");
  const paintTip = () => {
    tip.hidden = !wanted();
    button.classList.toggle("hold", wanted());
  };
  paintTip();
  window.addEventListener("kontrol-hold", paintTip);
  button.append(tip);
  let timer = null;
  let done = false;
  const begin = (e) => {
    if (button.disabled || timer || !wanted()) return;
    if (e.type === "keydown") {
      if (e.repeat || (e.key !== "Enter" && e.key !== " ")) return;
      e.preventDefault();
    }
    done = false;
    button.classList.add("holding");
    timer = setTimeout(() => {
      timer = null;
      done = true;
      button.classList.remove("holding");
      if (typeof haptic === "function") haptic();
      run();
    }, HOLD_MS);
  };
  const stop = () => {
    if (!timer) return;
    clearTimeout(timer);
    timer = null;
    button.classList.remove("holding");
  };
  button.addEventListener("pointerdown", begin);
  for (const ev of ["pointerup", "pointerleave", "pointercancel", "blur"]) button.addEventListener(ev, stop);
  button.addEventListener("keydown", begin);
  button.addEventListener("keyup", (e) => (e.key === "Enter" || e.key === " ") && stop());
  // Sur iPhone, un appui long ouvrirait le menu « copier » à la place.
  button.addEventListener("contextmenu", (e) => e.preventDefault());
  // Un appui court (ou VoiceOver, qui ne sait pas maintenir) : le message
  // propose « Confirmer ». Deux gestes séparés, jamais un seul appui.
  button.addEventListener("click", () => {
    if (!wanted()) run();
    else if (done) done = false;
    else toast(t("hold.hint"), { action: { label: t("hold.confirm"), run } });
  });
  button.holdRun = run;
}

// ---------- Annuler pendant 5 secondes ----------
// Ce qui se défait (micro, son, minuteur, rester éveillé, mode panique) :
// le message garde un bouton « Annuler » pendant 5 secondes.
const UNDO_MS = 5000;

function undoable(message, undo) {
  toast(message, {
    duration: UNDO_MS,
    action: {
      label: t("undo.label"),
      run: () =>
        undo()
          .then(() => toast(t("undo.done")))
          .catch((e) => handleError(e)),
    },
  });
}

// ---------- « Chargement » ----------
// Une carte qui attend le PC depuis plus de 0,4 s le dit, discrètement.
function reading(id, fn) {
  const cards = [...document.querySelectorAll(`[data-extra][data-module="${id}"]`)];
  const timer = setTimeout(() => {
    for (const c of cards) {
      const h = c.querySelector("h2");
      if (!h) continue;
      h.dataset.wait = t("card.loading");
      c.classList.add("is-loading");
    }
  }, 400);
  return fn().finally(() => {
    clearTimeout(timer);
    for (const c of cards) c.classList.remove("is-loading");
  });
}

/** Appelé après le déverrouillage. */
function loadExtras() {
  for (const [id, fn] of Object.entries({ ...ONCE, ...LIVE })) {
    if (modules.has(id)) reading(id, fn).catch(quiet);
  }
}

/** La carte de ce module est-elle devant les yeux (onglet ou page ouverte) ? */
const cardOnPage = (id) => [...document.querySelectorAll(`[data-extra][data-module="${id}"]`)].some((n) => n.getClientRects().length > 0);

// Les cartes qui ne bougent pas toutes les secondes : relues quand on ouvre
// leur onglet (au plus toutes les 5 secondes).
const readAt = {};
function refreshVisible() {
  for (const [id, fn] of Object.entries({ ...ONCE, ...LIVE })) {
    if (!modules.has(id) || !cardOnPage(id) || Date.now() - (readAt[id] ?? 0) < 5000) continue;
    readAt[id] = Date.now();
    reading(id, fn).catch(quiet);
  }
}

/** Appelé par refreshStatus, toutes les quelques secondes. */
async function refreshExtras(wanted = () => true) {
  const turn = Object.entries(LIVE).filter(([id]) => modules.has(id) && wanted(id)).map(([id, fn]) => reading(id, fn));
  // Le titre Spotify passe par internet : toutes les 10 secondes suffisent.
  if (modules.has("spotify") && wanted("spotify") && spotifyLinked && Date.now() - spotifyReadAt > 10_000) turn.push(refreshSpotifyNow());
  await Promise.all(turn.map((p) => p.catch(quiet)));
}

/** Appli verrouillée : rien de ce qui était affiché ne reste. */
function clearExtras() {
  document.querySelectorAll("[data-extra]").forEach((el) => (el.hidden = true));
  $("np-art")?.removeAttribute("src");
  npArtId = "";
  if ($("message-text")) $("message-text").value = "";
  for (const id of ["tasks-list", "steam-list", "disks-list", "startup-list", "pcinfo-list", "stream-scenes", "gm-pick", "macros-list", "rgb-pick"]) $(id)?.replaceChildren();
  if ($("prep-steps")) Live.renderPrep($("prep-steps"), null);
  clearTimeout(macroFollow);
  clearTimeout(prepFollow);
}

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

/** Met une liste à jour sur place : une ligne qui reste garde son bouton (un
 *  appui en cours n'est jamais perdu). L'ordre ne bouge pas sous le doigt ou
 *  la souris : il se refait 2,5 secondes après. */
const listTouched = new WeakMap();
function syncRows(box, list, keyOf, make, update) {
  if (!listTouched.has(box)) {
    listTouched.set(box, 0);
    for (const ev of ["pointerdown", "pointermove"]) box.addEventListener(ev, () => listTouched.set(box, Date.now()), { passive: true });
  }
  const old = new Map([...box.children].map((n) => [n.dataset.key, n]));
  const nodes = list.map((x) => {
    const key = String(keyOf(x));
    let node = old.get(key);
    if (!node) {
      node = make(x);
      node.dataset.key = key;
    }
    old.delete(key);
    update(node, x);
    return node;
  });
  for (const node of old.values()) node.remove();
  if (Date.now() - listTouched.get(box) < 2500) {
    for (const node of nodes) if (!node.isConnected) box.append(node);
    return;
  }
  nodes.forEach((node, i) => {
    if (box.children[i] !== node) box.insertBefore(node, box.children[i] ?? null);
  });
}

/** Une icône dessinée au trait (comme les autres), à partir de ses tracés. */
function icon(...paths) {
  const NS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  for (const d of paths) {
    const path = document.createElementNS(NS, "path");
    path.setAttribute("d", d);
    svg.append(path);
  }
  return svg;
}

const lang = () => document.documentElement.lang;
const num = (n, digits = 0) => Number(n).toLocaleString(lang(), { maximumFractionDigits: digits });

function rate(bps) {
  if (bps == null) return "–";
  const units = lang() === "fr" ? ["o/s", "Ko/s", "Mo/s", "Go/s"] : ["B/s", "KB/s", "MB/s", "GB/s"];
  let v = bps;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return `${num(v, v < 10 && i > 0 ? 1 : 0)} ${units[i]}`;
}

function duration(secs) {
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const s = secs % 60;
  return h ? `${h} h ${String(m).padStart(2, "0")}` : `${m}:${String(s).padStart(2, "0")}`;
}

// ---------- Stream (Streamlabs) ----------
let streamState = null;
// « Couper le live » dans ces états, « Lancer le live » sinon (comme l'écran Live).
const STREAM_ON_AIR = ["live", "starting", "reconnecting"];

// « 5 h » au-delà d'une heure (c'est une estimation), « 40 min » en dessous.
const recLeft = (min) => (min >= 60 ? `${Math.floor(min / 60)} h` : `${min} min`);

async function refreshStream() {
  try {
    streamState = await callModule("stream", "status");
  } catch (e) {
    streamState = { ready: false, message_key: e.messageKey ?? e.message_key };
  }
  // L'écran Live (téléphone) ou la page Live (PC), si l'hôte en a un.
  $("stream-open-live").hidden = typeof window.openLive !== "function";
  KontrolCacher.paint($("stream-hide"), streamState, (b, work) => press(b, () => work().finally(refreshStream)));
  if (!streamState.ready) {
    // Streamlabs fermé ou jeton manquant : on le dit, sans boutons.
    $("stream-state").textContent = t(streamState.message_key ?? "error.stream.unreachable");
    $("stream-state").classList.add("is-note");
    $("stream-card").classList.remove("on-air");
    $("stream-actions").hidden = true;
    $("stream-scenes").replaceChildren();
    streamState = null;
    return;
  }
  $("stream-state").classList.remove("is-note");
  const live = STREAM_ON_AIR.includes(streamState.live);
  const rec = streamState.recording === true;
  $("stream-state").textContent = t(`stream.state_${streamState.live ?? "offline"}`) + (rec ? ` · ${t("stream.recording")}` : "") + (rec && streamState.rec_left_min != null ? ` (${t("stream.rec_left", { time: recLeft(streamState.rec_left_min) })})` : "");
  $("stream-card").classList.toggle("on-air", live);
  $("stream-actions").hidden = false;
  $("stream-live").textContent = t(live ? "stream.stop" : "stream.start");
  $("stream-live").classList.toggle("danger-fill", live);
  $("stream-live").dataset.air = Live.airTone(streamState);
  window.kontrolLiveEnd?.(live);
  $("stream-rec").textContent = t(rec ? "stream.rec_stop" : "stream.rec_start");
  const scenes = $("stream-scenes");
  // De nouvelles images : la liste se repeint une fois lues.
  Live.readShots(streamState.shots).then((fresh) => fresh && streamState.ready && [...scenes.children].forEach((b, i) => streamState.scenes[i] && Live.paintScene(b, streamState.scenes[i])));
  syncRows(
    scenes,
    streamState.scenes,
    (s) => s.id,
    (s) => {
      const b = el("button", { type: "button", className: scenes.dataset.tile ?? "chip-btn" });
      b.addEventListener("click", () => press(b, () => callModule("stream", "set_scene", { id: s.id }).then(refreshStream)));
      return b;
    },
    (b, s) => {
      Live.paintScene(b, s);
      b.setAttribute("aria-pressed", String(s.id === streamState.scene));
    },
  );
  paintPause(streamState);
  // Le live vient de démarrer : le téléphone ouvre l'écran Live tout seul (une fois).
  window.autoOpenLive?.(streamState);
}

// ---------- Écran de pause ----------
let pauseEnd = 0;
let pauseTick = null;
const PAUSE_WORDS = /pause|brb|break|afk|be right back|reviens/i;

function paintPause(s) {
  $("stream-pause").hidden = !s.scenes?.length;
  const sel = $("pause-scene");
  const kept = localStorage.getItem("kontrol.pause.scene");
  const wanted = s.scenes.find((x) => x.id === (sel.value || kept)) ?? s.scenes.find((x) => PAUSE_WORDS.test(x.name)) ?? s.scenes[0];
  if (sel.options.length !== s.scenes.length || [...sel.options].some((o, i) => o.value !== s.scenes[i].id)) {
    sel.replaceChildren(...s.scenes.map((x) => el("option", { value: x.id, textContent: x.name })));
  }
  if (wanted) sel.value = wanted.id;
  const on = !!s.pause;
  $("pause-setup").hidden = on;
  $("pause-back").hidden = !on;
  pauseEnd = on ? Date.now() + s.pause.secs_left * 1000 : 0;
  clearInterval(pauseTick);
  const paint = () => {
    const left = Math.max(0, Math.round((pauseEnd - Date.now()) / 1000));
    $("pause-left").textContent = pauseEnd ? t("pause.left", { time: `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}` }) : t("pause.hint");
    if (pauseEnd && !left) clearInterval(pauseTick);
  };
  paint();
  if (on) pauseTick = setInterval(paint, 1000);
}

// ---------- Préparer mon live ----------
let prepFollow = null;

/** Où en est la préparation : aucune, en cours, prête, ou arrêtée (le logiciel n'est pas venu). */
function prepPhase(run) {
  if (!run) return "none";
  if (run.ready) return "ready";
  return run.steps?.some((s) => s.id === "wait_software" && s.state === "failed") ? "stopped" : "running";
}

/** La ligne Discord : ce qui partira, ce qui est parti, ou ce qui manque. */
function prepDiscordKey(s) {
  const d = s.discord ?? {};
  if (!d.enabled) return null;
  if (!d.ready) return "live_prep.discord.no_hook";
  if (s.armed) return "live_prep.discord.armed";
  return d.last ? `live_prep.discord.${d.last}` : "live_prep.discord.idle";
}

/** La carte, depuis `snapshot` (la réponse de run) ou une lecture de live-prep/status. */
async function refreshLivePrep(snapshot) {
  if (!$("live-prep-card")) return;
  clearTimeout(prepFollow);
  // Sans le module Stream, rien à préparer : la carte le dit et, sur le PC, propose de l'allumer.
  const streamOn = modules.has("stream");
  const canEnable = typeof window.enableModule === "function";
  $("prep-off").hidden = streamOn;
  if (!streamOn) $("prep-off").textContent = t(canEnable ? "live_prep.stream_off_pc" : "live_prep.stream_off");
  $("prep-enable-stream").hidden = streamOn || !canEnable;
  $("prep-body").hidden = !streamOn;
  if (!streamOn) return;
  const s = snapshot ?? (await callModule("live-prep", "status"));
  const phase = prepPhase(s.run ?? null);
  $("prep-intro").hidden = phase !== "none";
  $("prep-intro").textContent = t(s.programs ? "live_prep.programs" : "live_prep.no_programs", { n: s.programs });
  $("prep-result").hidden = phase === "none";
  $("prep-result").dataset.phase = phase;
  if (phase !== "none") $("prep-result").textContent = t(`live_prep.phase.${phase}`);
  Live.renderPrep($("prep-steps"), s);
  const discord = prepDiscordKey(s);
  $("prep-discord").hidden = !discord;
  if (discord) $("prep-discord").textContent = t(discord);
  // Pendant la préparation, la liste parle d'elle-même : pas de bouton.
  $("prep-run").hidden = phase === "running";
  $("prep-run").textContent = t(phase === "none" ? "live.prep" : "live_prep.again");
  // « Lancer le live » : tout est prêt et le live n'a pas commencé (le bouton bascule le live).
  const go = phase === "ready" && streamState?.live === "offline";
  $("prep-go").hidden = !go;
  $("prep-run").classList.toggle("ghost", go);
  // La liste se coche en direct : relue chaque seconde tant que ça avance et
  // que la carte est sous les yeux (sinon, le rythme de l'appli la reprendra).
  const card = $("live-prep-card");
  const watched = document.visibilityState === "visible" && card.offsetParent !== null && !card.closest("[inert]");
  if (phase === "running" && watched) prepFollow = setTimeout(() => refreshLivePrep().catch(quiet), 1000);
}

// ---------- Mode jeu ----------
let gameMode = { apps: [], open: [], running: [] };

async function refreshGameMode() {
  gameMode = await callModule("game-mode", "list");
  $("gm-state").textContent = gameMode.apps.length
    ? t("game_mode.state", { n: gameMode.apps.length, open: gameMode.open.length })
    : t("game_mode.empty");
  $("gm-run").disabled = gameMode.open.length === 0;
  const back = gameMode.reopen ?? [];
  $("gm-reopen").hidden = !back.length;
  $("gm-reopen").textContent = t("game_mode.reopen", { list: back.join(", ") });
}

function openGamePicker() {
  const pick = $("gm-pick");
  const names = [...new Set([...gameMode.apps, ...gameMode.running])].sort((a, b) => a.localeCompare(b));
  pick.replaceChildren(
    ...names.map((name) =>
      el(
        "label",
        { className: "check-row" },
        el("input", { type: "checkbox", value: name, checked: gameMode.apps.some((a) => a.toLowerCase() === name.toLowerCase()) }),
        el("span", { textContent: name }),
      ),
    ),
  );
  $("gm-editor").hidden = false;
}

async function saveGamePicker() {
  const apps = [...$("gm-pick").querySelectorAll("input:checked")].map((i) => i.value);
  await callModule("game-mode", "save", { apps });
  $("gm-editor").hidden = true;
  await refreshGameMode();
  toast(t("game_mode.saved"));
}

// ---------- Steam ----------
let steamAll = false;

// Pochettes : lues une fois sur le PC (Steam les a déjà), une par une.
const covers = new Map();
let coverTurn = Promise.resolve();
function steamCover(g) {
  const box = el("span", { className: "steam-cover", textContent: g.name.slice(0, 1).toUpperCase() });
  box.setAttribute("aria-hidden", "true");
  const show = (art) => art && box.replaceChildren(el("img", { src: art, alt: "", loading: "lazy" }));
  // Les autres boutiques ne gardent pas de pochette sur le PC : une lettre.
  if (!g.appid) return box;
  if (covers.has(g.appid)) {
    show(covers.get(g.appid));
    return box;
  }
  coverTurn = coverTurn.then(async () => {
    if (!covers.has(g.appid)) {
      const got = await callModule("steam", "cover", { appid: g.appid }).catch(() => null);
      covers.set(g.appid, got?.art ?? null);
    }
    show(covers.get(g.appid));
  });
  return box;
}
// Un jeu Steam a un numéro ; un jeu d'une autre boutique, un nom de liste.
const gameId = (g) => g.key ?? g.appid;
const STORES = { steam: "Steam", epic: "Epic Games", battlenet: "Battle.net", ubisoft: "Ubisoft" };
/** Lance un jeu de la liste (ici, au tirage ou depuis l'accueil). */
async function launchGame(id, name) {
  const r = await callModule("steam", "launch", typeof id === "string" ? { key: id } : { appid: id });
  // Battle.net ouvre la page du jeu : c'est à la personne d'appuyer sur « Jouer ».
  toast(t(r?.store === "battlenet" ? "steam.opened" : "steam.launched", { name }));
}
/** « aujourd'hui », « hier » ou la date. */
function playedOn(at) {
  const days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(at * 1000).setHours(0, 0, 0, 0)) / 86_400_000);
  if (days <= 1) return new Intl.RelativeTimeFormat(document.documentElement.lang || "fr", { numeric: "auto" }).format(-Math.max(0, days), "day");
  return new Date(at * 1000).toLocaleDateString(document.documentElement.lang || undefined, { day: "numeric", month: "short", year: "numeric" });
}

async function refreshSteam() {
  const all = await callModule("steam", "list");
  const { games, steam } = all;
  // Sans Steam : ni semaine de jeu, ni téléchargements à ouvrir.
  for (const id of ["steam-week", "steam-downloads"]) $(id)?.toggleAttribute("hidden", steam === false);
  window.kontrolPinnable?.("steam", games.map((g) => ({ id: gameId(g), label: g.name })));
  const wanted = ($("steam-find")?.value ?? "").trim().toLowerCase();
  const shown = wanted ? games.filter((g) => g.name.toLowerCase().includes(wanted)).slice(0, 20) : steamAll ? games : games.slice(0, 6);
  $("steam-list").replaceChildren(
    ...shown.map((g) => {
      const b = el(
        "button",
        { type: "button", className: "row-btn steam-row" },
        steamCover(g),
        el("span", { className: "steam-text" }, el("span", { textContent: g.name }), el("span", { className: "sub", textContent: [STORES[g.store], g.last_played ? t("steam.last", { date: playedOn(g.last_played) }) : g.appid ? t("steam.never") : ""].filter(Boolean).join(" · ") })),
        el("span", { className: "sub", textContent: t(g.store === "battlenet" ? "steam.open" : "steam.play") }),
      );
      b.addEventListener("click", () =>
        press(b, () => launchGame(gameId(g), g.name)),
      );
      return b;
    }),
  );
  let recent = $("steam-recent");
  if (!recent) $("steam-list").before((recent = el("p", { id: "steam-recent", className: "mini-label", textContent: t("steam.recent") })));
  // Un jeu dont la date est inconnue dans la liste : le titre serait faux.
  recent.hidden = Boolean(wanted) || !shown.length || shown.some((g) => !g.last_played);
  $("steam-more").hidden = games.length <= 6;
  $("steam-more").textContent = t(steamAll ? "steam.less" : "steam.more");
  // Beaucoup de jeux : un champ pour en trouver un.
  let find = $("steam-find");
  if (!find && games.length > 6) {
    find = el("input", { id: "steam-find", className: "text", type: "search", placeholder: t("steam.find"), autocomplete: "off" });
    find.setAttribute("aria-label", t("steam.find"));
    find.addEventListener("input", () => refreshSteam().catch(quiet));
    $("steam-list").before(find);
  }
  if (find) find.hidden = games.length <= 6;
  $("steam-empty").hidden = games.length > 0;
  drawGames = games;
  window.kontrolQuotidien?.games(all, shown);
  window.kontrolLastGames?.(games);
  $("steam-draw").hidden = games.length < 2;
}

// ---------- « À quoi je joue ce soir ? » ----------
let drawGames = [];
let drawn = null;
const NEVER_KEY = "kontrol.draw.never";
const neverList = () => {
  try {
    const v = JSON.parse(localStorage.getItem(NEVER_KEY) || "[]");
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
};
function drawGame() {
  const never = neverList();
  const month = Date.now() / 1000 - 30 * 86400;
  const pool = drawGames.filter((g) => !never.includes(gameId(g)) && (!$("draw-old").checked || (g.last_played ?? 0) < month));
  // Pas deux fois le même de suite, s'il y a le choix.
  const from = pool.length > 1 ? pool.filter((g) => !drawn || gameId(g) !== gameId(drawn)) : pool;
  drawn = from[Math.floor(Math.random() * from.length)] ?? null;
  $("draw-box").hidden = false;
  $("draw-reset").hidden = !never.length;
  $("draw-play").disabled = $("draw-never").disabled = !drawn;
  const name = $("draw-name");
  if (!drawn) return void (name.textContent = t("draw.none"));
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return void (name.textContent = drawn.name);
  const last = drawn;
  let left = 8;
  const spin = () => {
    if (drawn !== last) return; // un autre tirage a commencé
    name.textContent = left ? pool[Math.floor(Math.random() * pool.length)].name : last.name;
    if (left--) setTimeout(spin, 70);
  };
  spin();
}

/** Ta semaine de jeu : lue seulement quand tu ouvres le bloc (rien n'est
 * noté sur le PC tant que tu ne l'as jamais ouvert). */
const playTime = (m) => (m < 60 ? t("steam.week.min", { m }) : t("steam.week.hours", { h: Math.floor(m / 60), m: String(m % 60).padStart(2, "0") }));

async function refreshSteamWeek() {
  const w = await callModule("steam", "week");
  const since = w.since ? new Date(w.since * 1000).toLocaleDateString(lang(), { weekday: "long", day: "numeric", month: "long" }) : "";
  $("steam-week-when").textContent = t(`steam.week.${w.mode}`, { since });
  $("steam-week-total").textContent = w.total ? t("steam.week.total", { time: playTime(w.total), count: w.count }) : t("steam.week.none");
  $("steam-week-list").replaceChildren(
    ...w.games.map((g) =>
      el("li", { className: "week-row" }, el("span", { textContent: g.name ?? t("steam.week.gone") }), el("span", { className: "sub", textContent: playTime(g.minutes) })),
    ),
  );
}

// ---------- Mises à jour du PC ----------
async function refreshUpdatesPc() {
  const s = await callModule("updates-pc", "status");
  $("upd-games").replaceChildren(
    ...s.games.map((g) =>
      el("li", { className: "week-row" }, el("span", { textContent: g.name }), el("span", { className: "sub", textContent: g.percent == null ? t("updates_pc.waiting") : t("updates_pc.percent", { n: g.percent }) })),
    ),
  );
  window.kontrolTask?.("steam", s.games);
  $("upd-games-none").textContent = !s.steam ? t("error.steam.not_found") : s.games.length ? "" : t("updates_pc.games_ok");
  $("upd-steam").hidden = !s.steam;
  $("upd-drivers").replaceChildren(
    ...s.drivers.map((d) => {
      const age = d.months == null ? "" : d.months === 0 ? t("updates_pc.age_new") : t("updates_pc.age", { n: d.months });
      const b = el("button", { type: "button", className: "link more link-btn", textContent: t("updates_pc.find_driver") });
      b.addEventListener("click", () =>
        press(b, async () => {
          await callModule("updates-pc", "open_driver", { vendor: d.vendor });
          toast(t("updates_pc.opened_pc"));
        }),
      );
      return el(
        "li",
        { className: `upd-driver${d.old ? " old" : ""}` },
        el("strong", { textContent: d.name }),
        el("span", { className: "sub", textContent: `${t("updates_pc.version", { v: d.version })}${age ? ` · ${age}` : ""}` }),
        d.old ? el("span", { className: "sub warn", textContent: t("updates_pc.old_hint") }) : "",
        b,
      );
    }),
  );
}

// ---------- Compte Spotify ----------
// La liaison (PC seulement) et les commandes : titre en cours, ♥, recherche,
// file d'attente, playlists. Aucun jeton ne passe par ici.
let spotifyLinked = false;
let spotifyTimer = null;
let spotifySearchTimer = null;

function spotifyTrackRow(tr) {
  // Toucher la ligne lance le titre ; « + » l'ajoute à la file.
  const play = el("button", { type: "button", className: "sp-play" }, el("strong", { textContent: tr.name }), el("span", { className: "sub", textContent: tr.artists ?? "" }));
  play.setAttribute("aria-label", `${t("spotify.play")} : ${tr.name}`);
  const queue = el("button", { type: "button", className: "sp-add", textContent: "+", title: t("spotify.queue") });
  queue.setAttribute("aria-label", `${t("spotify.queue")} : ${tr.name}`);
  play.addEventListener("click", () => press(play, async () => (await callModule("spotify", "play", { uri: tr.uri }), toast(t("spotify.playing", { name: tr.name })))));
  queue.addEventListener("click", () => press(queue, async () => (await callModule("spotify", "queue", { uri: tr.uri }), toast(t("spotify.queued", { name: tr.name })))));
  return el("li", { className: "sp-row" }, play, queue);
}

async function refreshSpotify() {
  const s = await callModule("spotify", "status");
  spotifyLinked = s.linked === true;
  const waiting = s.pending != null;
  $("sp-state").textContent = waiting ? t("spotify.waiting") : spotifyLinked ? t("spotify.linked", { name: s.name }) : s.error ? t(`error.${s.error}`) : t("spotify.not_linked");
  $("sp-state").classList.toggle("warn", !waiting && !spotifyLinked && Boolean(s.error));
  if ($("sp-setup")) {
    $("sp-setup").hidden = spotifyLinked;
    $("sp-redirect").textContent = s.redirect_uri;
    $("sp-link").hidden = waiting;
    $("sp-cancel").hidden = !waiting;
    $("sp-unlink").hidden = !spotifyLinked;
    clearTimeout(spotifyTimer);
    if (waiting) spotifyTimer = setTimeout(() => refreshSpotify().catch(quiet), 2000);
  }
  $("sp-linked").hidden = !spotifyLinked;
  if (!spotifyLinked) return;
  await refreshSpotifyNow();
  // Relues à l'ouverture de l'onglet, au plus toutes les 5 minutes.
  if (!$("sp-lists").options.length || Date.now() - spotifyListsAt > 300_000) {
    const { list } = await callModule("spotify", "playlists");
    spotifyListsAt = Date.now();
    const chosen = $("sp-lists").value;
    $("sp-lists").replaceChildren(...list.map((p) => el("option", { value: p.uri, textContent: p.name })));
    if (list.some((p) => p.uri === chosen)) $("sp-lists").value = chosen;
    $("sp-play-list").disabled = !list.length;
  }
}

let spotifyReadAt = 0;
let spotifyListsAt = 0;

async function refreshSpotifyNow() {
  spotifyReadAt = Date.now();
  const n = await callModule("spotify", "now");
  $("sp-now").textContent = n.track ? `${n.track.name}${n.track.artists ? ` · ${n.track.artists}` : ""}` : t("spotify.nothing");
  $("sp-like").hidden = !n.track;
  $("sp-like").dataset.on = n.liked ? "1" : "";
  $("sp-like").textContent = n.liked ? t("spotify.unlike") : t("spotify.like");
}

// ---------- Fermer le jeu planté ----------
let foreground = null;

async function refreshForceQuit() {
  const s = await callModule("force-quit", "status");
  foreground = s.app && !s.protected ? s.app : null;
  $("fq-app").textContent = s.app ? t("force_quit.front", { app: s.app }) : t("force_quit.none");
  $("fq-kill").disabled = !foreground;
}

// ---------- Micro ----------
async function refreshMic(s) {
  s ??= await callModule("mic", "status");
  $("mic-icon")?.setAttribute("href", s.muted ? "#i-mic-off" : "#i-mic");
  $("mic-toggle").setAttribute("aria-pressed", String(s.muted));
  $("mic-toggle").classList.toggle("danger", s.muted);
  $("mic-label").textContent = t(s.muted ? "mic.muted" : "mic.open");
  $("mic-name").textContent = s.name ?? "";
}

// ---------- En cours de lecture ----------
let npArtId = "";

// Où en est le morceau : le PC donne la position, la page avance toute seule
// entre deux lectures.
let trackTime = null;
let trackTick = null;
const clock = (secs) => `${Math.floor(secs / 60)}:${String(Math.floor(secs % 60)).padStart(2, "0")}`;
function showTrackTime(s) {
  if (!$("np-time")) return;
  $("np-time").hidden = !s;
  trackTime = s && { at: s.position, end: s.duration, playing: s.playing, read: Date.now() };
  const paint = () => {
    if (!trackTime || document.visibilityState !== "visible") return;
    const at = Math.min(trackTime.end, trackTime.at + (trackTime.playing ? (Date.now() - trackTime.read) / 1000 : 0));
    $("np-at").textContent = clock(at);
    $("np-end").textContent = clock(trackTime.end);
    $("np-bar").style.width = `${(at / trackTime.end) * 100}%`;
  };
  paint();
  clearInterval(trackTick);
  if (s?.playing) trackTick = setInterval(paint, 1000);
}

async function refreshNowPlaying() {
  const s = await callModule("now-playing", "get", { art_id: npArtId });
  const playing = s.playing != null;
  $("np-empty").hidden = playing;
  showTrackTime(playing && s.duration ? s : null);
  $("np-body").hidden = !playing;
  if (!playing) return;
  $("np-title").textContent = s.title;
  $("np-artist").textContent = [s.artist, s.app].filter(Boolean).join(" · ");
  $("np-toggle").setAttribute("aria-label", t(s.playing ? "now_playing.pause" : "now_playing.play"));
  $("np-toggle").classList.toggle("paused", !s.playing);
  if (s.art) {
    $("np-art").src = s.art;
    npArtId = s.art_id;
  } else if (!s.has_art) {
    $("np-art").removeAttribute("src");
    npArtId = "";
  }
  $("np-art").hidden = !s.has_art;
}

// ---------- Profils de son ----------
async function refreshProfiles() {
  const { profiles, can_restore } = await callModule("sound-profiles", "list");
  window.kontrolQuotidien?.volumes("sound-profiles", $("sp-list"), Boolean(can_restore), refreshProfiles);
  $("sp-list").replaceChildren(
    ...profiles.map((name) => {
      const apply = el("button", { type: "button", className: "chip-btn", textContent: name });
      apply.addEventListener("click", () =>
        press(apply, async () => {
          await callModule("sound-profiles", "apply", { name });
          // « Annuler », puis le bouton de la carte : les volumes d'avant.
          undoable(t("sound_profiles.applied", { name }), () => callModule("sound-profiles", "restore").then(refreshProfiles));
          await refreshProfiles();
        }),
      );
      const del = el("button", { type: "button", className: "chip-x", textContent: "×" });
      del.setAttribute("aria-label", t("sound_profiles.delete", { name }));
      del.addEventListener("click", () => press(del, () => callModule("sound-profiles", "delete", { name }).then(refreshProfiles)));
      return el("span", { className: "chip-pair" }, apply, del);
    }),
  );
  $("sp-empty").hidden = profiles.length > 0;
}

// ---------- Profils (Jeu, Stream, Nuit) ----------
async function refreshProfils(s) {
  s ??= await callModule("profils", "list");
  $("pf-list").replaceChildren(
    ...s.profiles.map((p) => {
      const b = el(
        "button",
        { type: "button", className: `pf-btn pf-${p.id}` },
        el("strong", { textContent: t(`profils.${p.id}`) }),
        el("span", { textContent: p.ready ? t(`profils.${p.id}_hint`) : t("profils.not_ready") }),
      );
      b.setAttribute("aria-pressed", String(s.active === p.id));
      b.disabled = !p.ready;
      b.addEventListener("click", () =>
        press(b, async () => {
          const out = await callModule("profils", "apply", { id: p.id });
          const name = t(`profils.${p.id}`);
          if (out.failed.length) toast(t("profils.partly", { name, n: out.failed.length }), { error: true });
          else if (out.skipped.length) toast(t("profils.skipped", { name, list: out.skipped.map((m) => t(`module.${m.replaceAll("-", "_")}.name`)).join(", ") }));
          else toast(t("profils.applied", { name }));
          await refreshProfils();
        }),
      );
      return b;
    }),
  );
  $("pf-empty").hidden = s.profiles.some((p) => p.ready);
}

// ---------- Mode économie (modes d'alimentation de Windows) ----------
async function refreshPowerPlan(s) {
  s ??= await callModule("power-plan", "list");
  const plans = s.plans ?? [];
  $("pp-auto").checked = s.auto === true;
  const active = plans.find((p) => p.active);
  $("pp-state").textContent = active ? t("power_plan.active", { name: planName(active) }) : t("power_plan.unknown");
  $("pp-list").replaceChildren(
    ...plans.map((p) => {
      const b = el("button", { type: "button", className: "chip-btn", textContent: planName(p) });
      b.setAttribute("aria-pressed", String(!!p.active));
      b.addEventListener("click", () =>
        press(b, async () => {
          const before = active?.id;
          await refreshPowerPlan(await callModule("power-plan", "set", { id: p.id }));
          if (before && before !== p.id) undoable(t("power_plan.changed", { name: planName(p) }), async () => refreshPowerPlan(await callModule("power-plan", "set", { id: before })));
        }),
      );
      return b;
    }),
  );
}

/** Le nom donné par Windows, sinon un nom simple pour les modes connus. */
function planName(p) {
  return p.name || t(`power_plan.kind.${p.kind}`);
}

async function saveProfile() {
  const name = $("sp-name").value.trim();
  if (!name) return $("sp-name").focus();
  await callModule("sound-profiles", "save", { name });
  $("sp-name").value = "";
  await refreshProfiles();
  toast(t("sound_profiles.saved", { name }));
}

// ---------- Écrans ----------
let displaysTick = null;

async function refreshDisplays(s) {
  s ??= await callModule("displays", "status");
  document.querySelectorAll("[data-display]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.display === s.mode)));
  const back = $("displays-restore");
  if (back) back.hidden = !s.can_restore;
  // Après un changement : « Garder » avant le retour automatique.
  const waiting = typeof s.revert_in === "number";
  const box = $("displays-keep-box");
  if (box) {
    box.hidden = !waiting;
    if (waiting) $("displays-keep-text").textContent = t("displays.keep_text", { s: s.revert_in });
  }
  clearTimeout(displaysTick);
  if (waiting) displaysTick = setTimeout(() => refreshDisplays().catch(quiet), 1000);
}

// ---------- Ping et connexion ----------
async function refreshNetwork() {
  const s = await callModule("network", "snapshot");
  $("net-ping").textContent = s.ping_ms == null ? t("network.no_ping") : `${s.ping_ms} ms`;
  $("net-ping").classList.toggle("bad", s.ping_ms == null || s.ping_ms > 80);
  $("net-down").textContent = rate(s.down_bps);
  $("net-up").textContent = rate(s.up_bps);
}

// ---------- Carte graphique ----------
const GPU_KEY = "kontrol.gpu";
function gpuPicker(gpus) {
  let at = Number(localStorage.getItem(GPU_KEY)) || 0;
  if (at >= gpus.length) at = 0;
  let row = $("gpu-pick");
  if (gpus.length < 2) {
    row?.remove();
    return at;
  }
  if (!row) {
    row = el("div", { id: "gpu-pick", className: "chips" });
    $("gpu-name").before(row);
  }
  syncRows(
    row,
    gpus.map((g, i) => ({ i, name: g.name })),
    (g) => g.i,
    (g) => {
      const b = el("button", { type: "button", className: "chip-btn", textContent: g.name });
      b.addEventListener("click", () => {
        localStorage.setItem(GPU_KEY, String(g.i));
        refreshGpu().catch(quiet);
      });
      return b;
    },
    (b, g) => b.setAttribute("aria-pressed", String(g.i === at)),
  );
  return at;
}

async function refreshGpu() {
  const { gpus } = await callModule("gpu", "snapshot");
  // Deux cartes : on choisit celle à regarder (gardé sur cet écran).
  const pick = gpuPicker(gpus);
  const g = gpus[pick] ?? gpus[0];
  $("gpu-name").textContent = g.name;
  $("gpu-load").textContent = g.load == null ? "–" : `${num(g.load)} %`;
  $("gpu-bar").style.width = `${g.load ?? 0}%`;
  $("gpu-temp").textContent = g.temp == null ? "–" : `${num(g.temp)} °C`;
  $("gpu-mem").textContent =
    g.mem_used_mb == null ? "–" : `${num(g.mem_used_mb / 1024, 1)} / ${num(g.mem_total_mb / 1024, 1)} ${lang() === "fr" ? "Go" : "GB"}`;
  $("gpu-power").textContent = g.power_w == null ? "–" : `${num(g.power_w)} W`;
}

// ---------- Gestionnaire des tâches ----------
async function refreshTasks() {
  const { apps } = await callModule("tasks", "list");
  // Trier par processeur ou par mémoire (gardé sur cet écran).
  let sort = $("tasks-sort");
  if (!sort) {
    sort = el("div", { id: "tasks-sort", className: "chips" });
    for (const by of ["cpu", "memory"]) {
      const b = el("button", { type: "button", className: "chip-btn", textContent: t(`tasks.by_${by}`) });
      b.dataset.by = by;
      b.addEventListener("click", () => {
        localStorage.setItem("kontrol.tasks.by", by);
        listTouched.set($("tasks-list"), 0);
        refreshTasks().catch(quiet);
      });
      sort.append(b);
    }
    $("tasks-list").before(sort);
  }
  const by = localStorage.getItem("kontrol.tasks.by") === "memory" ? "memory" : "cpu";
  for (const b of sort.children) b.setAttribute("aria-pressed", String(b.dataset.by === by));
  apps.sort((a, b) => b[by] - a[by]);
  syncRows(
    $("tasks-list"),
    apps,
    (a) => a.name,
    (a) => {
      const row = el("li", { className: "task" }, el("div", { className: "task-info" }, el("span", { className: "task-name" }), el("span", { className: "sub" })));
      if (a.protected) return row;
      const kill = el("button", { type: "button", className: "pill ghost small", textContent: t("tasks.close") });
      kill.addEventListener("click", () =>
        press(kill, async () => {
          if (!(await confirmed("kill", a.name))) return;
          await callModule("tasks", "kill", { name: a.name });
          toast(t("tasks.closed", { name: a.name }));
          await refreshTasks();
        }),
      );
      // Sur le téléphone : être prévenu quand il a fini.
      const watch = window.kontrolWatchApp?.(a.name);
      row.append(...(watch ? [watch, kill] : [kill]));
      return row;
    },
    (row, a) => {
      // « chrome (14) » : 14 fenêtres ou processus, fermés ensemble.
      row.querySelector(".task-name").textContent = a.name.replace(/\.exe$/i, "") + (a.count > 1 ? ` (${a.count})` : "");
      row.querySelector(".sub").textContent = `${num(a.cpu, 1)} % · ${formatBytes(a.memory)}` + (a.protected ? ` · ${t("tasks.protected")}` : "");
    },
  );
}

// ---------- Espace disque ----------
async function refreshDisks() {
  const { disks } = await callModule("disks", "list");
  $("disks-list").replaceChildren(
    ...disks.map((d) => {
      const used = d.total ? ((d.total - d.free) / d.total) * 100 : 0;
      const bar = el("div", { className: "bar" }, el("div"));
      bar.firstChild.style.width = `${used}%`;
      bar.classList.toggle("full", used > 90);
      return el(
        "li",
        { className: "gauge" },
        el(
          "div",
          { className: "gauge-head" },
          el("span", { textContent: d.label ? `${d.mount} ${d.label}` : d.mount }),
          el("strong", { textContent: t("disks.free", { free: formatBytes(d.free) }) }),
        ),
        bar,
      );
    }),
  );
}

// ---------- Dépoussiérage ----------
async function refreshDust(s) {
  s ??= await callModule("dust", "status");
  // Au téléphone : la vue « Santé du PC » (sante.js), avec sa courbe.
  if (window.kontrolSante) return window.kontrolSante.dust(s);
  const show = (id, text) => {
    $(id).textContent = text;
    $(id).hidden = !text;
  };
  $("dust-state").textContent = !s.sensor
    ? t("dust.no_sensor")
    : s.due
      ? t("dust.due")
      : s.learning
        ? t("dust.learning", { n: s.days, max: s.days_needed })
        : t("dust.fine");
  $("x-dust").classList.toggle("dusty", s.due);
  show("dust-detail", s.learning ? "" : t("dust.detail", { part: t(`dust.part.${s.part}`), when: t(s.busy ? "dust.busy" : "dust.calm"), before: s.before, now: s.now }));
  $("dust-hint").hidden = !s.due;
  show("dust-last", s.cleaned_at ? t("dust.last", { date: new Date(s.cleaned_at * 1000).toLocaleDateString(lang()) }) : "");
  $("dust-done").hidden = !s.sensor;
}

// ---------- Démarrage de Windows ----------
/** Sous 1 Go, en Mo : « 0 Go de mémoire » serait faux. */
const memorySize = (bytes) => (bytes >= 1024 ** 3 ? formatBytes(bytes) : `${Math.max(1, Math.round(bytes / 1024 ** 2)).toLocaleString(lang())} ${lang() === "fr" ? "Mo" : "MB"}`);
async function refreshStartup(s) {
  s ??= await callModule("startup", "list");
  window.kontrolSante?.startup(s);
  const on = s.apps.filter((a) => a.enabled);
  $("startup-state").textContent = on.length ? t("startup.state", { n: on.length, free: on.filter((a) => !a.locked).length }) : t("startup.none");
  syncRows(
    $("startup-list"),
    s.apps,
    (a) => `${a.source}/${a.name}`,
    (a) => {
      const box = el("input", { type: "checkbox" });
      box.setAttribute("role", "switch");
      box.setAttribute("aria-label", t("startup.switch", { name: a.label }));
      box.addEventListener("change", async () => {
        const want = box.checked;
        box.disabled = true;
        try {
          // Au téléphone, Face ID est demandé ici ; refusé, rien ne change.
          await refreshStartup(await callModule("startup", "set", { source: a.source, name: a.name, on: want }));
          toast(t(want ? "startup.on" : "startup.off", { name: a.label }));
        } catch (e) {
          box.checked = !want;
          handleError(e);
        } finally {
          box.disabled = false;
        }
      });
      const row = el("li", { className: "task" }, el("div", { className: "task-info" }, el("span", { className: "task-name" }), el("span", { className: "sub" })));
      // Au téléphone, un programme verrouillé montre son interrupteur, bloqué.
      if (a.locked) Object.assign(box, { checked: a.enabled, disabled: true });
      if (!a.locked || window.kontrolSante) row.append(el("label", { className: "check-row startup-switch" }, box));
      return row;
    },
    (row, a) => {
      row.querySelector(".task-name").textContent = a.label;
      row.querySelector(".sub").textContent = [
        a.locked ? t(a.for_kontrol ? "startup.locked.kontrol" : `startup.locked.${a.locked}`) : a.enabled ? "" : t("startup.is_off"),
        a.memory ? t("startup.memory", { size: memorySize(a.memory) }) : t("startup.memory_unknown"),
      ]
        .filter(Boolean)
        .join(" · ");
      const box = row.querySelector("input");
      if (box && (a.locked || !box.disabled)) box.checked = a.enabled;
    },
  );
}

// ---------- Infos du PC ----------
async function refreshPcInfo() {
  const s = await callModule("pc-info", "get");
  const rows = [
    ["pc_info.windows", [s.windows, s.windows_version].filter(Boolean).join(" ")],
    ["pc_info.build", s.build],
    ["pc_info.uptime", duration(s.uptime_secs).replace(/:\d+$/, "") + (s.uptime_secs < 3600 ? " min" : "")],
    ["pc_info.cpu", s.cpu],
    ["pc_info.memory", formatBytes(s.memory_total)],
  ].filter(([, v]) => v);
  $("pcinfo-list").replaceChildren(
    ...rows.map(([k, v]) => el("div", { className: "kv" }, el("dt", { textContent: t(k) }), el("dd", { textContent: v }))),
  );
  $("pcinfo-reboot").hidden = !s.reboot_pending;
  $("pcinfo-host").textContent = s.host ?? "";
}

// ---------- Rester éveillé ----------
async function refreshAwake(s) {
  s ??= await callModule("keep-awake", "status");
  $("awake-state").textContent = !s.on
    ? t("keep_awake.off")
    : s.seconds_left == null
      ? t("keep_awake.on_forever")
      : t("keep_awake.on_until", { left: duration(s.seconds_left) });
  $("awake-card").classList.toggle("active", s.on);
  $("awake-stop").hidden = !s.on;
}

async function awake(hours) {
  const s = await callModule("keep-awake", "on", { hours, screen: $("awake-screen").checked });
  refreshAwake(s);
  undoable(hours ? t("undo.awake", { h: hours }) : t("undo.awake_forever"), async () => refreshAwake(await callModule("keep-awake", "off")));
}

// ---------- Minuteur ----------
// ---------- Allumage à distance (PC seulement) ----------
async function refreshWake(r) {
  r ??= await callModule("network", "wake_info");
  const saved = r.saved?.mac;
  $("wake-saved").hidden = !saved;
  if (saved) $("wake-saved").textContent = t("wake.saved", { name: r.saved.name || "?", mac: saved });
  $("wake-cards").replaceChildren(
    ...r.cards.map((c) => {
      const b = el("button", { type: "button", className: "btn ghost small", textContent: t("wake.keep") });
      b.addEventListener("click", () => press(b, async () => refreshWake(await callModule("network", "wake_save", { mac: c.mac, name: c.name }))));
      const same = saved && saved.toLowerCase() === c.mac.toLowerCase();
      return el("li", {}, el("span", { textContent: `${c.name} · ${c.mac}` }), same ? el("span", { className: "check-note", textContent: ` ✓` }) : b);
    }),
  );
  if (!r.cards.length) $("wake-cards").append(el("li", { className: "detail", textContent: t("wake.none") }));
  if (typeof codexLink === "function") $("wake-guide").replaceChildren(codexLink("codex.g.wake_on_lan.title"));
}

// ---------- Mode nuit ----------
const hhmm = (min) => `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
const fromHhmm = (text) => {
  const [h, m] = String(text).split(":").map(Number);
  return Number.isInteger(h) && Number.isInteger(m) && h >= 0 && h < 24 && m >= 0 && m < 60 ? h * 60 + m : null;
};
async function refreshNight(r) {
  r ??= await callModule("night", "get");
  const s = r.settings;
  const what = [s.leds === "off" ? t("night.does_leds_off") : s.leds === "dim" ? t("night.does_leds_dim") : "", s.screens ? t("night.does_screens") : ""].filter(Boolean).join(", ");
  const state = r.waiting ? t("night.waiting") : r.offered ? t("night.offered") : r.applied ? t("night.is_night") : r.night ? t("night.is_night") : t("night.is_day", { from: hhmm(s.from) });
  $("night-state").textContent = what ? `${state} (${what})` : state;
  // Les réglages : seulement sur le PC.
  if ($("night-from")) {
    $("night-from").value = hhmm(s.from);
    $("night-to").value = hhmm(s.to);
    $("night-leds").value = s.leds;
    $("night-screens").checked = s.screens;
  }
}

// ---------- Soundboard ----------
let sbDraft = null; // PC : la liste en cours de modification

async function refreshSoundboard() {
  const editing = !!$("sb-edit");
  const r = await callModule("soundboard", editing ? "get" : "list");
  $("sb-empty").hidden = r.sounds.length > 0;
  if ($("sb-first")) $("sb-first").hidden = r.sounds.length > 0 || Boolean(sbDraft?.sounds.length);
  $("sb-grid").replaceChildren(
    ...r.sounds.map((s) => {
      const b = el("button", { type: "button", className: "sb-btn", textContent: s.label });
      if (s.icon) b.prepend(Commun.icon(s.icon));
      Commun.dress(b, s.color);
      b.addEventListener("click", () => press(b, () => callModule("soundboard", "play", { id: s.id })));
      return b;
    }),
  );
  $("sb-stop").hidden = !r.sounds.length;
  if (editing && !sbDraft) {
    sbDraft = { sounds: r.sounds.map(({ label, path, color, icon }) => ({ label, path, ...(color ? { color } : {}), ...(icon ? { icon } : {}) })), volume: r.volume };
    paintSoundboardEditor();
  }
}

function paintSoundboardEditor() {
  $("sb-volume").value = sbDraft.volume;
  $("sb-add").disabled = sbDraft.sounds.length >= 12;
  $("sb-list").replaceChildren(
    ...sbDraft.sounds.map((s, i) => {
      const name = el("input", { type: "text", className: "text", maxLength: 24, value: s.label, ariaLabel: t("soundboard.name") });
      name.addEventListener("input", () => (s.label = name.value));
      name.addEventListener("change", () => {
        s.icon ??= soundIcon(s.label);
        keepSounds();
      });
      const look = Commun.lookButton(s, keepSounds);
      const file = el("span", { className: "detail sb-file", textContent: s.path.split(/[\\/]/).pop(), title: s.path });
      const del = el("button", { type: "button", className: "icon-btn", textContent: "✕", ariaLabel: t("soundboard.remove", { name: s.label }) });
      del.addEventListener("click", () => {
        sbDraft.sounds.splice(i, 1);
        paintSoundboardEditor();
        keepSounds();
        undoable(t("draft.removed", { name: s.label }), async () => {
          sbDraft.sounds.splice(Math.min(i, sbDraft.sounds.length), 0, s);
          paintSoundboardEditor();
          await keepSounds();
        });
      });
      const li = el("li", {}, look, name, file, del);
      li.prepend(
        Commun.grip(li, (from, to) => {
          Commun.shift(sbDraft.sounds, from, to);
          paintSoundboardEditor();
          keepSounds();
        }),
      );
      return li;
    }),
  );
}

/** Une icône proposée selon le nom du son ; on peut la changer. */
const SOUND_ICONS = [
  [/klaxon|horn|alarm|sir[eè]ne|buzz/i, "bolt"], [/applau|bravo|clap|gg|win|victoire/i, "cup"], [/rire|laugh|lol|mdr/i, "chat"], [/music|jingle|intro|outro|chanson|beat/i, "music"],
  [/merci|love|coeur|cœur|bisou/i, "heart"], [/nuit|night|dodo/i, "moon"], [/jeu|game|kill|headshot/i, "gamepad"], [/abo|sub|star/i, "star"],
];
const soundIcon = (label) => SOUND_ICONS.find(([re]) => re.test(label))?.[1] ?? "sound";

/** Gardé tout de suite : plus de bouton « Enregistrer » à ne pas oublier. */
async function keepSounds() {
  if (sbDraft.sounds.some((s) => !s.label.trim())) return;
  try {
    await callModule("soundboard", "set", { settings: sbDraft });
    Commun.saved($("sb-add"));
    await refreshSoundboard();
  } catch (e) {
    handleError(e);
  }
}

async function addSound() {
  if (!sbDraft) await refreshSoundboard();
  if (sbDraft.sounds.length >= 12) return toast(t("soundboard.full"), { error: true });
  const path = await window.__TAURI__.dialog.open({ multiple: false, directory: false, filters: [{ name: t("filter.sounds"), extensions: ["mp3", "wav"] }] });
  if (!path) return;
  const label = path.split(/[\\/]/).pop().replace(/\.(mp3|wav)$/i, "").slice(0, 24);
  sbDraft.sounds.push({ label, path, icon: soundIcon(label) });
  $("sb-edit").open = true;
  paintSoundboardEditor();
  await keepSounds();
}

// PC : un son glissé depuis l'Explorateur sur la carte Soundboard s'ajoute à
// la liste en cours (rien n'est gardé avant « Enregistrer »). Ailleurs dans
// la fenêtre, un fichier glissé part toujours vers le téléphone.
function soundboardAt(x, y) {
  const card = $("x-soundboard");
  if (!card || card.hidden || !$("sb-edit")) return false;
  return !!document.elementFromPoint(x, y)?.closest("#x-soundboard");
}
window.kontrolSoundboardOver = (x, y) => {
  const over = soundboardAt(x, y);
  $("x-soundboard")?.classList.toggle("sb-drop", over);
  return over;
};
window.kontrolSoundboardDrop = (paths, x, y) => {
  $("x-soundboard")?.classList.remove("sb-drop");
  if (!soundboardAt(x, y)) return false;
  addDroppedSounds(paths).catch(quiet);
  return true;
};
async function addDroppedSounds(paths) {
  const sounds = paths.filter((p) => /\.(mp3|wav)$/i.test(p));
  if (!sounds.length) return toast(t("soundboard.drop_bad"), { error: true });
  if (!sbDraft) await refreshSoundboard();
  if (!sbDraft) return;
  let added = 0;
  for (const path of sounds) {
    if (sbDraft.sounds.length >= 12) {
      toast(t("soundboard.full"), { error: true });
      break;
    }
    if (sbDraft.sounds.some((s) => s.path === path)) continue;
    sbDraft.sounds.push({ label: path.split(/[\\/]/).pop().replace(/\.(mp3|wav)$/i, "").slice(0, 24), path, icon: soundIcon(path) });
    added += 1;
  }
  $("sb-edit").open = true;
  paintSoundboardEditor();
  if (added) await keepSounds();
  if (added) toast(t(added === 1 ? "soundboard.drop_one" : "soundboard.drop_many", { n: added }));
}

async function refreshTimer(s) {
  s ??= await callModule("timer", "status");
  // Un PC resté en 1.0 n'a qu'un minuteur, sans numéro.
  const timers = s.timers ?? (s.running ? [{ id: null, label: s.label, seconds_left: s.seconds_left }] : []);
  const only = (x) => (x.id == null ? {} : { id: x.id });
  window.kontrolTask?.("timer", timers);
  $("timer-running").hidden = !timers.length;
  $("timer-setup").hidden = timers.length >= (s.max ?? 1);
  syncRows(
    $("timer-list"),
    timers,
    (x) => x.id ?? "seul",
    (x) => {
      const row = el("li", { className: "timer-row" }, el("span", { className: "detail timer-name" }), el("strong", { className: "timer-time" }));
      const buttons = el("div", { className: "timer-buttons" });
      const button = (text, work, label) => {
        const b = el("button", { type: "button", className: "pill btn ghost small", textContent: text });
        if (label) b.setAttribute("aria-label", label);
        b.addEventListener("click", () => press(b, async () => refreshTimer(await work())));
        buttons.append(b);
      };
      if (x.id != null) for (const m of [1, 5]) button(`+${m} min`, () => callModule("timer", "add", { id: x.id, minutes: m }));
      button(t("timer.stop"), () => callModule("timer", "cancel", only(x)), t("timer.cancel"));
      row.append(buttons);
      return row;
    },
    (row, x) => {
      row.querySelector(".timer-name").textContent = x.label || t("timer.title");
      row.querySelector(".timer-time").textContent = duration(x.seconds_left);
    },
  );
  $("timer-done").hidden = timers.length > 0 || s.finished_at == null;
  if (!timers.length && s.finished_at != null) $("timer-done").textContent = t("timer.done", { label: s.finished_label || t("timer.title") });
  // Tes trois durées habituelles d'abord (gardées par le PC ; sinon, les
  // dernières lancées d'ici).
  const recent = s.favorites?.length ? s.favorites : recentTimers();
  document.querySelectorAll("[data-timer]").forEach((b, i) => {
    const m = [...new Set([...recent, 5, 10, 15, 30])][i];
    b.dataset.timer = m;
    b.textContent = `${m} min`;
    b.classList.toggle("usual", Boolean(s.favorites?.includes(m)));
  });
  window.kontrolQuotidien?.timer(s);
}

const TIMERS_KEY = "kontrol.timers";
function recentTimers() {
  try {
    const list = JSON.parse(localStorage.getItem(TIMERS_KEY) || "[]");
    return Array.isArray(list) ? list.filter((m) => Number.isInteger(m) && m > 0 && m <= 600).slice(0, 3) : [];
  } catch {
    return [];
  }
}

async function startTimer(minutes) {
  const s = await callModule("timer", "start", { minutes, label: $("timer-name").value.trim() });
  $("timer-name").value = "";
  localStorage.setItem(TIMERS_KEY, JSON.stringify([minutes, ...recentTimers().filter((m) => m !== minutes)].slice(0, 3)));
  refreshTimer(s);
  // « Annuler » arrête celui-ci, pas les autres.
  const mine = s.timers?.reduce((a, b) => (b.id > a.id ? b : a));
  undoable(t("undo.timer", { m: minutes }), async () => refreshTimer(await callModule("timer", "cancel", mine ? { id: mine.id } : {})));
}

// ---------- Corbeille ----------
async function refreshBin() {
  const s = await callModule("recycle-bin", "status");
  $("bin-state").textContent = s.items ? t("recycle_bin.state", { n: s.items, size: formatBytes(s.bytes) }) : t("recycle_bin.empty_state");
  $("bin-empty").disabled = !s.items;
}

// ---------- Macros ----------
let macroFollow = null;

async function refreshMacros(s) {
  s ??= await callModule("macros", "status");
  const running = s.running;
  syncRows(
    $("macros-list"),
    s.macros,
    (m) => m.id,
    (m) => {
      const b = el("button", { type: "button", className: "macro-btn" }, el("span", { className: "macro-ico" }), el("span", { className: "macro-name" }), el("span", { className: "sub" }));
      b.addEventListener("click", () => press(b, async () => (await window.kontrolQuotidien?.dryRun(b.macro)) || runMacro(b.macro)));
      // Un appui long (ou un clic droit) montre les étapes.
      Commun.longPress(b, () => showMacroSteps(b.macro));
      return b;
    },
    (b, m) => {
      b.macro = m;
      if (b.dataset.look !== `${m.icon}${m.color}`) {
        b.dataset.look = `${m.icon}${m.color}`;
        b.querySelector(".macro-ico").replaceChildren(...(m.icon ? [Commun.icon(m.icon)] : []));
        Commun.dress(b, m.color);
      }
      b.querySelector(".macro-name").textContent = m.label;
      b.querySelector(".sub").textContent = `${t(m.steps === 1 ? "macros.step_one" : "macros.steps", { n: m.steps })}${m.auto ? ` · ${t("macros.auto.badge")}` : ""}`;
      b.disabled = Boolean(running);
      b.classList.toggle("playing", running?.id === m.id);
    },
  );
  window.kontrolPinnable?.("macros", s.macros);
  window.kontrolMacroStatus?.(s); // l'éditeur du PC suit la lecture
  window.kontrolQuotidien?.macros(s);
  $("macros-empty").hidden = s.macros.length > 0;
  $("macros-run").hidden = !running;
  if (running) $("macros-progress").textContent = t(running.step ? "macros.running" : "macros.auto.soon", running);
  const last = $("macros-last");
  last.hidden = !s.last || Boolean(running);
  if (s.last && !running) {
    last.textContent = macroOutcome(s.last);
    last.classList.toggle("warn-line", s.last.failed.length > 0);
  }
  if (running) followMacro();
}

function macroOutcome(last) {
  if (last.stopped) return t("macros.stopped", last);
  if (!last.failed.length) return t("macros.done", last);
  const f = last.failed[0];
  const module = f.name_key ? t(f.name_key) : "?";
  const first = t("macros.failed_step", { label: last.label, step: f.step, module, reason: t(f.message_key) });
  return last.failed.length > 1 ? `${first} ${t("macros.failed_more", { n: last.failed.length - 1 })}` : first;
}

/** Une macro qui joue est suivie de près, le temps qu'elle finisse. */
function followMacro() {
  clearTimeout(macroFollow);
  macroFollow = setTimeout(() => refreshMacros().catch(quiet), 600);
}

/** Ce que fait une macro, étape par étape (jamais ses réglages). */
function showMacroSteps(m) {
  const what = (x) => (x.wait_ms ? t("macros.step_wait", { n: (x.wait_ms / 1000).toLocaleString(document.documentElement.lang) }) : `${t(x.name_key ?? "error.generic")}${history(x)}`);
  const history = (x) => {
    const key = `history.action.${x.module?.replaceAll("-", "_")}.${x.action}`;
    const text = t(key);
    return text === key ? "" : ` : ${text}`;
  };
  const list = el("ol", {}, ...(m.outline ?? []).map((x) => el("li", { textContent: what(x) })));
  Commun.ask({ title: m.label, content: list, yes: t("macros.run_now") }).then((yes) => yes && runMacro(m).catch(handleError));
}

async function runMacro(m) {
  try {
    await callModule("macros", "run", { id: m.id });
  } catch (e) {
    // Macro supprimée sur le PC entre-temps : la liste se remet à jour.
    if (e?.code === "macros.unknown") refreshMacros().catch(quiet);
    throw e;
  }
  await refreshMacros();
}

// ---------- Lumières RGB ----------
const RGB_COLORS = [
  ["red", "#ff0000"],
  ["orange", "#ff5a00"],
  ["yellow", "#ffc800"],
  ["green", "#00ff00"],
  ["cyan", "#00e5ff"],
  ["blue", "#0033ff"],
  ["purple", "#8a00ff"],
  ["pink", "#ff00aa"],
  ["white", "#ffffff"],
];
let rgbState = null;
let rgbChosen = null;

/** Les pastilles de couleur, faites une fois (les textes sont alors chargés). */
function buildSwatches() {
  const box = $("rgb-swatches");
  if (box.childElementCount) return;
  box.append(
    ...RGB_COLORS.map(([name, hex]) => {
      const b = el("button", { type: "button", className: "swatch" });
      b.dataset.rgb = hex;
      b.style.setProperty("--swatch", hex);
      b.setAttribute("aria-label", t(`rgb.color.${name}`));
      b.setAttribute("aria-pressed", "false");
      b.title = t(`rgb.color.${name}`);
      b.addEventListener("click", () => {
        // Le nom de la couleur choisie, en toutes lettres.
        let said = $("rgb-name");
        if (!said) box.after((said = el("p", { id: "rgb-name", className: "detail", role: "status" })));
        said.textContent = t(`rgb.color.${name}`);
        press(b, () => paintRgb(hex));
      });
      return b;
    }),
  );
  const custom = el("input", { type: "color", id: "rgb-custom", value: "#ff5a00" });
  custom.setAttribute("aria-label", t("rgb.custom"));
  custom.addEventListener("change", () => press(custom, () => paintRgb(custom.value)));
  box.append(el("label", { className: "swatch custom", title: t("rgb.custom") }, icon("M12 6v12", "M6 12h12"), custom));
}

async function refreshRgb(s) {
  s ??= await callModule("rgb", "status");
  rgbState = s;
  buildSwatches();
  const on = s.ready ? s.devices.filter((d) => d.on).length : 0;
  const summary = !s.ready
    ? t(s.message_key ?? "error.rgb.not_running")
    : (on ? t("rgb.devices", { n: on, total: s.devices.length }) : t("rgb.no_devices")) + (s.held ? ` · ${t("rgb.held")}` : "");
  $("rgb-state").textContent = summary;
  $("rgb-state").classList.toggle("is-note", !s.ready);
  // OpenRGB fermé ou pas installé : la fiche du Codex explique comment faire.
  if (!s.ready && typeof codexLink === "function") $("rgb-state").append(" ", codexLink("codex.g.openrgb.title"));
  $("rgb-controls").hidden = !s.ready;
  const bright = $("rgb-bright");
  if (bright && !rgbSliding) {
    bright.value = s.brightness ?? 100;
    $("rgb-bright-row").hidden = !s.has_color;
  }
  $("rgb-release").hidden = !s.held;
  if (!s.held) rgbChosen = null;
  document.querySelectorAll("[data-rgb]").forEach((b) => b.setAttribute("aria-pressed", String(!s.scene && b.dataset.rgb === rgbChosen)));
  showRgbScenes(s);
  showRgbCover(s);
  window.kontrolQuotidien?.lights(s);
  const edit = $("rgb-edit");
  if (edit) edit.hidden = !s.ready || !s.devices.length;
  showRgbRivals(s);
}

/** L'ambiance « Pochette » : les lumières suivent la musique en cours. */
function showRgbCover(s) {
  const after = $("rgb-scenes");
  if (!after || !s.cover) return;
  let row = $("rgb-cover-row");
  if (!row) {
    const box = el("input", { type: "checkbox", id: "rgb-cover" });
    const text = el("span", {}, el("strong", { textContent: t("rgb.cover") }), el("small", { id: "rgb-cover-note" }));
    row = el("label", { id: "rgb-cover-row", className: "check-row rgb-cover" }, box, text, el("span", { id: "rgb-cover-dot", className: "rgb-cover-dot", hidden: true }));
    box.addEventListener("change", async () => {
      const on = box.checked;
      try {
        await callModule("rgb", "cover", { on });
      } catch (e) {
        box.checked = !on;
        return handleError(e);
      }
      refreshRgb().catch(quiet);
    });
    after.after(row);
  }
  $("rgb-cover").checked = s.cover.on;
  // Sans le module qui lit la musique, on dit lequel allumer.
  $("rgb-cover").disabled = !s.cover.music && !s.cover.on;
  $("rgb-cover-note").textContent = t(!s.cover.music ? "error.rgb.no_music" : s.cover.on && !s.cover.color ? "rgb.cover_waiting" : "rgb.cover_hint");
  $("rgb-cover-dot").hidden = !s.cover.color;
  if (s.cover.color) $("rgb-cover-dot").style.background = s.cover.color;
}

/** Les ambiances du studio (réglées sur le PC, onglet Lumières) : un
 *  bouton chacune ; celle en cours est marquée. */
function showRgbScenes(s) {
  const box = $("rgb-scenes");
  if (!box) return;
  const scenes = s.ready ? (s.scenes ?? []) : [];
  box.replaceChildren(
    ...scenes.map((sc) => {
      const b = el("button", { type: "button", className: "scene-btn", textContent: sc.name });
      b.setAttribute("aria-pressed", String(s.scene === sc.id));
      b.addEventListener("click", () =>
        press(b, async () => {
          await callModule("rgb", "scene", { id: sc.id });
          rgbChosen = null;
          await refreshRgb();
        }),
      );
      return b;
    }),
  );
  box.hidden = !scenes.length;
  const label = $("rgb-scenes-label");
  if (label) label.hidden = !scenes.length;
}

/** Un logiciel de marque (iCUE, Synapse…) pilote aussi un appareil coché :
 *  les LED clignotent. On le nomme, et on dit quoi faire. */
function showRgbRivals(s) {
  const by = new Map();
  for (const d of s.ready ? s.devices : []) {
    if (d.on) for (const app of d.apps ?? []) by.set(app, [...(by.get(app) ?? []), d.name]);
  }
  // « Choisir les appareils » n'existe que sur le PC.
  const fix = $("rgb-edit") ? "rgb.rival_fix" : "rgb.rival_fix_phone";
  const more = by.size && typeof codexLink === "function" ? [el("p", { className: "codex-more" }, codexLink("codex.g.led_flicker.title"))] : [];
  $("rgb-rivals").replaceChildren(
    ...[...by].map(([app, names]) => {
      const devices = names.length === 1 ? names[0] : t("rgb.n_devices", { n: names.length });
      return el("p", { className: "warn-line", textContent: `${t("rgb.rival", { app, devices })} ${t(fix, { app })}` });
    }),
    ...more,
  );
  $("rgb-rivals").hidden = !by.size;
}

/** Ce qui suit le nom d'un appareil, dans la liste à cocher. */
function rgbNote(d) {
  const note = d.apps?.length ? t("rgb.driven_by", { app: d.apps.join(", ") }) : d.razer ? t("rgb.razer_tag") : "";
  return note ? [el("span", { className: "check-note", textContent: ` · ${note}` })] : [];
}

// Curseur de luminosité : envoyé pendant le glissement, un seul envoi à la
// fois, et la dernière valeur part toujours (comme le volume).
let rgbSliding = false;
let rgbBrightBusy = false;
let rgbBrightNext = null;
async function sendRgbBright(pct) {
  rgbBrightNext = pct;
  if (rgbBrightBusy) return;
  rgbBrightBusy = true;
  try {
    while (rgbBrightNext !== null) {
      const v = rgbBrightNext;
      rgbBrightNext = null;
      await callModule("rgb", "brightness", { pct: v });
    }
  } catch (e) {
    toast(humanError(e), { error: true });
  } finally {
    rgbBrightBusy = false;
  }
}

async function paintRgb(color) {
  const r = color === "off" ? await callModule("rgb", "off") : await callModule("rgb", "color", { color });
  rgbChosen = color;
  $("rgb-overwritten").hidden = !r.overwritten;
  await refreshRgb();
}

/** Sur le PC seulement : quels appareils Kontrol colore. */
function openRgbPicker() {
  $("rgb-pick").replaceChildren(
    ...rgbState.devices.map((d) =>
      el(
        "label",
        { className: "check-row" },
        el("input", { type: "checkbox", value: d.name, checked: d.on }),
        el("span", {}, d.name, ...rgbNote(d)),
      ),
    ),
  );
  $("rgb-editor").hidden = false;
}

async function saveRgbPicker() {
  const devices = Object.fromEntries([...$("rgb-pick").querySelectorAll("input")].map((i) => [i.value, i.checked]));
  await callModule("rgb", "save", { devices });
  $("rgb-editor").hidden = true;
  await refreshRgb();
  toast(t("rgb.saved"));
}

// ---------- boutons ----------
function wireExtras() {
  on("stream-live", (e) =>
    press(e.currentTarget, async () => {
      // Le bouton dit ce qu'il veut ; le PC relit l'état avant d'agir.
      const want = STREAM_ON_AIR.includes(streamState?.live) ? "stop" : "start";
      if (!(await confirmed(`toggle_stream.${want}`))) return;
      const r = await callModule("stream", "toggle_stream", { want });
      if (r?.done === false) toast(t("live.toggle_unchanged"));
      await refreshStream();
    }),
  );
  on("stream-rec", (e) => press(e.currentTarget, () => callModule("stream", "toggle_record").then(refreshStream)));
  on("stream-open-live", () => window.openLive?.());

  on("prep-run", (e) =>
    press(e.currentTarget, async () => {
      const s = await callModule("live-prep", "run");
      toast(t("live.prep_started"));
      await refreshLivePrep(s);
    }),
  );
  on("prep-go", (e) =>
    press(e.currentTarget, async () => {
      if (!(await confirmed("toggle_stream.start"))) return;
      // Sur le téléphone, le PC demande Face ID (callModule s'en charge). Il
      // relit l'état avant d'agir : un live lancé entre-temps n'est pas coupé.
      const r = await callModule("stream", "toggle_stream", { want: "start" });
      if (r?.done === false) toast(t("live.toggle_unchanged"));
      await refreshStream().catch(quiet);
      await refreshLivePrep();
      // Le bouton a disparu avec le live lancé : le focus ne se perd pas dans la page.
      if ($("prep-go").hidden && !$("prep-run").hidden) $("prep-run").focus({ preventScroll: true });
    }),
  );
  on("prep-enable-stream", (e) =>
    press(e.currentTarget, async () => {
      await window.enableModule?.("stream");
      // Le bouton disparaît avec Stream allumé : le focus passe sur « Préparer mon live ».
      if ($("prep-enable-stream").hidden && !$("prep-run").hidden) $("prep-run").focus({ preventScroll: true });
    }),
  );

  on("gm-run", (e) =>
    press(e.currentTarget, async () => {
      const { closed } = await callModule("game-mode", "run");
      toast(t("game_mode.done", { n: closed }));
      setTimeout(() => refreshGameMode().catch(quiet), 2500);
    }),
  );
  $("pp-auto")?.addEventListener("change", async (e) => {
    const wanted = e.target.checked;
    try {
      await callModule("power-plan", "auto", { on: wanted });
    } catch (err) {
      e.target.checked = !wanted;
      handleError(err);
    }
  });
  on("steam-draw", drawGame);
  on("draw-again", drawGame);
  on("draw-reset", () => (localStorage.removeItem(NEVER_KEY), drawGame()));
  on("draw-never", () => {
    if (drawn) localStorage.setItem(NEVER_KEY, JSON.stringify([...neverList(), gameId(drawn)].slice(-200)));
    drawGame();
  });
  $("draw-old")?.addEventListener("change", drawGame);
  on("draw-play", (e) =>
    press(e.currentTarget, () => launchGame(gameId(drawn), drawn.name)),
  );
  on("gm-reopen", (e) =>
    press(e.currentTarget, async () => {
      const { opened, missing } = await callModule("game-mode", "reopen");
      toast(missing.length ? t("game_mode.reopen_missing", { list: missing.join(", ") }) : t("game_mode.reopened", { n: opened }), { error: missing.length > 0 });
      setTimeout(() => refreshGameMode().catch(quiet), 2500);
    }),
  );
  on("gm-edit", () => openGamePicker());
  on("gm-save", (e) => press(e.currentTarget, saveGamePicker));
  on("gm-cancel", () => ($("gm-editor").hidden = true));

  $("steam-week")?.addEventListener("toggle", (e) => {
    if (e.target.open) refreshSteamWeek().catch((err) => ($("steam-week-total").textContent = humanError(err)));
  });
  on("sp-like", (e) =>
    press(e.currentTarget, async () => {
      const on = !$("sp-like").dataset.on;
      const out = await callModule("spotify", "like", { on });
      toast(t(out.liked ? "spotify.liked_done" : "spotify.unliked_done", { name: out.name }));
      await refreshSpotifyNow();
    }),
  );
  on("sp-play-list", (e) =>
    press(e.currentTarget, async () => {
      const o = $("sp-lists").selectedOptions[0];
      if (!o) return;
      await callModule("spotify", "play", { uri: o.value });
      toast(t("spotify.playing", { name: o.textContent }));
    }),
  );
  $("sp-q")?.addEventListener("input", () => {
    clearTimeout(spotifySearchTimer);
    spotifySearchTimer = setTimeout(async () => {
      const q = $("sp-q").value.trim();
      if (q.length < 2) return $("sp-results").replaceChildren();
      try {
        const { list } = await callModule("spotify", "search", { q });
        $("sp-results").replaceChildren(...list.map(spotifyTrackRow));
      } catch (e) {
        quiet(e);
      }
    }, 450);
  });
  // L'identifiant est vérifié pendant la saisie : 32 caractères de 0 à f.
  $("sp-client")?.addEventListener("input", () => {
    const id = $("sp-client").value.trim();
    const ok = /^[0-9a-f]{32}$/i.test(id);
    $("sp-client-check").textContent = !id ? "" : ok ? t("spotify.id_ok") : t("spotify.id_bad", { n: id.length });
    $("sp-client-check").classList.toggle("ok-text", ok);
    $("sp-link").disabled = id.length > 0 && !ok;
  });
  on("sp-link", (e) =>
    press(e.currentTarget, async () => {
      await callModule("spotify", "link_start", { client_id: $("sp-client").value });
      await refreshSpotify();
    }),
  );
  on("sp-cancel", (e) => press(e.currentTarget, async () => (await callModule("spotify", "link_cancel"), refreshSpotify())));
  on("sp-unlink", (e) => press(e.currentTarget, async () => (await callModule("spotify", "unlink"), $("sp-lists").replaceChildren(), refreshSpotify())));
  on("sp-copy", async () => {
    await navigator.clipboard.writeText($("sp-redirect").textContent);
    toast(t("spotify.copied"));
  });
  on("upd-steam", (e) =>
    press(e.currentTarget, async () => {
      await callModule("updates-pc", "open_steam");
      toast(t("updates_pc.opened_pc"));
    }),
  );
  on("steam-more", () => {
    steamAll = !steamAll;
    refreshSteam().catch(quiet);
  });

  on("fq-kill", (e) =>
    press(e.currentTarget, async () => {
      if (!foreground || !(await confirmed("kill", foreground))) return;
      await callModule("force-quit", "kill", { app: foreground });
      toast(t("force_quit.done", { app: foreground }));
      await refreshForceQuit();
    }),
  );

  on("mic-toggle", (e) =>
    press(e.currentTarget, async () => {
      const muted = $("mic-toggle").getAttribute("aria-pressed") !== "true";
      refreshMic(await callModule("mic", "set_mute", { muted }));
      undoable(t(muted ? "undo.mic_off" : "undo.mic_on"), async () => refreshMic(await callModule("mic", "set_mute", { muted: !muted })));
    }),
  );

  for (const [id, action] of [["np-prev", "previous"], ["np-toggle", "toggle"], ["np-next", "next"]]) {
    on(id, (e) =>
      press(e.currentTarget, async () => {
        await callModule("now-playing", action);
        setTimeout(() => refreshNowPlaying().catch(quiet), 400);
      }),
    );
  }

  on("sp-save", (e) => press(e.currentTarget, saveProfile));

  // Un petit dessin : quels écrans sont allumés, et ce qu'ils montrent.
  const SCREENS = { internal: [1, 0], extend: [1, 2], clone: [1, 1], external: [0, 1] };
  document.querySelectorAll("[data-display]").forEach((b) => {
    const drawing = el("span", { className: "screens" }, ...SCREENS[b.dataset.display].map((n) => el("i", { className: n ? `on s${n}` : "" })));
    drawing.setAttribute("aria-hidden", "true");
    const add = () => !b.querySelector(".screens") && b.prepend(drawing);
    add();
    // Le PC réécrit le texte du bouton quand les traductions arrivent.
    new MutationObserver(add).observe(b, { childList: true });
  });
  document.querySelectorAll("[data-display]").forEach((b) =>
    b.addEventListener("click", () =>
      press(b, async () => {
        await refreshDisplays(await callModule("displays", "set", { mode: b.dataset.display }));
      }),
    ),
  );
  on("displays-keep", (e) =>
    press(e.currentTarget, async () => {
      await refreshDisplays(await callModule("displays", "keep"));
      toast(t("displays.kept"));
    }),
  );
  on("displays-restore", (e) =>
    press(e.currentTarget, async () => {
      const before = (await callModule("displays", "status")).mode;
      await callModule("displays", "restore");
      // Windows met de 1 à 6 secondes : on relit jusqu'à ce que ça change.
      for (let i = 0; i < 8; i++) {
        await new Promise((r) => setTimeout(r, 750));
        const s = await callModule("displays", "status");
        await refreshDisplays(s);
        if (s.mode !== before || !s.can_restore) break;
      }
    }),
  );

  on("dust-done", (e) =>
    press(e.currentTarget, async () => {
      await refreshDust(await callModule("dust", "cleaned"));
      undoable(t("dust.cleaned"), async () => refreshDust(await callModule("dust", "undo")));
    }),
  );
  on("startup-refresh", (e) => press(e.currentTarget, refreshStartup));
  on("startup-windows", (e) => press(e.currentTarget, () => callModule("startup", "open_windows")));
  on("disks-refresh", (e) => press(e.currentTarget, refreshDisks));
  on("pcinfo-refresh", (e) => press(e.currentTarget, refreshPcInfo));

  document.querySelectorAll("[data-awake]").forEach((b) => b.addEventListener("click", () => press(b, () => awake(Number(b.dataset.awake)))));
  on("awake-stop", (e) => press(e.currentTarget, async () => refreshAwake(await callModule("keep-awake", "off"))));

  document.querySelectorAll("[data-timer]").forEach((b) => b.addEventListener("click", () => press(b, () => startTimer(Number(b.dataset.timer)))));
  on("timer-go", (e) =>
    press(e.currentTarget, async () => {
      const minutes = Number($("timer-minutes").value);
      if (!Number.isInteger(minutes) || minutes < 1 || minutes > 600) return toast(t("error.timer.invalid"), { error: true });
      await startTimer(minutes);
      $("timer-minutes").value = "";
    }),
  );

  // Trois messages prêts, et combien de caractères il reste.
  if ($("message-ready")) {
    const text = $("message-text");
    const count = () => ($("message-count").textContent = `${text.value.length} / 280`);
    text.addEventListener("input", count);
    for (const k of ["food", "call", "leave"]) {
      const b = el("button", { type: "button", className: "chip-btn" });
      b.dataset.i18n = `message.ready.${k}`; // les textes n'arrivent qu'après
      b.addEventListener("click", () => {
        text.value = b.textContent;
        count();
        $("message-send").focus();
      });
      $("message-ready").append(b);
    }
  }
  on("message-send", (e) =>
    press(e.currentTarget, async () => {
      const text = $("message-text").value.trim();
      if (!text) return $("message-text").focus();
      await callModule("message", "show", { text });
      $("message-text").value = "";
      toast(t("message.sent"));
    }),
  );

  // Même règle pour tout ce qui se perd : une question sur le PC, Face ID au
  // téléphone. Pas d'appui long en plus.
  const bin = $("bin-empty");
  bin?.addEventListener("click", () =>
    press(bin, async () => {
      if (!(await confirmed("empty"))) return;
      const { emptied } = await callModule("recycle-bin", "empty");
      toast(t("recycle_bin.done", { n: emptied }));
      await refreshBin();
    }),
  );

  on("macros-stop", (e) => press(e.currentTarget, () => callModule("macros", "stop").then(() => refreshMacros())));

  on("rgb-off", (e) => press(e.currentTarget, () => paintRgb("off")));
  $("wake-box")?.addEventListener("toggle", (e) => e.target.open && refreshWake().catch(quiet));
  $("pause-scene")?.addEventListener("change", (e) => localStorage.setItem("kontrol.pause.scene", e.target.value));
  for (const b of document.querySelectorAll("[data-pause]")) {
    b.addEventListener("click", () =>
      press(b, () => callModule("stream", "pause_start", { id: $("pause-scene").value, minutes: Number(b.dataset.pause) }).then(refreshStream)),
    );
  }
  on("pause-back", (e) => press(e.currentTarget, () => callModule("stream", "pause_end").then(refreshStream)));
  on("sb-stop", (e) => press(e.currentTarget, () => callModule("soundboard", "stop")));
  on("sb-add", () => addSound().catch(quiet));
  on("sb-first", () => addSound().catch(handleError));
  $("sb-volume")?.addEventListener("input", (e) => sbDraft && (sbDraft.volume = Number(e.target.value)));
  $("sb-volume")?.addEventListener("change", () => sbDraft && keepSounds());
  on("night-now", (e) =>
    press(e.currentTarget, async () => {
      await refreshNight(await callModule("night", "start_now"));
      toast(t("night.started"));
    }),
  );
  for (const id of ["night-from", "night-to", "night-leds", "night-screens"]) {
    $(id)?.addEventListener("change", async () => {
      const from = fromHhmm($("night-from").value);
      const to = fromHhmm($("night-to").value);
      const settings = { from, to, leds: $("night-leds").value, screens: $("night-screens").checked };
      if (from === null || to === null) return; // heure à moitié tapée
      try {
        await refreshNight(await callModule("night", "set", { settings }));
        Commun.saved($("night-state"));
      } catch (e) {
        handleError(e);
      }
    });
  }
  const bright = $("rgb-bright");
  if (bright) {
    bright.addEventListener("pointerdown", () => (rgbSliding = true));
    // Glissement interrompu (appel, défilement) : le curseur suit de nouveau le PC.
    for (const ev of ["pointercancel", "blur"]) bright.addEventListener(ev, () => (rgbSliding = false));
    bright.addEventListener("input", () => sendRgbBright(Number(bright.value)));
    bright.addEventListener("change", () => {
      rgbSliding = false;
      sendRgbBright(Number(bright.value));
    });
  }
  on("rgb-release", (e) =>
    press(e.currentTarget, async () => {
      await callModule("rgb", "release");
      $("rgb-overwritten").hidden = true;
      await refreshRgb();
    }),
  );
  on("rgb-edit", () => openRgbPicker());
  on("rgb-save", (e) => press(e.currentTarget, saveRgbPicker));
  on("rgb-cancel", () => ($("rgb-editor").hidden = true));
}

wireExtras();
